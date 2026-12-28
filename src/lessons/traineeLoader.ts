import { readdir, readFile } from 'node:fs/promises';
import { join, basename } from 'node:path';
import { z } from 'zod';
import { traineeLessonSchema, TraineeLesson } from './traineeTypes';

const indexSchema = z.array(z.object({
  id: z.string(), title: z.string(), sectionCount: z.number(), activityCount: z.number()
}));
export async function loadTraineeLessons(directory: string): Promise<TraineeLesson[]> {
  const index = indexSchema.parse(JSON.parse(await readFile(join(directory, 'index.json'), 'utf8')));
  const files = await readdir(directory);
  const lessons: TraineeLesson[] = [];
  for (const entry of index) {
    const file = entry.id + '.json';
    if (basename(file) !== file || !files.includes(file)) throw new Error('A lesson file is missing.');
    lessons.push(traineeLessonSchema.parse(JSON.parse(await readFile(join(directory, file), 'utf8'))));
  }
  return lessons;
}
