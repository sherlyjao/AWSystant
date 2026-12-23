import { CompletionRequest, LLMProvider } from './LLMProvider';

export class MockProvider implements LLMProvider {
  private calls = 0;

  async complete(_request: CompletionRequest): Promise<string> {
    this.calls++;
    return JSON.stringify(this.calls % 2 === 1 ? {
      status: 'pass',
      correct: ['The sample step is complete (mock review).'],
      issues: [],
      hint: 'Keep going!',
      next: 'Continue to the next step.'
    } : {
      status: 'needs_work',
      correct: ['You have started the sample task (mock review).'],
      issues: ['The mock review requests one more look.'],
      hint: 'Compare your code with the step instructions.',
      next: 'Update your code and check again.'
    });
  }
}
