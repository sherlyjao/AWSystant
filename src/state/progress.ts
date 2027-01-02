import type { Activity, Section, TraineeLesson } from '../lessons/traineeTypes';

export interface ActivityProgress { status: 'pass' | 'needs_work'; attempts: number; updatedAt?: string }
export interface LessonProgress {
  activities: Record<string, ActivityProgress>;
  answers: Record<string, number>;
  quizAttempts?: Record<string, number>;
  answerTimes?: Record<string, string>;
  updatedAt?: string;
  position?: { stage: 'notes' | 'quiz' | 'activities' | 'activity'; index: number; activityId?: string };
}
export type Progress = Record<string, LessonProgress>;
export function emptyProgress(): LessonProgress { return { activities: {}, answers: {} }; }
export function recordCheck(p: LessonProgress, id: string, passed: boolean): LessonProgress {
  const now = new Date().toISOString();
  return { ...p, updatedAt: now, activities: { ...p.activities, [id]: {
    status: passed ? 'pass' : 'needs_work', attempts: (p.activities[id]?.attempts ?? 0) + 1, updatedAt: now
  } } };
}
// Manual activities are reserved for future trainer review.
export function recordActivityCheck(p: LessonProgress, activity: Activity, passed: boolean): LessonProgress {
  return activity.verification.type === 'manual' ? p : recordCheck(p, activity.id, passed);
}
export function recordAnswer(p: LessonProgress, id: string, index: number): LessonProgress {
  const now = new Date().toISOString();
  return { ...p, answers: { ...p.answers, [id]: index },
    updatedAt: now, answerTimes: { ...p.answerTimes, [id]: now },
    quizAttempts: { ...p.quizAttempts, [id]: (p.quizAttempts?.[id] ?? 0) + 1 } };
}
export function pendingReviews(activities: Activity[]) {
  return activities.filter(a => a.verification.type === 'manual').map(a => ({
    activityId: a.id, title: a.title, status: 'pending trainer review' as const
  }));
}
export function sectionStatus(section: Section, p: LessonProgress) {
  const automatic = section.activities.filter(a => a.verification.type !== 'manual');
  const values = automatic.map(a => p.activities[a.id]);
  if (automatic.length === section.activities.length && values.length && values.every(v => v?.status === 'pass')) return 'done';
  if (values.some(Boolean) || section.quickChecks.some(q => q.id in p.answers)) return 'in progress';
  return 'not started';
}
export function stats(lesson: TraineeLesson, p: LessonProgress) {
  const activities = lesson.sections.flatMap(s => s.activities);
  const automatic = activities.filter(a => a.verification.type !== 'manual');
  const checks = lesson.sections.flatMap(s => s.quickChecks);
  return {
    passed: automatic.filter(a => p.activities[a.id]?.status === 'pass').length,
    total: activities.length,
    attempts: automatic.reduce((n, a) => n + (p.activities[a.id]?.attempts ?? 0), 0),
    firstTry: automatic.filter(a => p.activities[a.id]?.status === 'pass' && p.activities[a.id].attempts === 1).length,
    correct: checks.filter(q => p.answers[q.id] === q.answerIndex).length,
    quizTotal: checks.length,
    pendingTrainerReview: pendingReviews(activities)
  };
}
// Export a snapshot without changing the saved progress format.
export function progressSnapshot(lessons: TraineeLesson[], progress: Progress) {
  const snapshot: Record<string, LessonProgress & { pendingTrainerReview?: ReturnType<typeof pendingReviews> }> = { ...progress };
  for (const lesson of lessons) {
    const p = progress[lesson.id] ?? emptyProgress();
    const activities = lesson.sections.flatMap(s => s.activities);
    const automaticIds = new Set(activities.filter(a => a.verification.type !== 'manual').map(a => a.id));
    snapshot[lesson.id] = {
      ...p,
      activities: Object.fromEntries(Object.entries(p.activities).filter(([id]) => automaticIds.has(id))),
      pendingTrainerReview: pendingReviews(activities)
    };
  }
  return snapshot;
}
