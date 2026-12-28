import { describe, expect, it, vi } from 'vitest';
import { checkStep } from '../src/ai/checkStep';
import { MockProvider } from '../src/ai/MockProvider';

const step = { id: 'a', number: 1, title: 'Class', instructions: 'Create a class', expectedOutput: 'Class' };
const valid = JSON.stringify({ status: 'pass', correct: [], issues: [], hint: '', next: '' });

describe('checking steps', () => {
  it('retries invalid JSON and accepts a valid reply', async () => {
    const complete = vi.fn().mockResolvedValueOnce('{').mockResolvedValueOnce(valid);
    expect((await checkStep({ complete }, 'system', step, 'code')).status).toBe('pass');
    expect(complete).toHaveBeenCalledTimes(2);
  });
  it('rejects invalid shapes after one retry', async () => {
    const complete = vi.fn().mockResolvedValue('{}');
    await expect(checkStep({ complete }, 'system', step, '')).rejects.toThrow('Please try');
    expect(complete).toHaveBeenCalledTimes(2);
  });
  it('uses the supplied text for deterministic mock results', async () => {
    const provider = new MockProvider();
    expect((await checkStep(provider, '', step, 'Class')).status).toBe('pass');
    expect((await checkStep(provider, '', step, '')).status).toBe('needs_work');
  });
});
