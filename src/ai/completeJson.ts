import { z } from 'zod';
import type { LLMProvider } from './LLMProvider';

export async function completeJson<T>(provider: LLMProvider, input: object, schema: z.ZodType<T>): Promise<T> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const reply = await provider.complete({ system: 'Return JSON for the requested mock response.', user: JSON.stringify(input), json: true });
    try { return schema.parse(JSON.parse(reply)); } catch { /* Try one more time. */ }
  }
  throw new Error('The mock tutor returned an unreadable response. Please try again.');
}
