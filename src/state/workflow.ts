import type { Activity, TraineeLesson } from '../lessons/traineeTypes';
import type { LessonProgress, Progress } from './progress';

export type LessonStatus = 'locked' | 'available' | 'in progress' | 'complete';
export function activitiesOf(lesson: TraineeLesson): Activity[] {
  return lesson.sections.flatMap(s => s.activities);
}
export function questionsOf(lesson: TraineeLesson) {
  return lesson.kind === 'exercise' ? [] : lesson.sections.flatMap(s => s.quickChecks);
}
export function isComplete(lesson: TraineeLesson, progress?: LessonProgress): boolean {
  const activities = activitiesOf(lesson), questions = questionsOf(lesson);
  return activities.length + questions.length > 0 &&
    activities.every(a => a.verification.type !== 'manual' && progress?.activities[a.id]?.status === 'pass') &&
    questions.every(q => progress?.answers[q.id] === q.answerIndex);
}
export function lessonRows(lessons: TraineeLesson[], progress: Progress, requirePrevious: boolean) {
  let previousComplete = true;
  return lessons.filter(l => l.status === 'published' && l.scheduled !== false).map((lesson, index) => {
    const p = progress[lesson.id];
    const done = isComplete(lesson, p);
    const started = !!p?.position || !!Object.keys(p?.activities ?? {}).length || !!Object.keys(p?.answers ?? {}).length;
    const status: LessonStatus = requirePrevious && !previousComplete ? 'locked' : done ? 'complete' : started ? 'in progress' : 'available';
    previousComplete = done;
    return { id: lesson.id, kind: lesson.kind || 'lesson', title: lesson.title, description: lesson.description || lesson.objectives[0] || lesson.title,
      dueDate: lesson.dueDate, number: index + 1, status };
  });
}
export type LessonRow = ReturnType<typeof lessonRows>[number];
export function activityAvailable(lesson: TraineeLesson, progress: LessonProgress | undefined, id: string): boolean {
  const activities = activitiesOf(lesson);
  const index = activities.findIndex(a => a.id === id);
  if (index < 0) return false;
  return activities.slice(0, index).every(a => a.verification.type === 'manual' || progress?.activities[a.id]?.status === 'pass');
}
export function quizPassed(lesson: TraineeLesson, progress?: LessonProgress): boolean {
  return questionsOf(lesson).every(q => progress?.answers[q.id] === q.answerIndex);
}
