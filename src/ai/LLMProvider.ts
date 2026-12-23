export interface CompletionRequest {
  system: string;
  user: string;
  json: boolean;
}
export interface LLMProvider {
  complete(request: CompletionRequest): Promise<string>;
}
export interface CheckResult {
  status: 'pass' | 'needs_work';
  correct: string[];
  issues: string[];
  hint: string;
  next: string;
}
