import { z } from 'zod';
import { LessonStep } from '../lessons/lessonTypes';
import { CheckResult, LLMProvider } from './LLMProvider';

const resultSchema = z.object({
  status: z.enum(['pass', 'needs_work']),
  correct: z.array(z.string()),
  issues: z.array(z.string()),
  hint: z.string(),
  next: z.string()
});

export async function checkStep(provider: LLMProvider, system: string,
  step: LessonStep, code: string): Promise<CheckResult> {
  const request = {
    system,
    user: JSON.stringify({ instructions: step.instructions, expectedOutput: step.expectedOutput, code, title: step.title, passed: code.includes(step.expectedOutput ?? step.title), expected: step.expectedOutput, actual: code }),
    json: true
  };
  for (let attempt = 0; attempt < 2; attempt++) {
    const reply = await provider.complete(request);
    try {
      return resultSchema.parse(JSON.parse(reply));
    } catch {
      // Retry malformed replies once.
    }
  }
  throw new Error('The review could not be read. Please try checking again.');
}
