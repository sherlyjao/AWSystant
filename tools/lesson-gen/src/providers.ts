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

// The mock copies excerpts and numbered steps from the supplied chunk.
export class MockProvider implements LLMProvider {
  async complete(request: CompletionRequest): Promise<string> {
    const { chunk, number, id } = JSON.parse(request.user) as { chunk: Chunk; number: number; id: string };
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
        answerIndex: 0, explanation: 'It is the first numbered item in this section.' },
      { id: 'third', question: 'Which item is listed third?', options: steps.slice(0, 3).map(s => s.text),
        answerIndex: 2, explanation: 'It is the third numbered item in this section.' }
    ] : [];
    const lesson: Lesson = {
      id, title: chunk.file.replace(/\.pdf$/i, ''), source: { file: chunk.file, pages: page },
      objectives: [],
      sections: [{
        id: 'section-' + number, number, title: chunk.title, pageRef: page, sourceRef: chunk.file + ' p. ' + page,
        notes: lines.filter(s => !/^\d+[.)]\s/.test(s)).slice(0, 4),
        keyTerms: [],
        visuals: steps.length >= 2 ? [{
          id: 'steps-' + number, type: 'steps', title: 'Steps in the material',
          caption: 'Numbered items in source order.',
          steps: steps.slice(0, 11).map(s => ({ label: String(s.number), detail: s.text }))
        }] : [],
        activities, quickChecks
      }]
    };
    return JSON.stringify(lesson);
  }
}
