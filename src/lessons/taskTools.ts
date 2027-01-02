import type { Activity } from './traineeTypes';
import type { CheckResult } from '../ai/LLMProvider';

// Check the saved task requirements against the current document text.
export function evaluateCode(check: NonNullable<Activity['codeCheck']>, text: string): CheckResult {
  const correct = check.checks.filter(c => text.includes(c.contains)).map(c => c.description);
  const issues = check.checks.filter(c => !text.includes(c.contains)).map(c => c.description);
  return { status: issues.length ? 'needs_work' : 'pass', correct, issues,
    hint: issues.length ? 'Review the missing requirements in the task.' : 'All listed text requirements were found.',
    next: issues.length ? 'Update your file and check again.' : 'Continue to the next task.' };
}

// Add the trainer's guidance to the text check without changing the trainee's file.
export function evaluateActivity(activity: Activity, text: string): CheckResult {
  if (!activity.codeCheck) throw new Error('This task needs trainer review.');
  const result = evaluateCode(activity.codeCheck, text);
  const normalize = (value: string) => value.replace(/\s+/g, ' ').trim();
  if (activity.referenceAnswer && normalize(text).includes(normalize(activity.referenceAnswer))) {
    result.correct.push('The supplied reference answer is present.');
  }
  if (result.status === 'needs_work' && activity.hint) result.hint = activity.hint;
  if (result.status === 'needs_work' && activity.expectedOutput) {
    result.next = 'Compare your work with the expected output, then check again.';
  }
  return result;
}

// Produce a draft for the trainee to copy and review. The extension never edits their file.
export function documentationComment(doc: NonNullable<Activity['documentation']>): string {
  const clean = (s: string) => s.replace(/\*\//g, '* /').replace(/[\r\n]+/g, ' ');
  const lines = [clean(doc.summary), ...(doc.params || []).map(p => '@param ' + clean(p.name) + ' ' + clean(p.description))];
  if (doc.returns) lines.push('@returns ' + clean(doc.returns));
  return '/**\n' + lines.map(l => ' * ' + l).join('\n') + '\n */';
}
