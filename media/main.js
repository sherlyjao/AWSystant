const api = acquireVsCodeApi();
const deck = AwsystantDeck;
const app = document.getElementById('app');
let saved = api.getState() || {}, lessons = [], rows = [], progress = {}, role = 'trainee';
let page = 'home', lessonId = '', index = 0, activityId = '', busy = true, error = '';
let feedback = null, chatDraft = '', pendingQuestion = '', trainerData = { drafts: [], sources: [], rows: [] };
let copiedCommand = '', copyTimer, diagramId = 0, diagramQueue = Promise.resolve(), enlarged = false;
let focusHeading = false, restored = false;
const results = new Map();
const previewDrafts = {};

function current() { return lessons.find(l => l.id === lessonId); }
function lp(l = current()) { return progress[l?.id] || { activities: {}, answers: {} }; }
function activities(l = current()) { return l?.sections.flatMap(s => s.activities) || []; }
function questions(l = current()) { return l?.kind === 'exercise' ? [] : l?.sections.flatMap(s => s.quickChecks) || []; }
function notes(l = current()) { return l ? deck.buildNotesDeck(l) : []; }
function section() {
  if (page === 'activity') return current()?.sections.find(s => s.activities.some(a => a.id === activityId)) || current()?.sections[0];
  const l = current(), card = notes()[Math.min(index, notes().length - 1)];
  return l?.sections.find(s => s.id === card?.sectionId) || l?.sections[0];
}
function passedQuiz() { return questions().every(q => lp().answers[q.id] === q.answerIndex); }
function taskAvailable(id) {
  const all = activities(), at = all.findIndex(a => a.id === id);
  return at >= 0 && all.slice(0, at).every(a => a.verification.type === 'manual' || lp().activities[a.id]?.status === 'pass');
}
function send(message) { if (busy) return; busy = true; error = ''; render(); api.postMessage(message); }
function position() {
  if (!current() || role !== 'trainee') return;
  const stage = page === 'notes' ? 'notes' : page === 'quiz' ? 'quiz' :
    page === 'activity' ? 'activity' : page === 'activities' || page === 'complete' ? 'activities' : null;
  if (!stage) return;
  const pos = { stage, index, ...(stage === 'activity' ? { activityId } : {}) };
  progress[lessonId] = { ...lp(), position: pos };
  api.postMessage({ type: 'position', lessonId, position: pos });
}
function go(next, at = 0, id = '') {
  page = next; index = at; activityId = id; feedback = null; error = ''; chatDraft = ''; focusHeading = true;
  if (next === 'quiz') {
    const q = questions()[index];
    if (q && Object.prototype.hasOwnProperty.call(lp().answers, q.id)) feedback = lp().answers[q.id];
  }
  position(); render();
}
function openLesson(id, resume = true) {
  if (rows.find(r => r.id === id)?.status === 'locked') return;
  const l = lessons.find(x => x.id === id); if (!l) return;
  lessonId = id; results.clear();
  const p = resume ? lp(l).position : undefined;
  if (l.kind === 'exercise') {
    if (p?.stage === 'activity' && p.activityId && taskAvailable(p.activityId)) go('activity', p.index, p.activityId);
    else go('activities');
    return;
  }
  if (p?.stage === 'activity' && p.activityId && taskAvailable(p.activityId) && passedQuiz()) {
    go('activity', p.index, p.activityId); return;
  }
  if (p?.stage === 'activities' && passedQuiz()) { go('activities'); return; }
  if (p?.stage === 'quiz') { go('quiz', Math.min(p.index, questions().length)); return; }
  go('notes', Math.min(p?.stage === 'notes' ? p.index : 0, Math.max(0, notes().length - 1)));
}
function header() {
  const bar = el('header', undefined, 'topbar');
  bar.append(el('strong', 'AWSystant', 'wordmark'));
  const right = el('div', undefined, 'header-actions');
  if (page !== 'home' && role === 'trainee' && current()?.dueDate) right.append(el('span', 'Due ' + current().dueDate, 'due'));
  right.append(el('span', 'Mock mode', 'pill')); bar.append(right); return bar;
}
function title(parent, text) { const h = el('h1', text); h.tabIndex = -1; parent.append(h); return h; }
function backBar(parent, text, fn, label = 'Back') {
  const bar = el('div', undefined, 'screen-bar');
  bar.append(button(label, fn, 'text-button', 'back'), el('strong', text, 'screen-name')); parent.append(bar);
}
function home() {
  const area = el('section', undefined, 'screen home');
  title(area, 'Lessons');
  const available = rows.find(r => r.status === 'in progress') || rows.find(r => r.status === 'available');
  if (available) area.append(button('Continue', () => openLesson(available.id), 'primary', 'next'));
  const list = el('div', undefined, 'lesson-list');
  for (const row of rows) {
    const b = button('', () => openLesson(row.id), 'lesson-row ' + row.status.replace(' ', '-'));
    b.replaceChildren();
    const mark = el('span', row.status === 'complete' ? '✓' : '', 'status-circle');
    mark.setAttribute('aria-hidden', 'true');
    const text = el('span', undefined, 'row-text');
    text.append(el('strong', (row.kind === 'exercise' ? 'Exercise ' : 'Lesson ') + row.number + ' - ' + row.title), el('span', row.description, 'muted'),
      el('small', row.status === 'locked' ? 'Finish Lesson ' + (row.number - 1) + ' first' : row.status));
    if (row.dueDate) text.append(el('small', 'Due ' + row.dueDate, 'muted'));
    b.append(mark, text); b.disabled = busy || row.status === 'locked'; list.append(b);
  }
  if (!rows.length) list.append(el('p', 'No published lessons yet.', 'muted'));
  area.append(list); return area;
}
function noteCard(card) {
  const area = el('article', undefined, 'card note-card');
  if (!card) { area.append(el('p', 'No notes are available.')); return area; }
  if (card.type === 'intro') {
    title(area, card.title);
    if (current().objectives.length) area.append(el('h2', 'Objectives'), list(current().objectives));
  } else if (card.type === 'note') {
    title(area, 'Note'); area.append(rich('p', card.text, 'reading'));
  } else if (card.type === 'command') {
    title(area, 'Command guide'); area.append(commandTeaching(card.command));
  } else if (card.type === 'terms') {
    title(area, 'Key terms');
    for (const t of card.terms) {
      const d = el('details', undefined, 'hint'); d.append(el('summary', t.term), rich('p', t.meaning)); area.append(d);
    }
  } else if (card.type === 'visual') {
    const v = card.visual; title(area, v.title);
    const frame = el('div', undefined, 'visual-frame'), bar = el('div', undefined, 'visual-header');
    const expand = button('Enlarge', () => openLightbox(v, expand), 'icon-button expand-visual', 'expand');
    expand.setAttribute('aria-label', 'Enlarge'); expand.title = 'Enlarge';
    bar.append(el('span', 'Diagram'), expand);
    const content = visualContent(v); content.classList.add('click-visual');
    content.addEventListener('click', () => openLightbox(v, expand));
    frame.append(bar, content, rich('p', v.caption, 'muted')); area.append(frame);
  }
  return area;
}
function chatDock() {
  const dock = el('section', undefined, 'chat-dock'), history = saved.chats?.[lessonId] || [];
  if (history.length) {
    const details = el('details', undefined, 'chat-history'); details.append(el('summary', 'Recent questions'));
    for (const item of history) details.append(rich('p', 'You: ' + item.question), rich('p', 'Tutor: ' + item.answer));
    dock.append(details);
  }
  const form = el('div', undefined, 'chat-input'), input = el('input');
  input.type = 'text'; input.placeholder = 'Ask a question'; input.setAttribute('aria-label', 'Ask a question');
  input.value = chatDraft; input.addEventListener('input', () => { chatDraft = input.value; });
  const submit = () => {
    if (!chatDraft.trim()) return;
    pendingQuestion = chatDraft.trim(); chatDraft = '';
    send({ type: 'ask', lessonId, sectionId: section()?.id || current().sections[0].id, question: pendingQuestion });
  };
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
  form.append(input, button('Send', submit, 'primary')); dock.append(form); return dock;
}
function notesPage() {
  const area = el('section', undefined, 'screen notes');
  backBar(area, current().title, () => go('home'));
  const all = notes(); area.append(noteCard(all[index]));
  const nav = el('footer', undefined, 'deck-nav');
  const back = button('Back', () => go('notes', index - 1), 'secondary', 'back'); back.disabled = busy || index === 0;
  nav.append(back, el('span', (index + 1) + ' / ' + all.length, 'muted'),
    button(index + 1 < all.length ? 'Next' : questions().length ? 'Take the Mini Quiz' : 'Proceed to Activity', () => {
      if (index + 1 < all.length) go('notes', index + 1);
      else if (questions().length) go('quiz', 0);
      else go('activities');
    }, 'primary', 'next'));
  if (index + 1 === all.length) area.append(el('p', 'Lesson completed. ' + (questions().length ? 'Take the Mini Quiz.' : 'Continue to the activities.'), 'muted'));
  area.append(nav, chatDock()); return area;
}
function quizPage() {
  const area = el('section', undefined, 'screen quiz'), all = questions(), q = all[index];
  backBar(area, current().title, () => go('notes', Math.max(0, notes().length - 1)));
  const card = el('article', undefined, 'card');
  if (!q) {
    title(card, 'You have finished the Mini Quiz');
    card.append(button('Proceed to Activity', () => go('activities'), 'primary', 'next')); area.append(card); return area;
  }
  card.append(el('p', 'Question ' + (index + 1) + ' of ' + all.length, 'muted')); title(card, q.question);
  if (feedback === null) {
    for (const [i, option] of q.options.entries()) card.append(button(option, () => {
      feedback = i; send({ type: 'answer', lessonId, questionId: q.id, index: i });
    }, 'option'));
  } else {
    const choice = deck.quizFeedback(q, feedback), correct = choice.correct;
    const box = el('div', undefined, 'result ' + (correct ? 'pass' : 'needs')); box.setAttribute('role', 'status');
    box.setAttribute('aria-live', 'polite'); box.append(el('strong', correct ? 'Correct' : 'Incorrect'));
    box.append(rich('p', choice.explanation));
    if (!correct) box.append(rich('p', 'Correct answer: ' + choice.answer));
    card.append(box, button(correct ? 'Continue' : 'Retry', () => {
      if (correct) go('quiz', index + 1); else { feedback = null; render(); }
    }, 'primary', correct ? 'next' : undefined));
  }
  area.append(card); return area;
}
function activityList() {
  const area = el('section', undefined, 'screen activities');
  backBar(area, current().title, () => go('home'));
  title(area, 'Activities');
  for (const [i, a] of activities().entries()) {
    const done = lp().activities[a.id]?.status === 'pass' && a.verification.type !== 'manual';
    const d = el('details', undefined, 'activity-row');
    d.append(el('summary', (done ? '✓ ' : '○ ') + (i + 1) + '. ' + a.title));
    d.append(list(a.instructions.split(/\n+/).filter(Boolean)));
    const open = button('Open activity', () => go('activity', i, a.id), 'secondary', 'next');
    open.disabled = busy || !taskAvailable(a.id) || !passedQuiz(); d.append(open);
    if (!taskAvailable(a.id)) d.append(el('p', 'Finish the previous activity first.', 'muted'));
    if (a.verification.type === 'manual') d.append(el('p', 'Waiting for trainer review', 'muted'));
    area.append(d);
  }
  if (passedQuiz() && activities().length && activities().every(a => a.verification.type !== 'manual' && lp().activities[a.id]?.status === 'pass')) {
    area.append(el('p', 'Lesson complete', 'result pass'), button('Return to Home', () => go('home'), 'primary', 'home'));
  }
  return area;
}
function activityPage() {
  const a = activities().find(x => x.id === activityId), area = el('section', undefined, 'screen activity');
  backBar(area, current().title, () => go('activities'));
  if (!a) return area;
  const card = el('article', undefined, 'card'); title(card, a.title);
  card.append(el('h2', 'Instructions'));
  const steps = el('ol'); for (const line of a.instructions.split(/\n+/).filter(Boolean)) steps.append(rich('li', line)); card.append(steps);
  if (a.expectedOutput) card.append(outputBlock(a.expectedOutput));
  const commands = [...new Set([...(a.commands || []), ...(a.commandExplainers || []).map(c => c.command)])];
  if (commands.length) card.append(el('h2', 'Code reference'));
  for (const cmd of commands) card.append(commandTeaching((a.commandExplainers || []).find(c => c.command === cmd) ||
    { command: cmd, whatItDoes: 'Review the command with your trainer.', parts: [] }, true));
  if (a.codeCheck && document.body.classList.contains('preview')) {
    const file = a.codeCheck.file, input = el('textarea', undefined, 'code-input');
    input.value = previewDrafts[file] || ''; input.setAttribute('aria-label', 'Preview code for ' + file);
    input.addEventListener('input', () => { previewDrafts[file] = input.value; });
    card.append(el('p', file, 'inline-code'), input);
  }
  if (a.verification.type === 'manual' || !a.codeCheck) card.append(el('p', 'Waiting for trainer review', 'muted'));
  else card.append(button('Check progress', () => send({ type: 'check', lessonId, activityId: a.id }), 'primary', 'check'));
  if (results.has(a.id)) card.append(resultPanel(results.get(a.id)));
  else if (lp().activities[a.id]?.status === 'pass') card.append(el('p', 'Pass · Activity complete', 'result pass'));
  if (lp().activities[a.id]?.status === 'pass') {
    const all = activities(), next = all[index + 1];
    if (next && taskAvailable(next.id)) card.append(button('Next activity', () => go('activity', index + 1, next.id), 'secondary', 'next'));
    else if (all.every(x => x.verification.type !== 'manual' && lp().activities[x.id]?.status === 'pass')) {
      card.append(el('p', 'Lesson complete', 'result pass'), button('Return to Home', () => go('home'), 'primary', 'home'));
    } else card.append(button('Activity list', () => go('activities'), 'secondary'));
  } else if (a.verification.type === 'manual' && activities()[index + 1]) {
    card.append(button('Next activity', () => go('activity', index + 1, activities()[index + 1].id), 'primary', 'next'));
  }
  area.append(card, chatDock()); return area;
}
function render() {
  app.replaceChildren(header());
  if (error) { const e = el('p', error, 'error'); e.setAttribute('role', 'alert'); app.append(e); }
  if (role === 'trainer') app.append(renderTrainer());
  else if (page === 'home' || !current()) app.append(home());
  else if (page === 'notes') app.append(notesPage());
  else if (page === 'quiz') app.append(quizPage());
  else if (page === 'activities') app.append(activityList());
  else if (page === 'activity') app.append(activityPage());
  else if (page === 'explanation' && saved.explanation) {
    const card = el('section', undefined, 'screen'); title(card, 'Selection explanation');
    card.append(rich('p', saved.explanation), button('Home', () => go('home'), 'secondary')); app.append(card);
  }
  if (busy) { const b = el('p', 'Loading…', 'loading'); b.setAttribute('role', 'status'); app.append(b); }
  if (focusHeading) { app.querySelector('h1')?.focus({ preventScroll: true }); focusHeading = false; }
}
window.addEventListener('keydown', e => {
  if (page !== 'notes' || busy || enlarged || ['INPUT', 'TEXTAREA', 'BUTTON', 'SUMMARY'].includes(e.target.tagName)) return;
  if (e.key === 'ArrowLeft' && index > 0) { e.preventDefault(); go('notes', index - 1); }
  if (e.key === 'ArrowRight' && index + 1 < notes().length) { e.preventDefault(); go('notes', index + 1); }
});
window.addEventListener('message', e => {
  const m = e.data;
  if (m.type === 'workflow') {
    lessons = m.lessons; rows = m.rows; progress = m.progress; role = m.role;
    if (!restored) restored = true;
  }
  if (m.type === 'trainer') { trainerData = m; updateTrainer(m); }
  if (m.type === 'busy') busy = m.busy;
  if (m.type === 'error') { error = m.message; trainerSavePending = false; }
  if (m.type === 'result') results.set(m.activityId, m.result);
  if (m.type === 'reply' && pendingQuestion) {
    const chats = { ...(saved.chats || {}) };
    chats[lessonId] = [...(chats[lessonId] || []), { question: pendingQuestion, answer: m.answer }].slice(-5);
    saved = { ...saved, chats }; api.setState(saved); pendingQuestion = '';
  }
  if (m.type === 'explanation') { saved.explanation = m.explanation; page = 'explanation'; focusHeading = true; }
  render();
});
render(); api.postMessage({ type: 'ready' });
