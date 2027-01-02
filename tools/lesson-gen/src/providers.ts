import type { CompletionRequest, LLMProvider } from '../../../src/ai/LLMProvider';
import type { Chunk, Lesson } from './types';
import { pageRef } from './chunk';

export function externalAllowed(confirmed: boolean, env: NodeJS.ProcessEnv): boolean {
  return confirmed && env.ALLOW_EXTERNAL_AI === 'yes';
}

export class OpenAIProvider implements LLMProvider {
  private readonly key: string;
  private readonly model: string;
  constructor(confirmed: boolean, env: NodeJS.ProcessEnv = process.env) {
    if (!externalAllowed(confirmed, env)) throw new Error('External AI requires ALLOW_EXTERNAL_AI=yes and --confirm-external.');
    if (!env.LLM_MODEL || !env.LLM_API_KEY) throw new Error('Set LLM_MODEL and LLM_API_KEY for the real provider.');
    this.key = env.LLM_API_KEY;
    this.model = env.LLM_MODEL;
  }
  async complete(request: CompletionRequest): Promise<string> {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + this.key },
      body: JSON.stringify({
        model: this.model, temperature: 0,
        response_format: { type: 'json_object' },
        messages: [{ role: 'system', content: request.system }, { role: 'user', content: request.user }]
      }),
      signal: AbortSignal.timeout(120000)
    });
    if (!response.ok) throw new Error('The AI service could not complete the request.');
    const body = await response.json() as { choices?: { message?: { content?: string } }[] };
    const content = body.choices?.[0]?.message?.content;
    if (typeof content !== 'string') throw new Error('The AI service returned no text.');
    return content;
  }
}

// Copy command lines from the source without guessing their meaning.
function sourceCommands(chunk: Chunk) {
  const sourceRef = chunk.file + ' p. ' + pageRef(chunk.pages);
  const commands: { command: string; terminal: boolean }[] = [];
  let inFence = false, shellBlock = false;
  for (const line of chunk.text.split('\n')) {
    const fence = /^\s*```(\w*)\s*$/.exec(line);
    if (fence) {
      if (inFence) { inFence = false; shellBlock = false; }
      else { inFence = true; shellBlock = ['', 'bash', 'sh', 'shell', 'zsh', 'terminal'].includes(fence[1].toLowerCase()); }
      continue;
    }
    const prompt = /^\s*\$\s+(.+)$/.exec(line);
    const plain = /^\s*((?:git|npm|node)\s+.+)$/.exec(line);
    const inline = [...line.matchAll(/`((?:git|npm|node)\s+[^`]+)`/g)].map(m => m[1]);
    const found = prompt ? [prompt[1]] : plain ? [plain[1]] : shellBlock && line.trim() ? [line.trim()] : inline;
    for (const value of found) {
      const command = value.trim();
      if (!commands.some(c => c.command === command)) commands.push({ command, terminal: !!prompt || shellBlock });
    }
  }
  return commands.map(({ command, terminal }) => {
    const parts = command.match(/"[^"]*"|'[^']*'|\S+/g) ?? [];
    return { command, ...(terminal ? { whereToRun: 'Terminal' } : {}),
      whatItDoes: 'Ask your trainer to explain this command.',
      parts: parts.map(part => ({ part, meaning: null })), sourceRef, needsTrainerReview: true };
  });
}

// The mock copies excerpts and numbered steps from the supplied chunk.
export class MockProvider implements LLMProvider {
  async complete(request: CompletionRequest): Promise<string> {
    const input = JSON.parse(request.user) as { kind?: string; chunk: Chunk; number: number; id: string };
    const { chunk, number, id } = input;
    if (input.kind === 'exercise') {
      const page = pageRef(chunk.pages);
      const lines = chunk.text.split('\n').filter(Boolean);
      const numbered = lines.flatMap(line => {
        const match = /^(\d+)[.)]\s+(.+)$/.exec(line);
        return match ? [{ number: Number(match[1]), text: match[2] }] : [];
      });
      const items = numbered.length ? numbered : [{ number: 1, text: chunk.text }];
      return JSON.stringify({
        id, kind: 'exercise', title: chunk.file.replace(/\.pdf$/i, ''),
        source: { file: chunk.file, pages: page }, goal: '', prerequisites: [], setup: [],
        visuals: [], commandExplainers: sourceCommands(chunk),
        tasks: items.map((item, i) => ({
          id: 'task-' + (i + 1), number: item.number, title: 'Task ' + item.number,
          instructions: item.text, commands: [], expectedOutput: null,
          acceptanceCriteria: [], verification: { type: 'manual', commands: [], expect: '' },
          hint: '', needsTrainerReview: true, sourceRef: chunk.file + ' p. ' + page
        })), deliverables: []
      });
    }
    const lines = chunk.text.split('\n').filter(Boolean);
    const page = pageRef(chunk.pages);
    const steps = lines.flatMap(line => {
      const match = /^(\d+)[.)]\s+(.+)$/.exec(line);
      return match ? [{ number: Number(match[1]), text: match[2] }] : [];
    });
    const activities = steps.map((s, i) => ({
      id: 'activity-' + (i + 1), number: s.number, title: s.text.slice(0, 80),
      instructions: s.text, commands: [], expectedOutput: null,
      verification: { type: 'manual' as const, commands: [], expect: '' },
      hint: '', needsTrainerReview: true, sourceRef: chunk.file + ' p. ' + page
    }));
    const quickChecks = steps.length >= 3 && new Set(steps.map(s => s.text)).size === steps.length ? [
      { id: 'first', question: 'Which item is listed first?', options: steps.slice(0, 3).map(s => s.text),
        answerIndex: 0, explanation: 'It is the first numbered item in this section.',
        optionExplanations: ['This is the first item.', 'This is the second item.', 'This is the third item.'] },
      { id: 'third', question: 'Which item is listed third?', options: steps.slice(0, 3).map(s => s.text),
        answerIndex: 2, explanation: 'It is the third numbered item in this section.',
        optionExplanations: ['This is the first item.', 'This is the second item.', 'This is the third item.'] }
    ] : lines.length ? [{ id: 'opening', question: 'Which text appears at the start of this section?',
      options: [lines[0], 'No text is provided.'], answerIndex: 0,
      explanation: 'This is the opening text in the source section.',
      optionExplanations: ['This is the opening text.', 'The source contains text.'] }] : [];
    const lesson: Lesson = {
      id, title: chunk.file.replace(/\.pdf$/i, ''), source: { file: chunk.file, pages: page },
      objectives: [],
      sections: [{
        id: 'section-' + number, number, title: chunk.title, pageRef: page, sourceRef: chunk.file + ' p. ' + page,
        notes: lines.filter(s => !/^\d+[.)]\s/.test(s)).slice(0, 4),
        keyTerms: [],
        visuals: [], commandExplainers: sourceCommands(chunk),
        activities, quickChecks
      }]
    };
    return JSON.stringify(lesson);
  }
}
