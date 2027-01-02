import * as vscode from 'vscode';
import { AwsystantViewProvider } from './panel/AwsystantViewProvider';

export function activate(context: vscode.ExtensionContext): void {
  const panel = new AwsystantViewProvider(context);
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration(event => {
      if (event.affectsConfiguration('awsystant')) void panel.refresh().catch(error =>
        vscode.window.showErrorMessage(String(error)));
    }),
    vscode.window.registerWebviewViewProvider('awsystant.lesson', panel),
    vscode.commands.registerCommand('awsystant.explainSelection', () => panel.explainSelection()),
    vscode.commands.registerCommand('awsystant.resetProgress', () => panel.resetProgress()),
    vscode.commands.registerCommand('awsystant.openFullView', () => {
      const full = vscode.window.createWebviewPanel('awsystant.full', 'AWSystant', vscode.ViewColumn.One, {
        enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'media')]
      });
      new AwsystantViewProvider(context).resolveWebviewView(full);
    })
  );
}
