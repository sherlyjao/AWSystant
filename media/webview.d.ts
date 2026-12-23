// VS Code supplies this function inside the webview.
declare function acquireVsCodeApi(): {
  postMessage(message: import('../src/panel/messages').PanelMessage): void;
};
