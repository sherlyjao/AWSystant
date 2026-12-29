import { z } from 'zod';
import { visualsSchema } from '../../../src/lessons/visualSchema';
import { commandExplainersSchema } from '../../../src/lessons/commandSchema';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { LLMProvider } from '../../../src/ai/LLMProvider';
import type { Chunk } from './types';
import { pageRef } from './chunk';
import { cacheKey, COMMAND_SHAPE } from './generate';

export const exerciseSchema = z.object({
  id: z.string().min(1), kind: z.literal('exercise'), title: z.string(),
  source: z.object({ file: z.string(), pages: z.string() }),
  visuals: visualsSchema.optional(), commandExplainers: commandExplainersSchema,
  goal: z.string(), prerequisites: z.array(z.string()), setup: z.array(z.string()),
  tasks: z.array(z.object({
    id: z.string(), number: z.number().int().positive(), title: z.string(), instructions: z.string(),
    commands: z.array(z.string()), commandExplainers: commandExplainersSchema, expectedOutput: z.string().nullable(),
    acceptanceCriteria: z.array(z.string()),
    verification: z.object({ type: z.enum(['git-state', 'output', 'file', 'manual']), commands: z.array(z.string()), expect: z.string() }),
    hint: z.string(), needsTrainerReview: z.boolean(), sourceRef: z.string()
  })),
  deliverables: z.array(z.string()), reflection: z.array(z.object({ question: z.string() })).optional()
});
export type Exercise = z.infer<typeof exerciseSchema>;
const shape = {
  id: 'id', kind: 'exercise', title: 'title', source: { file: 'file', pages: 'pages' },
  goal: '', prerequisites: [], setup: [], commandExplainers: [COMMAND_SHAPE], tasks: [{
    id: 'task', number: 1, title: '', instructions: '', commands: [], commandExplainers: [COMMAND_SHAPE], expectedOutput: null,
    acceptanceCriteria: [], verification: { type: 'manual', commands: [], expect: '' },
    hint: '', needsTrainerReview: true, sourceRef: ''
  }], deliverables: []
};
export async function generateExercise(provider: LLMProvider, chunk: Chunk, number: number, id: string,
  prompt: string, cacheDir: string, providerName: string, model: string): Promise<Exercise> {
  const key = cacheKey(chunk, prompt + JSON.stringify(shape), providerName, model, number);
  const path = join(cacheDir, key + '.json');
  try { return exerciseSchema.parse(JSON.parse(await readFile(path, 'utf8'))); } catch { /* Generate again. */ }
  const request = { system: prompt + '\nOutput shape example:\n' + JSON.stringify(shape),
    user: JSON.stringify({ kind: 'exercise', chunk, number, id }), json: true };
  for (let attempt = 0; attempt < 2; attempt++) {
    const reply = await provider.complete(request);
    try {
      const exercise = exerciseSchema.parse(JSON.parse(reply));
      await mkdir(cacheDir, { recursive: true });
      await writeFile(path, JSON.stringify(exercise));
      return exercise;
    } catch { /* Retry once. */ }
  }
  throw new Error('The response did not match the exercise format.');
}
export async function writeExercises(directory: string, exercises: Exercise[]) {
  await mkdir(directory, { recursive: true });
  for (const exercise of exercises) {
    await writeFile(join(directory, exercise.id + '.json'), JSON.stringify(exercise, null, 2));
    const lines = ['# ' + exercise.title, '', exercise.goal, '', '## Prerequisites',
      ...exercise.prerequisites.map(x => '- ' + x), '', '## Setup', ...exercise.setup.map(x => '- ' + x)];
    const addCommands = (commands: NonNullable<Exercise['commandExplainers']>) => {
      for (const c of commands) lines.push('', '### Command', '```', c.command, '```', c.whatItDoes,
        ...c.parts.map(p => '- ' + p.part + ': ' + (p.meaning ?? 'Trainer review')),
        ...(c.expectedOutput ? ['Expected output: ' + c.expectedOutput] : []),
        ...(c.watchOut ? ['Watch out: ' + c.watchOut] : []), 'Source: ' + c.sourceRef);
    };
    addCommands(exercise.commandExplainers ?? []);
    for (const t of exercise.tasks) {
      lines.push('', '## ' + t.number + '. ' + t.title, t.instructions,
        ...t.acceptanceCriteria.map(x => '- ' + x), 'Source: ' + t.sourceRef, 'Trainer review: ' + t.needsTrainerReview);
      addCommands(t.commandExplainers ?? []);
    }
    lines.push('', '## Deliverables', ...exercise.deliverables.map(x => '- ' + x),
      '', '## Reflection', ...(exercise.reflection ?? []).map(x => '- ' + x.question));
    await writeFile(join(directory, exercise.id + '.md'), lines.join('\n'));
  }
}
