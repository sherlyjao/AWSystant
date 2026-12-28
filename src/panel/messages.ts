import { z } from 'zod';
import type { TraineeLesson } from '../lessons/traineeTypes';
import type { Progress } from '../state/progress';
import type { CheckResult } from '../ai/LLMProvider';

const panelMessage = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ready') }),
  z.object({ type: z.literal('check'), lessonId: z.string(), activityId: z.string() }),
  z.object({ type: z.literal('manual'), lessonId: z.string(), activityId: z.string() }),
  z.object({ type: z.literal('answer'), lessonId: z.string(), questionId: z.string(), index: z.number().int() }),
  z.object({ type: z.literal('ask'), lessonId: z.string(), sectionId: z.string(), question: z.string() }),
  z.object({ type: z.literal('summary'), lessonId: z.string() }),
  z.object({ type: z.literal('export') }),
  z.object({ type: z.literal('copy'), text: z.string() })
]);
export type PanelMessage = z.infer<typeof panelMessage>;
export function isPanelMessage(value: unknown): value is PanelMessage {
  return panelMessage.safeParse(value).success;
}
export type HostMessage =
  | { type: 'state'; lessons: TraineeLesson[]; progress: Progress }
  | { type: 'result'; activityId: string; result: CheckResult }
  | { type: 'answer'; questionId: string; correct: boolean; explanation: string }
  | { type: 'summary'; lessonId: string; strengths: string[]; review: string[]; summary: string }
  | { type: 'reply'; answer: string }
  | { type: 'explanation'; explanation: string; mermaid?: string }
  | { type: 'error'; message: string }
  | { type: 'busy'; busy: boolean };
