import * as vscode from 'vscode';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { loadLesson } from '../lessons/lessonLoader';
import { Lesson } from '../lessons/lessonTypes';
import { MockProvider } from '../ai/MockProvider';
import { checkStep } from '../ai/checkStep';
import { HostMessage, isPanelMessage } from './messages';

export class AwsystantViewProvider implements vscode.WebviewViewProvider {
  private lesson?: Lesson;
  private provider = new MockProvider();
  private busy = false;

  constructor(private readonly root: vscode.Uri) {}

  resolveWebviewView(view: vscode.WebviewView): void {
    const webview = view.webview;
    webview.options = { enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(this.root, 'media')] };
    const asset = (name: string) => webview.asWebviewUri(vscode.Uri.joinPath(this.root, 'media', name));
    const nonce = randomBytes(16).toString('hex');
    webview.html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource}; script-src 'nonce-${nonce}';">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <link rel="stylesheet" href="${asset('main.css')}"></head>
      <body><main id="app"></main><script nonce="${nonce}" src="${asset('main.js')}"></script></body></html>`;
    const send = (message: HostMessage) => webview.postMessage(message);
    webview.onDidReceiveMessage(async (raw: unknown) => {
      if (!isPanelMessage(raw) || this.busy) return;
      this.busy = true;
      await send({ type: 'busy', busy: true });
      try {
        if (raw.type === 'loadLesson') {
          this.lesson = await loadLesson(join(this.root.fsPath, 'samples', 'sample-lesson.json'));
          await send({ type: 'lesson', lesson: this.lesson });
        } else {
          const step = this.lesson?.steps.find(s => s.id === raw.stepId);
          if (!step) throw new Error('Load the sample lesson first.');
          const editor = vscode.window.activeTextEditor;
          if (!editor) throw new Error('Open a code file in the editor first.');
          const code = editor.document.getText(editor.selection.isEmpty ? undefined : editor.selection);
          const provider = vscode.workspace.getConfiguration('awsystant').get<string>('provider', 'mock');
          if (provider !== 'mock') throw new Error('Please select the mock provider in settings.');
          const system = await readFile(join(this.root.fsPath, 'src', 'ai', 'prompts', 'check.md'), 'utf8');
          const result = await checkStep(this.provider, system, step, code);
          await send({ type: 'result', stepId: step.id, result });
        }
      } catch (error) {
        await send({ type: 'error', message: error instanceof Error ? error.message : 'Something went wrong. Please try again.' });
      } finally {
        this.busy = false;
        await send({ type: 'busy', busy: false });
      }
    });
  }
}
