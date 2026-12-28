import * as vscode from 'vscode';
import { AwsystantViewProvider } from './panel/AwsystantViewProvider';

export function activate(context: vscode.ExtensionContext): void {
  const panel = new AwsystantViewProvider(context);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('awsystant.lesson', panel),
    vscode.commands.registerCommand('awsystant.explainSelection', () => panel.explainSelection()),
    vscode.commands.registerCommand('awsystant.resetProgress', () => panel.resetProgress())
  );
}
