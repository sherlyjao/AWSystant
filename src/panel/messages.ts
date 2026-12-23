import type { Lesson } from '../lessons/lessonTypes';
import type { CheckResult } from '../ai/LLMProvider';

export type PanelMessage =
  | { type: 'loadLesson' }
  | { type: 'checkStep'; stepId: string };

export type HostMessage =
  | { type: 'lesson'; lesson: Lesson }
  | { type: 'result'; stepId: string; result: CheckResult }
  | { type: 'error'; message: string }
  | { type: 'busy'; busy: boolean };

export function isPanelMessage(value: unknown): value is PanelMessage {
  if (!value || typeof value !== 'object') return false;
  const message = value as Record<string, unknown>;
  return message.type === 'loadLesson' ||
    (message.type === 'checkStep' && typeof message.stepId === 'string');
}
