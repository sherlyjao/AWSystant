import * as vscode from 'vscode';
import { basename, isAbsolute, join, resolve } from 'node:path';
import { access, unlink } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { loadTraineeLessons } from '../lessons/traineeLoader';
import { loadExercises } from '../lessons/exerciseLoader';
import type { TraineeLesson } from '../lessons/traineeTypes';
import { MockProvider, MockScenario } from '../ai/MockProvider';
import { completeJson } from '../ai/completeJson';
import { emptyProgress, progressSnapshot, recordActivityCheck, recordAnswer, stats, Progress } from '../state/progress';
import { activityAvailable, lessonRows, quizPassed } from '../state/workflow';
import { LocalFileSource, UrlSource, makeDraft, type MaterialSource } from '../trainer/materialSource';
import { readDrafts, saveDraft, publishDraft, readProgress, writeProgress, trainerRows, updateSchedule } from '../trainer/sharedFolder';
import { traineeLessonSchema } from '../lessons/traineeTypes';
import { documentationComment, evaluateActivity } from '../lessons/taskTools';
import { HostMessage, isPanelMessage } from './messages';

const summarySchema = z.object({ strengths: z.array(z.string()), review: z.array(z.string()), summary: z.string() });
const explanationSchema = z.object({ explanation: z.string(), mermaid: z.string().optional() });
const replySchema = z.object({ answer: z.string() });

