import { CompletionRequest, LLMProvider } from './LLMProvider';

export type MockScenario = 'normal' | 'alwaysPass' | 'alwaysFail' | 'invalidJson' | 'slow' | 'error';
export class MockProvider implements LLMProvider {
  constructor(private readonly scenario: MockScenario = 'normal') {}

  async complete(request: CompletionRequest): Promise<string> {
    if (this.scenario === 'slow') await new Promise(resolve => setTimeout(resolve, 3000));
    if (this.scenario === 'error') throw new Error('The mock tutor is unavailable. Please try again.');
    if (this.scenario === 'invalidJson') return '{';
    const input = JSON.parse(request.user);
    if (input.kind === 'explain') {
      const text = String(input.selection ?? '');
      const topic = /branch/i.test(text) ? 'branch' : /merge/i.test(text) ? 'merge' :
        /push/i.test(text) ? 'push' : /pull/i.test(text) ? 'pull' :
        /stag/i.test(text) ? 'stage' : 'commit';
      const diagrams: Record<string, string> = {
        branch: 'flowchart LR\n  A[Commit] --> B[Main]\n  A --> C[Topic branch]',
        merge: 'flowchart LR\n  A[Main] --> C[Merge]\n  B[Topic branch] --> C',
        push: 'flowchart LR\n  A[Local repository] --> B[Remote repository]',
        pull: 'flowchart LR\n  A[Remote repository] --> B[Local repository]',
        stage: 'flowchart LR\n  A[Working directory] --> B[Staging area]',
        commit: 'gitGraph\n  commit\n  commit'
      };
      return JSON.stringify({ explanation: text ? 'This selection relates to ' + topic + '.' : 'Select some text to explain.',
        mermaid: diagrams[topic] });
    }
    if (input.kind === 'summary') {
      return JSON.stringify({
        strengths: input.firstTry > 0 ? [input.firstTry + ' steps passed on the first try.'] : ['Keep practicing the lesson.'],
        review: input.attempts > input.passed ? ['Review steps that needed another attempt.'] : ['Review any unfinished activities.'],
        summary: 'You passed ' + input.passed + ' steps and answered ' + input.correct + ' of ' + input.quizTotal + ' quiz questions correctly.'
      });
    }
    if (input.kind === 'ask') {
      const question = String(input.question ?? '').toLowerCase();
      if (input.task && /hint|help|stuck|how|what|why/.test(question)) {
        return JSON.stringify({ answer: String(input.task.hint || input.task.instructions || 'Review the task instructions with your trainer.') });
      }
      const commands: { command: string; whatItDoes: string }[] = Array.isArray(input.commands) ? input.commands : [];
      const match = commands.find(c => question.includes(c.command.toLowerCase())) ||
        commands.find(c => c.command.split(/\s+/).slice(1).some(part => part.length > 2 && question.includes(part.toLowerCase())));
      return JSON.stringify({ answer: match ? match.whatItDoes :
        'The mock tutor can explain commands listed in this section. Try asking about one of those commands.' });
    }
    const passed = this.scenario === 'alwaysPass' || (this.scenario !== 'alwaysFail' && input.passed === true);
    return JSON.stringify(passed ? {
      status: 'pass', correct: ['You completed ' + String(input.title ?? 'the step') + '.'],
      issues: [], hint: 'Keep going!', next: 'Continue to the next activity.'
    } : {
      status: 'needs_work', correct: [],
      issues: ['Expected: ' + String(input.expected ?? 'not specified') + '. Actual: ' + String(input.actual ?? 'not available') + '.'],
      hint: 'Compare the result with the activity instructions.', next: 'Review the step and try again.'
    });
  }
}
