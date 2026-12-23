/// <reference path="./webview.d.ts" />
// @ts-check
/** @typedef {import('../src/panel/messages').PanelMessage} PanelMessage */
/** @typedef {import('../src/panel/messages').HostMessage} HostMessage */
const vscode = acquireVsCodeApi();
const app = /** @type {HTMLElement} */ (document.getElementById('app'));
/** @type {import('../src/lessons/lessonTypes').Lesson | undefined} */
let lesson;
/** @type {Map<string, import('../src/ai/LLMProvider').CheckResult>} */
const results = new Map();
let busy = false;
let error = '';

/** @param {PanelMessage} message */
function send(message) {
  if (busy) return;
  busy = true;
  error = '';
  render();
  vscode.postMessage(message);
}

/**
 * @template {keyof HTMLElementTagNameMap} T
 * @param {T} tag
 * @param {string} [text]
 * @param {string} [className]
 * @returns {HTMLElementTagNameMap[T]}
 */
function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

/**
 * @param {string} label
 * @param {() => void} action
 */
function button(label, action) {
  const node = element('button', label);
  node.disabled = busy;
  node.addEventListener('click', action);
  return node;
}

function render() {
  app.replaceChildren();
  if (error) app.append(element('p', error, 'error'));
  if (!lesson) {
    app.append(element('h2', 'Welcome to AWSystant'),
      element('p', 'Practice a lesson one step at a time.'));
    for (const name of ['Spring', 'Hibernate', 'REST API', 'Docker']) {
      const item = button(name + ' · Coming soon', () => {});
      item.disabled = true;
      app.append(item);
    }
    app.append(button('Load sample lesson', () => send({ type: 'loadLesson' })));
    return;
  }
  app.append(element('h2', lesson.title), element('p', 'Open your Java file, then check a step.'));
  const list = element('ol');
  for (const step of lesson.steps) {
    const item = element('li');
    item.value = step.number;
    item.append(element('h3', step.title), element('p', step.instructions),
      button('Check this step', () => send({ type: 'checkStep', stepId: step.id })));
    const result = results.get(step.id);
    if (result) {
      const box = element('section', '', 'result');
      box.append(element('strong', result.status === 'pass' ? 'Pass' : 'Needs work', result.status));
      box.append(element('h4', 'What is correct'));
      for (const text of result.correct) box.append(element('p', text));
      box.append(element('h4', 'Issues'));
      if (!result.issues.length) box.append(element('p', 'None'));
      for (const text of result.issues) box.append(element('p', text));
      box.append(element('h4', 'Hint'), element('p', result.hint),
        element('h4', 'Next step'), element('p', result.next));
      item.append(box);
    }
    list.append(item);
  }
  app.append(list);
}

window.addEventListener('message', event => {
  /** @type {HostMessage} */
  const message = event.data;
  if (message.type === 'lesson') lesson = message.lesson;
  if (message.type === 'result') results.set(message.stepId, message.result);
  if (message.type === 'error') error = message.message;
  if (message.type === 'busy') busy = message.busy;
  render();
});
render();
