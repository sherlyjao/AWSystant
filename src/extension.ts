import * as vscode from 'vscode';
import { AwsystantViewProvider } from './panel/AwsystantViewProvider';

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(vscode.window.registerWebviewViewProvider(
    'awsystant.lesson', new AwsystantViewProvider(context.extensionUri)
  ));
}
