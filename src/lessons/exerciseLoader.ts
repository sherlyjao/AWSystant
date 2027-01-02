import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { visualsSchema } from './visualSchema';
import { commandExplainersSchema } from './commandSchema';
import { codeCheckSchema, documentationSchema, type TraineeLesson } from './traineeTypes';

const exerciseSchema = z.object({
  id: z.string(), kind: z.literal('exercise'), title: z.string(),
  status: z.enum(['draft', 'published']).default('published'), scheduled: z.boolean().optional(), description: z.string().optional(), dueDate: z.string().optional(),
  visuals: visualsSchema.optional(), commandExplainers: commandExplainersSchema,
  source: z.object({ file: z.string(), pages: z.string() }), goal: z.string(),
  prerequisites: z.array(z.string()), setup: z.array(z.string()),
  tasks: z.array(z.object({
    id: z.string(), number: z.number().int().positive(), title: z.string(), instructions: z.string(),
    commands: z.array(z.string()), commandExplainers: commandExplainersSchema, expectedOutput: z.string().nullable(), acceptanceCriteria: z.array(z.string()),
    codeCheck: codeCheckSchema.optional(), documentation: documentationSchema.optional(),
    referenceAnswer: z.string().optional(),
    verification: z.object({ type: z.enum(['git-state', 'output', 'file', 'manual']), commands: z.array(z.string()), expect: z.string() }),
    hint: z.string(), needsTrainerReview: z.boolean(), sourceRef: z.string()
  })),
  deliverables: z.array(z.string()), reflection: z.array(z.object({ question: z.string() })).optional()
});
export type ExerciseView = TraineeLesson & {
  kind: 'exercise'; prerequisites: string[]; setup: string[]; deliverables: string[];
  reflection: { question: string }[];
  criteria: Record<string, string[]>;
};

export async function loadExercises(directory: string): Promise<ExerciseView[]> {
  let files: string[];
  try { files = await readdir(directory); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
  const result: ExerciseView[] = [];
  for (const file of files.filter(f => f.endsWith('.json')).sort()) {
    const e = exerciseSchema.parse(JSON.parse(await readFile(join(directory, file), 'utf8')));
    const id = 'exercise:' + e.id;
    const tasks = e.tasks.map(t => ({ ...t, id: id + ':' + t.id }));
    result.push({
      id, kind: 'exercise', title: e.title, status: e.status, scheduled: e.scheduled, description: e.description, dueDate: e.dueDate,
      source: e.source, objectives: e.goal ? [e.goal] : [],
      prerequisites: e.prerequisites, setup: e.setup, deliverables: e.deliverables,
      reflection: e.reflection ?? [], criteria: Object.fromEntries(tasks.map(t => [t.id, t.acceptanceCriteria])),
      sections: [{ id: id + ':tasks', number: 1, title: 'Tasks', pageRef: e.source.pages,
        sourceRef: e.source.file, notes: [], keyTerms: [], visuals: e.visuals ?? [], commandExplainers: e.commandExplainers, activities: tasks, quickChecks: [] }]
    });
  }
  return result;
}
