import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { traineeLessonSchema, type TraineeLesson } from '../lessons/traineeTypes';
import { activitiesOf, isComplete, questionsOf } from '../state/workflow';
import type { Progress } from '../state/progress';

function fileId(id: string) {
  const name = id.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
  if (!name) throw new Error('Enter a lesson title or ID.');
  return name;
}
export async function saveDraft(folder: string, lesson: TraineeLesson): Promise<TraineeLesson> {
  const draft = traineeLessonSchema.parse({ ...lesson, id: fileId(lesson.id), status: 'draft' });
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, draft.id + '.json'), JSON.stringify(draft, null, 2));
  return draft;
}
export async function readDrafts(folder: string): Promise<TraineeLesson[]> {
  let files: string[];
  try { files = await readdir(folder); }
  catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return []; throw e; }
  const drafts: TraineeLesson[] = [];
  for (const file of files.filter(f => f.endsWith('.json')).sort()) {
    const draft = traineeLessonSchema.parse(JSON.parse(await readFile(join(folder, file), 'utf8')));
    if (draft.status === 'draft') drafts.push(draft);
  }
  return drafts;
}
export async function publishDraft(folder: string, lesson: TraineeLesson): Promise<TraineeLesson> {
  const published = traineeLessonSchema.parse({ ...lesson, id: fileId(lesson.id), status: 'published' });
  await mkdir(folder, { recursive: true });
  let index: { id: string; title: string; sectionCount: number; activityCount: number }[] = [];
  try { index = JSON.parse(await readFile(join(folder, 'index.json'), 'utf8')); }
  catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; }
  const entry = { id: published.id, title: published.title, sectionCount: published.sections.length,
    activityCount: activitiesOf(published).length };
  const at = index.findIndex(x => x.id === published.id);
  if (at < 0) index.push(entry); else index[at] = entry;
  await writeFile(join(folder, published.id + '.json'), JSON.stringify(published, null, 2));
  await writeFile(join(folder, 'index.json'), JSON.stringify(index, null, 2));
  return published;
}
export async function updateSchedule(folder: string, lesson: TraineeLesson, dueDate: string, scheduled: boolean) {
  if (lesson.id.startsWith('exercise:')) {
    const directory = join(folder, 'exercises');
    for (const file of await readdir(directory)) {
      if (!file.endsWith('.json')) continue;
      const path = join(directory, file), data = JSON.parse(await readFile(path, 'utf8'));
      if ('exercise:' + data.id === lesson.id) {
        await writeFile(path, JSON.stringify({ ...data, dueDate: dueDate || undefined, scheduled }, null, 2)); return;
      }
    }
    throw new Error('Exercise file not found.');
  }
  await publishDraft(folder, { ...lesson, dueDate: dueDate || undefined, scheduled });
}
const progressFileSchema = z.object({
  version: z.literal(1), traineeName: z.string(), updatedAt: z.string(),
  progress: z.record(z.object({
    activities: z.record(z.object({ status: z.enum(['pass', 'needs_work']), attempts: z.number(), updatedAt: z.string().optional() })),
    answers: z.record(z.number()), quizAttempts: z.record(z.number()).optional(),
    answerTimes: z.record(z.string()).optional(), updatedAt: z.string().optional(),
    position: z.object({ stage: z.enum(['notes', 'quiz', 'activities', 'activity']), index: z.number(), activityId: z.string().optional() }).optional()
  }))
});
export function progressFile(traineeName: string, progress: Progress, lessons: TraineeLesson[]) {
  return { version: 1 as const, traineeName, updatedAt: new Date().toISOString(), progress,
    lessons: lessons.filter(l => l.status === 'published').map(l => ({
      lessonId: l.id, title: l.title, status: isComplete(l, progress[l.id]) ? 'done' : progress[l.id] ? 'in progress' : 'not started',
      currentStep: progress[l.id]?.position ?? null,
      activities: activitiesOf(l).map(a => ({ activityId: a.id, title: a.title,
        status: a.verification.type === 'manual' ? 'waiting for review' : progress[l.id]?.activities[a.id]?.status === 'pass'
          ? 'done' : progress[l.id]?.activities[a.id] ? 'in progress' : 'not started',
        attempts: progress[l.id]?.activities[a.id]?.attempts ?? 0, updatedAt: progress[l.id]?.activities[a.id]?.updatedAt ?? null })),
      quiz: questionsOf(l).map(q => ({ questionId: q.id, attempts: progress[l.id]?.quizAttempts?.[q.id] ?? 0,
        answer: progress[l.id]?.answers[q.id] ?? null, updatedAt: progress[l.id]?.answerTimes?.[q.id] ?? null }))
    })) };
}
export async function writeProgress(folder: string, name: string, progress: Progress, lessons: TraineeLesson[]) {
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, 'awsystant-progress-' + fileId(name) + '.json'), JSON.stringify(progressFile(name, progress, lessons), null, 2));
}
export async function readProgress(folder: string) {
  let files: string[];
  try { files = await readdir(folder); }
  catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return []; throw e; }
  const records: z.infer<typeof progressFileSchema>[] = [];
  for (const file of files.filter(f => /^awsystant-progress-.*\.json$/.test(f)).sort()) {
    try {
      const parsed = progressFileSchema.safeParse(JSON.parse(await readFile(join(folder, file), 'utf8')));
      if (parsed.success) records.push(parsed.data);
    } catch { /* A partially written or unreadable progress file can be refreshed later. */ }
  }
  return records;
}
export function trainerRows(records: Awaited<ReturnType<typeof readProgress>>, lessons: TraineeLesson[]) {
  return records.flatMap(r => lessons.filter(l => l.status === 'published').map(l => {
    const p = r.progress[l.id];
    return { traineeName: r.traineeName, lessonId: l.id, lessonTitle: l.title,
      status: isComplete(l, p) ? 'done' : p ? 'in progress' : 'not started',
      currentStep: p?.position ? p.position.stage + ' ' + (p.position.index + 1) : '—',
      quizAttempts: Object.values(p?.quizAttempts ?? {}).reduce((a, b) => a + b, 0),
      activities: activitiesOf(l).map(a => ({ title: a.title, status: a.verification.type === 'manual' ? 'waiting for review' :
        p?.activities[a.id]?.status === 'pass' ? 'done' : p?.activities[a.id] ? 'in progress' : 'not started',
        attempts: p?.activities[a.id]?.attempts ?? 0 })) };
  }));
}
