import * as vscode from 'vscode';
import { join, resolve } from 'node:path';
import { access } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { loadTraineeLessons } from '../lessons/traineeLoader';
import { loadExercises } from '../lessons/exerciseLoader';
import type { TraineeLesson } from '../lessons/traineeTypes';
import { MockProvider, MockScenario } from '../ai/MockProvider';
import { completeJson } from '../ai/completeJson';
import { emptyProgress, progressSnapshot, stats, Progress } from '../state/progress';
import { HostMessage, isPanelMessage } from './messages';

const summarySchema = z.object({ strengths: z.array(z.string()), review: z.array(z.string()), summary: z.string() });
const explanationSchema = z.object({ explanation: z.string(), mermaid: z.string().optional() });
const replySchema = z.object({ answer: z.string() });

const viewTheme = z.enum(['vscode', 'royal', 'forest', 'sunset', 'violet', 'mono', 'aurora', 'pulse']);
export class AwsystantViewProvider implements vscode.WebviewViewProvider {
  private static webviews = new Set<vscode.Webview>();
  private view?: vscode.WebviewView | vscode.WebviewPanel;
  private lessons: TraineeLesson[] = [];
  private busy = false;
  private pendingExplanation?: { explanation: string; mermaid?: string };
  private progress: Progress;
  constructor(private readonly context: vscode.ExtensionContext) {
    this.progress = context.globalState.get<Progress>('traineeProgress', {});
  }
  private send(message: HostMessage) { return this.view?.webview.postMessage(message); }
  private provider() {
    const scenario = vscode.workspace.getConfiguration('awsystant').get<MockScenario>('mockScenario', 'normal');
    return new MockProvider(scenario);
  }
  private async save() {
    await this.context.globalState.update('traineeProgress', this.progress);
    await this.send({ type: 'state', lessons: this.lessons, progress: this.progress });
  }
  private async load() {
    const setting = vscode.workspace.getConfiguration('awsystant').get<string>('lessonsPath', 'samples/lessons');
    const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? this.context.extensionUri.fsPath;
    const directory = resolve(root, setting);
    let exercises = await loadExercises(join(directory, 'exercises'));
    if (!exercises.length && setting === 'samples/lessons') {
      exercises = await loadExercises(join(this.context.extensionUri.fsPath, 'tools/lesson-gen/out/exercises'));
    }
    let hasIndex = true;
    try { await access(join(directory, 'index.json')); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT' || !exercises.length) throw error;
      hasIndex = false;
    }
    const lessons = hasIndex ? await loadTraineeLessons(directory) : [];
    this.lessons = [...lessons, ...exercises];
    await this.send({ type: 'state', lessons: this.lessons, progress: this.progress });
  }
  resolveWebviewView(view: vscode.WebviewView | vscode.WebviewPanel): void {
    this.view = view;
    const root = this.context.extensionUri;
    const webview = view.webview;
    webview.options = { enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(root, 'media')] };
    const asset = (name: string) => webview.asWebviewUri(vscode.Uri.joinPath(root, 'media', name));
    const nonce = randomBytes(16).toString('hex');
    webview.html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource}; script-src 'nonce-${nonce}';">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <link rel="stylesheet" href="${asset('main.css')}"></head>
      <body><main id="app"></main><script nonce="${nonce}" src="${asset('deck.js')}"></script><script nonce="${nonce}" src="${asset('vendor/mermaid.min.js')}"></script><script nonce="${nonce}" src="${asset('main.js')}"></script></body></html>`;
    AwsystantViewProvider.webviews.add(webview);
    view.onDidDispose(() => AwsystantViewProvider.webviews.delete(webview));
    webview.onDidReceiveMessage(async (raw: unknown) => {
      // View preferences are shared by both layouts and do not affect lesson progress.
      if (raw && typeof raw === 'object' && 'type' in raw && raw.type === 'viewTheme') {
        const theme = viewTheme.safeParse('theme' in raw ? raw.theme : undefined);
        if (theme.success) {
          await this.context.globalState.update('awsystant.viewTheme', theme.data);
          for (const target of AwsystantViewProvider.webviews) {
            await target.postMessage({ type: 'viewTheme', theme: theme.data });
          }
        }
        return;
      }
      if (!isPanelMessage(raw) || this.busy) return;
      this.busy = true;
      await this.send({ type: 'busy', busy: true });
      try {
        if (raw.type === 'ready') {
          await webview.postMessage({ type: 'viewTheme', theme: this.context.globalState.get('awsystant.viewTheme', 'vscode') });
          await this.load();
          if (this.pendingExplanation) {
            await this.send({ type: 'explanation', ...this.pendingExplanation });
            this.pendingExplanation = undefined;
          }
          return;
        }
        if (raw.type === 'export') { await this.exportProgress(); return; }
        if (raw.type === 'copy') { await vscode.env.clipboard.writeText(raw.text); return; }
        const lesson = this.lessons.find(l => l.id === raw.lessonId);
        if (!lesson) throw new Error('Lesson not found. Reload the panel.');
        const p = this.progress[lesson.id] ?? emptyProgress();
        if (raw.type === 'check') {
          const activity = lesson.sections.flatMap(s => s.activities).find(a => a.id === raw.activityId);
          if (!activity) throw new Error('Activity not found.');
          if (activity.verification.type === 'manual') return;
          await this.send({ type: 'error', message: 'Automatic checking is unavailable. This step needs trainer review.' });
        } else if (raw.type === 'answer') {
          const q = lesson.sections.flatMap(s => s.quickChecks).find(q => q.id === raw.questionId);
          if (!q || raw.index < 0 || raw.index >= q.options.length) throw new Error('Question not found.');
          this.progress[lesson.id] = { ...p, answers: { ...p.answers, [q.id]: raw.index } };
          await this.save();
          await this.send({ type: 'answer', questionId: q.id, correct: q.answerIndex === raw.index, explanation: q.explanation });
        } else if (raw.type === 'summary') {
          const summary = await completeJson(this.provider(), { kind: 'summary', ...stats(lesson, p) }, summarySchema);
          await this.send({ type: 'summary', lessonId: lesson.id, ...summary });
        } else if (raw.type === 'ask') {
          const section = lesson.sections.find(s => s.id === raw.sectionId);
          if (!section) throw new Error('Section not found.');
          const reply = await completeJson(this.provider(), { kind: 'ask', question: raw.question,
            sectionTitle: section.title, commands: [...(section.commandExplainers ?? []),
              ...section.activities.flatMap(a => a.commandExplainers ?? [])] }, replySchema);
          await this.send({ type: 'reply', ...reply });
        }
      } catch (error) {
        await this.send({ type: 'error', message: error instanceof Error ? error.message : 'Something went wrong. Please try again.' });
      } finally {
        this.busy = false;
        await this.send({ type: 'busy', busy: false });
      }
    });
  }
  async explainSelection() {
    const editor = vscode.window.activeTextEditor;
    if (!editor || editor.selection.isEmpty) {
      await vscode.window.showInformationMessage('Select some text in the editor first.');
      return;
    }
    try {
      const result = await completeJson(this.provider(), { kind: 'explain', selection: editor.document.getText(editor.selection) }, explanationSchema);
      this.pendingExplanation = result;
      await vscode.commands.executeCommand('awsystant.lesson.focus');
      if (this.view) {
        await this.send({ type: 'explanation', ...result });
        this.pendingExplanation = undefined;
      }
    } catch (error) {
      await vscode.window.showErrorMessage(error instanceof Error ? error.message : 'Could not explain selection.');
    }
  }
  async resetProgress() {
    const answer = await vscode.window.showWarningMessage('Reset all AWSystant progress?', { modal: true }, 'Reset');
    if (answer !== 'Reset') return;
    this.progress = {};
    await this.save();
  }
  private async exportProgress() {
    const uri = await vscode.window.showSaveDialog({ defaultUri: vscode.Uri.joinPath(this.context.globalStorageUri, 'awsystant-progress.json'), filters: { JSON: ['json'] } });
    if (uri) await vscode.workspace.fs.writeFile(uri, Buffer.from(JSON.stringify(progressSnapshot(this.lessons, this.progress), null, 2)));
  }
}
