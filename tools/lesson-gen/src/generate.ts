import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { LLMProvider } from '../../../src/ai/LLMProvider';
import { lessonSchema } from './schema';
import type { Chunk, Lesson } from './types';

export const PROMPT_VERSION = 'command-lesson-v4';
export const COMMAND_SHAPE = {
  command: 'command from source', whereToRun: 'location if stated', whatItDoes: 'explanation from source',
  parts: [{ part: 'command part', meaning: null }], expectedOutput: null,
  sourceRef: 'filename and page', needsTrainerReview: true
};
export const OUTPUT_SHAPE = {
  id: 'lesson id', title: 'lesson title', source: { file: 'filename', pages: 'page numbers' },
  objectives: ['objective'],
  sections: [{
    id: 'section id', number: 1, title: 'section title', pageRef: 'page numbers', sourceRef: 'filename and page',
    notes: ['note'], keyTerms: [{ term: 'term', meaning: 'meaning' }],
    visuals: [], commandExplainers: [COMMAND_SHAPE],
    activities: [{ id: 'activity id', number: 1, title: 'title', instructions: 'instructions',
      commands: [], commandExplainers: [COMMAND_SHAPE], expectedOutput: null, verification: { type: 'manual', commands: [], expect: '' },
      hint: '', needsTrainerReview: true, sourceRef: 'filename and page' }],
    quickChecks: [{ id: 'check id', question: 'question', options: ['A', 'B'], answerIndex: 0, explanation: 'why',
      optionExplanations: ['why A is correct', 'what B actually does'] }]
  }]
};

export function cacheKey(chunk: Chunk, prompt: string, provider: string, model: string, number: number): string {
  return createHash('sha256').update(JSON.stringify([
    PROMPT_VERSION, prompt, OUTPUT_SHAPE, provider, model, chunk, number
  ])).digest('hex');
}

export async function validatedReply(provider: LLMProvider, system: string, user: string): Promise<Lesson> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const reply = await provider.complete({ system, user, json: true });
    try {
      const parsed = lessonSchema.parse(JSON.parse(reply));
      return parsed;
    } catch {
      // The next attempt uses the same source and requested shape.
    }
  }
  throw new Error('The response did not match the lesson format.');
}

export async function generateChunk(
  provider: LLMProvider, chunk: Chunk, number: number, id: string, prompt: string,
  cacheDir: string, providerName: string, model: string
): Promise<Lesson> {
  const key = cacheKey(chunk, prompt, providerName, model, number);
  const path = join(cacheDir, key + '.json');
  try {
    return lessonSchema.parse(JSON.parse(await readFile(path, 'utf8')));
  } catch { /* Missing or outdated cache entries can be regenerated. */ }
  const system = prompt + '\nOutput shape example:\n' + JSON.stringify(OUTPUT_SHAPE);
  const user = JSON.stringify({ id, number, chunk });
  const lesson = await validatedReply(provider, system, user);
  // Flag visual references that text extraction may have missed.
  if (/\b(figure|fig\.|screenshot|image|diagram|pictured|shown below)\b/i.test(chunk.text)) {
    for (const section of lesson.sections) for (const activity of section.activities) activity.needsTrainerReview = true;
  }
  await mkdir(cacheDir, { recursive: true });
  await writeFile(path, JSON.stringify(lesson), { mode: 0o600 });
  return lesson;
}
