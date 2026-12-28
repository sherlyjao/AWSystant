const vscode = acquireVsCodeApi();
const app = document.getElementById('app');
let lessons = [], progress = {}, page = 'home', lessonId = '', sectionId = '';
let busy = true, error = '', reply = '', summary, explanation;
const results = new Map();
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function btn(text, fn) {
  const b = el('button', text);
  b.disabled = busy;
  b.addEventListener('click', fn);
  return b;
}
function send(message) {
  if (busy) return;
  busy = true; error = ''; render(); vscode.postMessage(message);
}
function go(p) { page = p; error = ''; reply = ''; render(); }
function list(items) {
  const ul = el('ul');
  for (const item of items) ul.append(el('li', item));
  return ul;
}
function current() { return lessons.find(l => l.id === lessonId); }
function lp(l) { return progress[l.id] || { activities: {}, answers: {} }; }
function status(s, p) {
  if (s.activities.length && s.activities.every(a => p.activities[a.id]?.status === 'pass')) return 'done';
  if (s.activities.some(a => p.activities[a.id]) || s.quickChecks.some(q => q.id in p.answers)) return 'in progress';
  return 'not started';
}
function stats(l) {
  const p = lp(l), a = l.sections.flatMap(s => s.activities), q = l.sections.flatMap(s => s.quickChecks);
  return { passed: a.filter(x => p.activities[x.id]?.status === 'pass').length,
    attempts: a.reduce((n, x) => n + (p.activities[x.id]?.attempts || 0), 0),
    correct: q.filter(x => p.answers[x.id] === x.answerIndex).length, total: q.length };
}
function visual(v) {
  const box = el('section', undefined, 'card');
  box.append(el('h4', v.title), el('p', v.caption));
  if (v.type === 'steps') {
    const ol = el('ol');
    for (const s of v.steps || []) ol.append(el('li', s.label + ' — ' + s.detail));
    box.append(ol);
  } else if (v.type === 'table' && v.table) {
    const table = el('table'), head = el('tr');
    for (const h of v.table.headers) head.append(el('th', h));
    table.append(head);
    for (const row of v.table.rows) {
      const tr = el('tr'); for (const cell of row) tr.append(el('td', cell)); table.append(tr);
    }
    box.append(table);
  } else if (v.mermaid) box.append(el('pre', v.mermaid));
  return box;
}
function render() {
  app.replaceChildren();
  const header = el('header');
  header.append(el('strong', 'AWSystant'), el('span', 'Mock mode', 'badge'));
  app.append(header);
  if (error) { const e = el('p', error, 'error'); e.setAttribute('role', 'alert'); app.append(e); }
  if (busy) { const p = el('p', 'Loading…'); p.setAttribute('role', 'status'); app.append(p); }
  if (page === 'explanation' && explanation) {
    app.append(el('h2', 'Selection explanation'), el('p', explanation.explanation));
    if (explanation.mermaid) app.append(el('pre', explanation.mermaid));
    app.append(btn('Home', () => go('home'))); return;
  }
  if (page === 'home') {
    app.append(el('h2', 'Welcome'), el('p', 'Choose a lesson to practice.'));
    if (!lessons.length && !busy && !error) app.append(el('p', 'No lessons found. Run the lesson generator or check the lessons path.'));
    if (error) app.append(btn('Reload lessons', () => send({ type: 'ready' })));
    for (const l of lessons) {
      const card = el('section', undefined, 'card');
      const done = l.sections.filter(s => status(s, lp(l)) === 'done').length;
      const bar = el('progress'); bar.max = l.sections.length; bar.value = done;
      card.append(el('h3', l.title), bar, el('p', done + ' of ' + l.sections.length + ' sections done'),
        btn('Open lesson', () => { lessonId = l.id; go('overview'); }));
      app.append(card);
    }
    return;
  }
  const l = current();
  if (!l) { go('home'); return; }
  if (page === 'overview') {
    app.append(btn('Home', () => go('home')), el('h2', l.title), el('h3', 'Objectives'), list(l.objectives));
    for (const s of l.sections) app.append(btn(s.number + '. ' + s.title + ' · ' + status(s, lp(l)), () => {
      sectionId = s.id; go('section');
    }));
    app.append(btn('Continue', () => {
      sectionId = (l.sections.find(s => status(s, lp(l)) !== 'done') || l.sections[0]).id; go('section');
    }), btn('Lesson summary', () => { summary = undefined; go('summary'); send({ type: 'summary', lessonId }); }));
    return;
  }
  if (page === 'summary') {
    const st = stats(l);
    app.append(btn('Overview', () => go('overview')), el('h2', 'Lesson summary'),
      el('p', 'Steps passed: ' + st.passed), el('p', 'Attempts: ' + st.attempts),
      el('p', 'Quiz score: ' + st.correct + '/' + st.total));
    if (summary) app.append(el('p', summary.summary), el('h3', 'Strengths'), list(summary.strengths),
      el('h3', 'Review'), list(summary.review));
    app.append(btn('Export progress', () => send({ type: 'export' }))); return;
  }
  const s = l.sections.find(x => x.id === sectionId);
  if (!s) { go('overview'); return; }
  app.append(btn('Overview', () => go('overview')), el('h2', s.number + '. ' + s.title), list(s.notes));
  const terms = el('details'); terms.append(el('summary', 'Key terms'),
    list(s.keyTerms.map(t => t.term + ' — ' + t.meaning))); app.append(terms);
  for (const v of s.visuals) app.append(visual(v));
  for (const a of s.activities) {
    const card = el('section', undefined, 'card');
    card.append(el('h3', a.number + '. ' + a.title), el('p', a.instructions));
    for (const cmd of a.commands) card.append(el('pre', cmd), btn('Copy command', () => send({ type: 'copy', text: cmd })));
    if (a.expectedOutput) card.append(el('p', 'Expected: ' + a.expectedOutput));
    const hint = el('details'); hint.append(el('summary', 'Show hint'), el('p', a.hint)); card.append(hint);
    card.append(btn('Check this step', () => send({ type: 'check', lessonId, activityId: a.id })));
    card.append(btn('Mark reviewed with trainer', () => send({ type: 'manual', lessonId, activityId: a.id })));
    const r = results.get(a.id);
    if (r) card.append(el('strong', r.status === 'pass' ? 'Pass' : 'Needs work'),
      el('p', 'What is correct'), list(r.correct), el('p', 'Issues'), list(r.issues),
      el('p', 'Hint: ' + r.hint), el('p', 'Next: ' + r.next));
    else if (lp(l).activities[a.id]) card.append(el('p', 'Status: ' + lp(l).activities[a.id].status));
    app.append(card);
  }
  app.append(el('h3', 'Quick knowledge check'));
  for (const q of s.quickChecks) {
    const card = el('section', undefined, 'card'); card.append(el('p', q.question));
    q.options.forEach((o, index) => card.append(btn(o, () => send({ type: 'answer', lessonId, questionId: q.id, index }))));
    const answer = lp(l).answers[q.id];
    if (answer !== undefined) card.append(el('p', (answer === q.answerIndex ? 'Correct. ' : 'Try again. ') + q.explanation));
    app.append(card);
  }
  const input = el('textarea'); input.placeholder = 'Ask about this section'; input.setAttribute('aria-label', 'Ask about this section');
  app.append(input, btn('Ask', () => { const question = input.value.trim(); if (question) send({ type: 'ask', lessonId, sectionId, question }); }));
  if (reply) app.append(el('p', reply));
  const i = l.sections.indexOf(s);
  if (i > 0) app.append(btn('Previous', () => { sectionId = l.sections[i - 1].id; go('section'); }));
  app.append(btn('Next', () => {
    if (i + 1 < l.sections.length) { sectionId = l.sections[i + 1].id; go('section'); }
    else { summary = undefined; go('summary'); send({ type: 'summary', lessonId }); }
  }));
}
window.addEventListener('message', event => {
  const m = event.data;
  if (m.type === 'state') { lessons = m.lessons; progress = m.progress; }
  if (m.type === 'busy') busy = m.busy;
  if (m.type === 'error') error = m.message;
  if (m.type === 'result') results.set(m.activityId, m.result);
  if (m.type === 'reply') reply = m.answer;
  if (m.type === 'summary') summary = m;
  if (m.type === 'explanation') { explanation = m; page = 'explanation'; }
  render();
});
render();
vscode.postMessage({ type: 'ready' });
