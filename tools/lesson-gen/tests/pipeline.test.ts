import { describe, expect, it, vi } from 'vitest';
import { join } from 'node:path';
import { readPdf } from '../src/ingest';
import { splitMaterial } from '../src/chunk';
import { isAllowedCommand } from '../src/commands';
import { validatedReply } from '../src/generate';
import { MockProvider, externalAllowed, OpenAIProvider } from '../src/providers';
import { lessonSchema } from '../src/schema';
import { assemble } from '../src/assemble';

describe('lesson pipeline', () => {
  it('copies invented command lines into reviewable explainers', async () => {
    const chunk = { file: 'practice.pdf', pages: [2], title: 'Practice',
      text: 'Practice\n$ npm run demo\n```sh\ngit status\n```\nUse `npm run demo` again.' };
    const reply = await new MockProvider().complete({ system: '',
      user: JSON.stringify({ chunk, number: 1, id: 'practice' }), json: true });
    const explainers = JSON.parse(reply).sections[0].commandExplainers;
    expect(explainers.map((e: { command: string }) => e.command)).toEqual(['npm run demo', 'git status']);
    expect(explainers.every((e: { needsTrainerReview: boolean }) => e.needsTrainerReview)).toBe(true);
  });
  it('reads the synthetic PDF with page numbers', async () => {
    const m = await readPdf(join(__dirname, 'fixtures/sample.pdf'), 'sample.pdf');
    expect(m.pages[0].number).toBe(1);
    expect(m.pages[0].text).toContain('Color Practice');
  });
  it('splits at headings and respects the word limit', () => {
    const chunks = splitMaterial({ file: 'sample.pdf', pages: [
      { number: 1, text: 'First heading\none two three four' },
      { number: 2, text: 'Second heading\nfive six' }
    ] }, 3);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every(c => c.text.split(/\s+/).length <= 3)).toBe(true);
    expect(chunks.at(-1)?.pages).toContain(2);
  });
  it('accepts only listed verification forms', () => {
    for (const cmd of ['git status', 'git log --oneline', 'git config --get user.name']) {
      expect(isAllowedCommand(cmd)).toBe(true);
    }
    for (const cmd of ['git status --anything', 'git status && echo hi', 'git config user.name x', 'git branch -d x']) {
      expect(isAllowedCommand(cmd)).toBe(false);
    }
  });
  it('retries invalid JSON once and validates the mock result', async () => {
    const chunk = { file: 'sample.pdf', pages: [1], title: 'Colors',
      text: 'Colors\n1. Write red.\n2. Write blue.\n3. Write green.' };
    const user = JSON.stringify({ chunk, number: 1, id: 'sample' });
    const valid = await new MockProvider().complete({ system: '', user, json: true });
    const complete = vi.fn().mockResolvedValueOnce('{').mockResolvedValueOnce(valid);
    const result = await validatedReply({ complete }, '', user);
    expect(complete).toHaveBeenCalledTimes(2);
    expect(lessonSchema.safeParse(result).success).toBe(true);
    expect(assemble('sample.pdf', [{ chunk, lesson: result }]).sections[0].activities).toHaveLength(3);
  });
  it('rejects invalid replies after two attempts', async () => {
    const complete = vi.fn().mockResolvedValue('{}');
    await expect(validatedReply({ complete }, '', '')).rejects.toThrow();
    expect(complete).toHaveBeenCalledTimes(2);
  });
  it('requires both external gates and a configured model', () => {
    expect(externalAllowed(false, { ALLOW_EXTERNAL_AI: 'yes' })).toBe(false);
    expect(externalAllowed(true, {})).toBe(false);
    expect(() => new OpenAIProvider(true, { ALLOW_EXTERNAL_AI: 'yes' })).toThrow('LLM_MODEL');
  });
});
