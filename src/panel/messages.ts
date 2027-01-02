import { z } from 'zod';
import type { TraineeLesson } from '../lessons/traineeTypes';
import type { Progress } from '../state/progress';
import type { CheckResult } from '../ai/LLMProvider';
import type { LessonRow } from '../state/workflow';
import type { trainerRows } from '../trainer/sharedFolder';

const panelMessage = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ready') }),
  z.object({ type: z.literal('position'), lessonId: z.string(), position: z.object({
    stage: z.enum(['notes', 'quiz', 'activities', 'activity']), index: z.number().int().nonnegative(), activityId: z.string().optional()
  }) }),
  z.object({ type: z.literal('trainerBrowse') }),
  z.object({ type: z.literal('trainerConvert'), url: z.string().optional() }),
  z.object({ type: z.literal('trainerSave'), lesson: z.unknown() }),
  z.object({ type: z.literal('trainerPublish'), lesson: z.unknown() }),
  z.object({ type: z.literal('trainerSchedule'), lessonId: z.string(), dueDate: z.string().regex(/^(?:\d{4}-\d{2}-\d{2})?$/), scheduled: z.boolean() }),
  z.object({ type: z.literal('refresh') }),
  z.object({ type: z.literal('check'), lessonId: z.string(), activityId: z.string() }),
  z.object({ type: z.literal('answer'), lessonId: z.string(), questionId: z.string(), index: z.number().int() }),
  z.object({ type: z.literal('ask'), lessonId: z.string(), sectionId: z.string(), activityId: z.string().optional(), question: z.string() }),
  z.object({ type: z.literal('help'), lessonId: z.string(), activityId: z.string().optional() }),
  z.object({ type: z.literal('documentation'), lessonId: z.string(), activityId: z.string() }),
  z.object({ type: z.literal('summary'), lessonId: z.string() }),
  z.object({ type: z.literal('export') }),
  z.object({ type: z.literal('copy'), text: z.string() })
]);
export type PanelMessage = z.infer<typeof panelMessage>;
export function isPanelMessage(value: unknown): value is PanelMessage {
  return panelMessage.safeParse(value).success;
}
export type HostMessage =
  | { type: 'workflow'; lessons: TraineeLesson[]; progress: Progress; rows: LessonRow[]; role: 'trainee' | 'trainer' }
  | { type: 'trainer'; drafts: TraineeLesson[]; sources: string[]; rows: ReturnType<typeof trainerRows> }
  | { type: 'help'; message: string }
  | { type: 'documentation'; comment: string }
  | { type: 'result'; activityId: string; result: CheckResult }
  | { type: 'answer'; questionId: string; correct: boolean; explanation: string }
  | { type: 'summary'; lessonId: string; strengths: string[]; review: string[]; summary: string }
  | { type: 'reply'; answer: string }
  | { type: 'explanation'; explanation: string; mermaid?: string }
  | { type: 'error'; message: string }
  | { type: 'busy'; busy: boolean };
