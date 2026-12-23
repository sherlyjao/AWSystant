import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { Lesson } from './lessonTypes';

const lessonSchema = z.object({
  title: z.string().min(1),
  steps: z.array(z.object({
    id: z.string().min(1),
    number: z.number().int().positive(),
    title: z.string().min(1),
    instructions: z.string().min(1),
    expectedOutput: z.string()
  })).min(1)
}).refine(lesson => new Set(lesson.steps.map(s => s.id)).size === lesson.steps.length,
  'Step IDs must be unique');

export function parseLesson(text: string): Lesson {
  return lessonSchema.parse(JSON.parse(text));
}

export async function loadLesson(path: string): Promise<Lesson> {
  return parseLesson(await readFile(path, 'utf8'));
}
