import { describe, expect, it, vi } from 'vitest';
import { resolve } from 'node:path';
import { loadTraineeLessons } from '../src/lessons/traineeLoader';
import { completeJson } from '../src/ai/completeJson';
import { MockProvider } from '../src/ai/MockProvider';
import { emptyProgress, recordCheck, sectionStatus, stats } from '../src/state/progress';
import { isPanelMessage } from '../src/panel/messages';
import { z } from 'zod';

describe('trainee lessons', () => {
  it('loads both sample lessons and tracks progress', async () => {
    const lessons = await loadTraineeLessons(resolve('samples/lessons'));
    expect(lessons.map(l => l.title)).toEqual(['Git basics', 'Practice exercise']);
    const section = lessons[0].sections[0];
    const p = recordCheck(emptyProgress(), section.activities[0].id, true);
    expect(sectionStatus(section, p)).toBe('done');
    expect(stats(lessons[0], p).passed).toBe(1);
  });
  it('validates messages', () => {
    expect(isPanelMessage({ type: 'ready' })).toBe(true);
    expect(isPanelMessage({ type: 'answer', index: '0' })).toBe(false);
  });
});

describe('mock replies', () => {
  const schema = z.object({ answer: z.string() });
  it('retries malformed JSON once', async () => {
    const complete = vi.fn().mockResolvedValueOnce('{').mockResolvedValueOnce('{"answer":"ok"}');
    expect(await completeJson({ complete }, {}, schema)).toEqual({ answer: 'ok' });
    expect(complete).toHaveBeenCalledTimes(2);
  });
  it('reports invalid JSON and errors', async () => {
    await expect(completeJson(new MockProvider('invalidJson'), {}, schema)).rejects.toThrow('unreadable');
    await expect(completeJson(new MockProvider('error'), {}, schema)).rejects.toThrow('unavailable');
  });
  it('supports forced results', async () => {
    const request = { system: '', user: JSON.stringify({ kind: 'check', passed: false }), json: true };
    expect(JSON.parse(await new MockProvider('alwaysPass').complete(request)).status).toBe('pass');
    expect(JSON.parse(await new MockProvider('alwaysFail').complete(request)).status).toBe('needs_work');
  });
  it('can simulate a slow response', async () => {
    vi.useFakeTimers();
    try {
      const response = new MockProvider('slow').complete({ system: '', user: '{"kind":"ask"}', json: true });
      await vi.advanceTimersByTimeAsync(3000);
      expect(JSON.parse(await response).answer).toBeTruthy();
    } finally { vi.useRealTimers(); }
  });
});
