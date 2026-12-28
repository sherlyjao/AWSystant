import type { TraineeLesson } from '../lessons/traineeTypes';

export interface ActivityProgress { status: 'pass' | 'needs_work'; attempts: number }
export interface LessonProgress {
  activities: Record<string, ActivityProgress>;
  answers: Record<string, number>;
}
export type Progress = Record<string, LessonProgress>;
export function emptyProgress(): LessonProgress { return { activities: {}, answers: {} }; }
export function recordCheck(p: LessonProgress, id: string, passed: boolean): LessonProgress {
  return { ...p, activities: { ...p.activities, [id]: {
    status: passed ? 'pass' : 'needs_work', attempts: (p.activities[id]?.attempts ?? 0) + 1
  } } };
}
export function sectionStatus(section: TraineeLesson['sections'][number], p: LessonProgress) {
  const values = section.activities.map(a => p.activities[a.id]);
  if (values.length && values.every(v => v?.status === 'pass')) return 'done';
  if (values.some(Boolean) || section.quickChecks.some(q => q.id in p.answers)) return 'in progress';
  return 'not started';
}
export function stats(lesson: TraineeLesson, p: LessonProgress) {
  const activities = lesson.sections.flatMap(s => s.activities);
  const checks = lesson.sections.flatMap(s => s.quickChecks);
  return {
    passed: activities.filter(a => p.activities[a.id]?.status === 'pass').length,
    total: activities.length,
    attempts: activities.reduce((n, a) => n + (p.activities[a.id]?.attempts ?? 0), 0),
    firstTry: activities.filter(a => p.activities[a.id]?.status === 'pass' && p.activities[a.id].attempts === 1).length,
    correct: checks.filter(q => p.answers[q.id] === q.answerIndex).length,
    quizTotal: checks.length
  };
}