export class AwsystantViewProvider implements vscode.WebviewViewProvider {
  private static webviews = new Set<vscode.Webview>();
  private view?: vscode.WebviewView | vscode.WebviewPanel;
  private lessons: TraineeLesson[] = [];
  private busy = false;
  private role: 'trainee' | 'trainer' = 'trainee';
  private sources: { label: string; source: MaterialSource }[] = [];
  private root() { return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? this.context.extensionUri.fsPath; }
  private setting(name: string, fallback: string) {
    return vscode.workspace.getConfiguration('awsystant').get<string>(name, fallback);
  }
  private folder(name: string, fallback: string) { return resolve(this.root(), this.setting(name, fallback)); }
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
    const folder = this.setting('progressFolder', '');
    if (folder && this.role === 'trainee') {
      await writeProgress(resolve(this.root(), folder), this.setting('traineeName', 'Trainee'), this.progress, this.lessons);
    }
    await this.sendState();
  }
  private async sendState() {
    const requirePrevious = vscode.workspace.getConfiguration('awsystant').get<boolean>('requirePreviousLesson', true);
    const state: HostMessage = { type: 'workflow', lessons: this.lessons, progress: this.progress,
      role: this.role, rows: lessonRows(this.lessons, this.progress, requirePrevious) };
    for (const target of AwsystantViewProvider.webviews) await target.postMessage(state);
  }
  private async sendTrainer() {
    const drafts = await readDrafts(this.folder('draftsPath', '.awsystant/drafts'));
    const progressFolder = this.setting('progressFolder', '');
    const records = progressFolder ? await readProgress(resolve(this.root(), progressFolder)) : [];
    await this.send({ type: 'trainer', drafts, sources: this.sources.map(s => s.label), rows: trainerRows(records, this.lessons) });
  }
  async refresh() {
    this.role = vscode.workspace.getConfiguration('awsystant').get<'trainee' | 'trainer'>('role', 'trainee');
    await this.load();
    if (this.role === 'trainer') await this.sendTrainer();
  }
  private async load() {
    const setting = vscode.workspace.getConfiguration('awsystant').get<string>('lessonsPath', 'samples/lessons');
    const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? this.context.extensionUri.fsPath;
    let directory = resolve(root, setting);
    let exercises = await loadExercises(join(directory, 'exercises'));
    let hasIndex = true;
    try { await access(join(directory, 'index.json')); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      hasIndex = false;
    }
    // The extension host is often launched with the practice folder as its workspace.
    // In that case, find the bundled demo lessons beside the extension instead.
    if (!hasIndex && setting === 'samples/lessons') {
      const bundled = resolve(this.context.extensionUri.fsPath, setting);
      try { await access(join(bundled, 'index.json')); directory = bundled; hasIndex = true; }
      catch { /* An empty state is shown if neither folder contains published lessons. */ }
      exercises = await loadExercises(join(directory, 'exercises'));
    }
    const lessons = hasIndex ? await loadTraineeLessons(directory) : [];
    this.lessons = [...lessons, ...exercises].filter(l => l.status === 'published');
    await this.sendState();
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
      <body><main id="app"></main><script nonce="${nonce}" src="${asset('deck.js')}"></script><script nonce="${nonce}" src="${asset('vendor/mermaid.min.js')}"></script><script nonce="${nonce}" src="${asset('components.js')}"></script><script nonce="${nonce}" src="${asset('trainer.js')}"></script><script nonce="${nonce}" src="${asset('main.js')}"></script></body></html>`;
    AwsystantViewProvider.webviews.add(webview);
    view.onDidDispose(() => AwsystantViewProvider.webviews.delete(webview));
    webview.onDidReceiveMessage(async (raw: unknown) => {
      const post = (message: HostMessage) => webview.postMessage(message);
      if (isPanelMessage(raw) && raw.type === 'position' && this.role === 'trainee') {
        if (!this.lessons.some(l => l.id === raw.lessonId)) return;
        this.progress[raw.lessonId] = { ...(this.progress[raw.lessonId] ?? emptyProgress()), position: raw.position,
          updatedAt: new Date().toISOString() };
        try { await this.save(); } catch { await post({ type: 'error', message: 'Progress could not be saved to the shared folder.' }); }
        return;
      }
      if (!isPanelMessage(raw) || this.busy) return;
      this.busy = true;
      await post({ type: 'busy', busy: true });
      try {
        if (raw.type === 'ready') {
          await this.refresh();
          if (this.pendingExplanation) {
            await post({ type: 'explanation', ...this.pendingExplanation });
            this.pendingExplanation = undefined;
          }
          return;
        }
        if (raw.type === 'refresh') { await this.refresh(); return; }
        if (raw.type === 'trainerSchedule') {
          if (this.role !== 'trainer') throw new Error('Switch to trainer mode first.');
          const lesson = this.lessons.find(l => l.id === raw.lessonId);
          if (!lesson) throw new Error('Lesson not found.');
          await updateSchedule(this.folder('lessonsPath', 'samples/lessons'), lesson, raw.dueDate, raw.scheduled);
          await this.load(); await this.sendTrainer(); return;
        }
        if (raw.type === 'trainerBrowse' || raw.type === 'trainerConvert' || raw.type === 'trainerSave' || raw.type === 'trainerPublish') {
          if (this.role !== 'trainer') throw new Error('Switch AWSystant role to trainer in VS Code settings.');
          const draftsPath = this.folder('draftsPath', '.awsystant/drafts');
          if (raw.type === 'trainerBrowse') {
            const files = await vscode.window.showOpenDialog({ canSelectMany: true, canSelectFolders: false,
              filters: { 'Training material': ['pdf', 'html', 'htm', 'txt', 'md'] } });
            if (files) this.sources = files.map(f => ({ label: f.path.split('/').pop() || f.fsPath,
              source: new LocalFileSource(f.fsPath, this.context.extensionUri.fsPath) }));
          } else if (raw.type === 'trainerConvert') {
            const sources = raw.url ? [new UrlSource(raw.url)] : this.sources.map(s => s.source);
            if (!sources.length) throw new Error('Upload files or enter a public link first.');
            const existing = await readDrafts(draftsPath);
            for (const source of sources) {
              const draft = await makeDraft(source, this.context.extensionUri.fsPath);
              const base = draft.id;
              let n = 2;
              while (existing.some(d => d.id === draft.id)) draft.id = base + '-' + n++;
              existing.push(await saveDraft(draftsPath, draft));
            }
          } else {
            const draft = traineeLessonSchema.parse(raw.lesson);
            if (raw.type === 'trainerSave') await saveDraft(draftsPath, draft);
            else {
              const saved = await saveDraft(draftsPath, draft);
              await publishDraft(this.folder('lessonsPath', 'samples/lessons'), saved);
              await unlink(join(draftsPath, saved.id + '.json')).catch(() => undefined);
              await this.load();
            }
          }
          await this.sendTrainer();
          return;
        }
        if (raw.type === 'export') { await this.exportProgress(); return; }
        if (raw.type === 'copy') { await vscode.env.clipboard.writeText(raw.text); return; }
        const lesson = this.lessons.find(l => l.id === raw.lessonId);
        if (!lesson) throw new Error('Lesson not found. Reload the panel.');
        const requirePrevious = vscode.workspace.getConfiguration('awsystant').get<boolean>('requirePreviousLesson', true);
        const entry = lessonRows(this.lessons, this.progress, requirePrevious).find(l => l.id === lesson.id);
        if (!entry || entry.status === 'locked') throw new Error('This lesson is not available yet.');
        const p = this.progress[lesson.id] ?? emptyProgress();
        const activity = 'activityId' in raw && raw.activityId
          ? lesson.sections.flatMap(s => s.activities).find(a => a.id === raw.activityId) : undefined;
        if ('activityId' in raw && raw.activityId && !activity) throw new Error('Task not found.');
        if (raw.type === 'check') {
          if (!activity) throw new Error('Activity not found.');
          if (!activityAvailable(lesson, p, activity.id) || !quizPassed(lesson, p)) throw new Error('Finish the quiz and previous activities first.');
          if (activity.verification.type === 'manual') return;
          if (!activity.codeCheck) throw new Error('This task needs trainer review.');
          let file = activity.codeCheck.file;
          const folder = vscode.workspace.workspaceFolders?.[0];
          if (!folder || isAbsolute(file) || file.split(/[\\/]/).includes('..') || /^[a-zA-Z]:/.test(file)) {
            throw new Error('Open the practice workspace and use a relative task file path.');
          }
          if (basename(folder.uri.fsPath) === 'trainee-workspace' && file.startsWith('samples/trainee-workspace/')) {
            file = file.slice('samples/trainee-workspace/'.length);
          }
          let document: vscode.TextDocument;
          try { document = await vscode.workspace.openTextDocument(vscode.Uri.joinPath(folder.uri, ...file.split(/[\\/]/))); }
          catch { throw new Error('Could not open the task file in the workspace.'); }
          const result = evaluateActivity(activity, document.getText());
          this.progress[lesson.id] = recordActivityCheck(p, activity, result.status === 'pass');
          await this.save();
          await post({ type: 'result', activityId: activity.id, result });
        } else if (raw.type === 'documentation') {
          if (!activity?.documentation) throw new Error('No documentation draft is available for this task.');
          await post({ type: 'documentation', comment: documentationComment(activity.documentation) });
        } else if (raw.type === 'help') {
          await post({ type: 'help', message: 'Trainer contact is not available here. Contact your trainer directly and share this request: I need help with ' + (activity?.title ?? lesson.title) + '.' });
        } else if (raw.type === 'answer') {
          const q = lesson.sections.flatMap(s => s.quickChecks).find(q => q.id === raw.questionId);
          if (!q || raw.index < 0 || raw.index >= q.options.length) throw new Error('Question not found.');
          this.progress[lesson.id] = recordAnswer(p, q.id, raw.index);
          await this.save();
          await post({ type: 'answer', questionId: q.id, correct: q.answerIndex === raw.index, explanation: q.explanation });
        } else if (raw.type === 'summary') {
          const summary = await completeJson(this.provider(), { kind: 'summary', ...stats(lesson, p) }, summarySchema);
          await post({ type: 'summary', lessonId: lesson.id, ...summary });
        } else if (raw.type === 'ask') {
          const section = lesson.sections.find(s => s.id === raw.sectionId);
          if (!section) throw new Error('Section not found.');
          const reply = await completeJson(this.provider(), { kind: 'ask', question: raw.question,
            task: activity ? { title: activity.title, instructions: activity.instructions, hint: activity.hint } : undefined,
            sectionTitle: section.title, commands: [...(section.commandExplainers ?? []),
              ...section.activities.flatMap(a => a.commandExplainers ?? [])] }, replySchema);
          await post({ type: 'reply', ...reply });
        }
      } catch (error) {
        await post({ type: 'error', message: error instanceof Error ? error.message : 'Something went wrong. Please try again.' });
      } finally {
        this.busy = false;
        await post({ type: 'busy', busy: false });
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
