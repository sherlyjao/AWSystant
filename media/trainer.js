let trainerTab = 'source', trainerDraft = null, trainerUrl = '', trainerSavePending = false;
function updateTrainer(data) {
  if (trainerSavePending) {
    const fresh = data.drafts.find(d => d.id === trainerDraft?.id);
    trainerDraft = fresh ? JSON.parse(JSON.stringify(fresh)) : null;
    if (!fresh) trainerTab = 'drafts';
    trainerSavePending = false;
  }
}
function field(parent, label, value, change, kind = 'text') {
  const wrap = el('label', undefined, 'field'); wrap.append(el('span', label));
  const input = el(kind === 'area' || kind === 'json' ? 'textarea' : 'input');
  if (input.tagName === 'INPUT') input.type = kind;
  input.value = kind === 'json' ? JSON.stringify(value ?? null, null, 2) : value ?? '';
  input.addEventListener('input', () => {
    if (kind === 'json') {
      try { change(JSON.parse(input.value)); input.setCustomValidity(''); }
      catch { input.setCustomValidity('Enter valid JSON.'); }
    } else change(input.value);
  });
  wrap.append(input); parent.append(wrap); return input;
}
function moveItem(items, at, delta) {
  const to = at + delta;
  if (to < 0 || to >= items.length) return;
  [items[at], items[to]] = [items[to], items[at]]; render();
}
function editControls(parent, items, at) {
  const controls = el('div', undefined, 'edit-controls');
  const up = button('Up', () => moveItem(items, at, -1), 'secondary');
  const down = button('Down', () => moveItem(items, at, 1), 'secondary');
  up.disabled = busy || at === 0; down.disabled = busy || at === items.length - 1;
  controls.append(up, down, button('Delete', () => { items.splice(at, 1); render(); }, 'secondary'));
  parent.append(controls);
}
function trainerSource(area) {
  title(area, 'Import material');
  area.append(el('p', 'Choose saved training files or enter a public page link.'));
  area.append(button('Upload files', () => send({ type: 'trainerBrowse' }), 'secondary'));
  if (trainerData.sources.length) area.append(list(trainerData.sources));
  field(area, 'Public page link', trainerUrl, v => { trainerUrl = v; }, 'url');
  area.append(button('Convert to cards', () => send({ type: 'trainerConvert',
    ...(trainerUrl.trim() ? { url: trainerUrl.trim() } : {}) }), 'primary', 'next'));
}
function trainerDrafts(area) {
  title(area, 'Drafts');
  if (!trainerData.drafts.length) area.append(el('p', 'No drafts yet. Import material to create one.', 'muted'));
  for (const draft of trainerData.drafts) area.append(button(draft.title, () => {
    trainerDraft = JSON.parse(JSON.stringify(draft)); trainerTab = 'edit'; render();
  }, 'lesson-row'));
}
function trainerEditor(area) {
  const d = trainerDraft;
  if (!d) { trainerTab = 'drafts'; trainerDrafts(area); return; }
  title(area, 'Review draft');
  const editor = el('div', undefined, 'editor-fields');
  field(editor, 'Title', d.title, v => { d.title = v; });
  field(editor, 'Description', d.description, v => { d.description = v; }, 'area');
  field(editor, 'Due date', d.dueDate, v => { d.dueDate = v || undefined; }, 'date');
  field(editor, 'Objectives, one per line', d.objectives.join('\n'), v => { d.objectives = v.split('\n').filter(Boolean); }, 'area');
  d.sections.forEach((s, si) => {
    const group = el('details', undefined, 'edit-group'); group.open = si === 0;
    group.append(el('summary', 'Section ' + (si + 1) + ' · ' + s.title));
    editControls(group, d.sections, si);
    field(group, 'Section title', s.title, v => { s.title = v; });
    for (const [i, note] of s.notes.entries()) {
      const item = el('div', undefined, 'edit-item'); field(item, 'Note card', note, v => { s.notes[i] = v; }, 'area');
      editControls(item, s.notes, i); group.append(item);
    }
    group.append(button('Add note card', () => { s.notes.push('New note'); render(); }, 'secondary'));
    for (const key of ['commandExplainers', 'keyTerms', 'visuals']) {
      const items = s[key] || [];
      items.forEach((item, i) => {
        const block = el('details', undefined, 'edit-item'); block.append(el('summary', key + ' ' + (i + 1)));
        field(block, 'Card fields (JSON)', item, v => { items[i] = v; }, 'json');
        editControls(block, items, i); group.append(block);
      });
    }
    s.quickChecks.forEach((q, i) => {
      const block = el('details', undefined, 'edit-item'); block.append(el('summary', 'Quiz question ' + (i + 1)));
      field(block, 'Question', q.question, v => { q.question = v; });
      field(block, 'Options, one per line', q.options.join('\n'), v => { q.options = v.split('\n'); }, 'area');
      field(block, 'Correct option number', String(q.answerIndex + 1), v => { q.answerIndex = Number(v) - 1; }, 'number');
      field(block, 'Correct explanation', q.explanation, v => { q.explanation = v; }, 'area');
      field(block, 'Option explanations, one per line', (q.optionExplanations || q.optionFeedback || []).join('\n'),
        v => { q.optionExplanations = v.split('\n'); delete q.optionFeedback; }, 'area');
      editControls(block, s.quickChecks, i); group.append(block);
    });
    s.activities.forEach((a, i) => {
      const block = el('details', undefined, 'edit-item'); block.append(el('summary', 'Activity ' + (i + 1) + ' · ' + a.title));
      if (a.needsTrainerReview || a.verification.type === 'manual') block.append(el('p', 'Needs trainer review', 'warning'));
      field(block, 'Title', a.title, v => { a.title = v; });
      field(block, 'Instructions', a.instructions, v => { a.instructions = v; }, 'area');
      field(block, 'Commands, one per line', a.commands.join('\n'), v => { a.commands = v.split('\n').filter(Boolean); }, 'area');
      field(block, 'Expected output', a.expectedOutput, v => { a.expectedOutput = v || null; }, 'area');
      field(block, 'Reference answer', a.referenceAnswer, v => { a.referenceAnswer = v; }, 'area');
      field(block, 'Hint', a.hint, v => { a.hint = v; }, 'area');
      field(block, 'Source reference', a.sourceRef, v => { a.sourceRef = v; });
      const review = el('label', undefined, 'field'), flag = el('input');
      flag.type = 'checkbox'; flag.checked = a.needsTrainerReview;
      flag.addEventListener('change', () => { a.needsTrainerReview = flag.checked; });
      review.append(flag, el('span', 'Needs trainer review')); block.append(review);
      field(block, 'Verification fields', a.verification, v => { a.verification = v; }, 'json');
      field(block, 'Code check fields', a.codeCheck || null, v => { a.codeCheck = v || undefined; }, 'json');
      field(block, 'Command explanations', a.commandExplainers || [], v => { a.commandExplainers = v; }, 'json');
      editControls(block, s.activities, i); group.append(block);
    });
    editor.append(group);
  });
  const submit = type => {
    for (const input of editor.querySelectorAll('input, textarea')) if (!input.reportValidity()) return;
    trainerSavePending = true; send({ type, lesson: d });
  };
  area.append(editor, button('Save draft', () => submit('trainerSave'), 'secondary'),
    button('Approve and publish', () => submit('trainerPublish'), 'primary', 'check'));
}
function trainerProgress(area) {
  title(area, 'Trainee progress');
  area.append(button('Refresh progress', () => send({ type: 'refresh' }), 'secondary'));
  if (!trainerData.rows.length) { area.append(el('p', 'Set a shared progress folder in AWSystant settings.', 'muted')); return; }
  const wrap = el('div', undefined, 'table-wrap'); wrap.tabIndex = 0; wrap.setAttribute('aria-label', 'Trainee progress table');
  const table = el('table'), head = el('tr');
  for (const label of ['Trainee', 'Lesson', 'Activity', 'Status', 'Current step', 'Quiz attempts', 'Activity attempts']) head.append(el('th', label));
  table.append(head);
  for (const r of trainerData.rows) {
    for (const a of r.activities.length ? r.activities : [{ title: '—', status: r.status, attempts: 0 }]) {
      const row = el('tr');
      for (const value of [r.traineeName, r.lessonTitle, a.title, a.status, r.currentStep, r.quizAttempts, a.attempts]) row.append(el('td', String(value)));
      table.append(row);
    }
  }
  wrap.append(table); area.append(wrap);
}
function trainerSchedule(area) {
  title(area, 'Lesson schedule');
  for (const l of lessons) {
    const row = el('div', undefined, 'edit-item'); row.append(el('strong', l.title));
    let date = l.dueDate || '', scheduled = l.scheduled !== false;
    const label = el('label', undefined, 'field'), check = el('input');
    check.type = 'checkbox'; check.checked = scheduled;
    check.addEventListener('change', () => { scheduled = check.checked; });
    label.append(check, el('span', 'Available on trainee schedule')); row.append(label);
    field(row, 'Due date', date, v => { date = v; }, 'date');
    row.append(button('Save schedule', () => send({ type: 'trainerSchedule', lessonId: l.id, dueDate: date, scheduled }), 'secondary'));
    area.append(row);
  }
}
function renderTrainer() {
  const area = el('section', undefined, 'screen trainer');
  const nav = el('nav', undefined, 'trainer-nav');
  for (const [id, label] of [['source', 'Source'], ['drafts', 'Drafts'], ['schedule', 'Schedule'], ['progress', 'Progress']]) {
    nav.append(button(label, () => { trainerTab = id; render(); }, trainerTab === id ? 'primary' : 'secondary'));
  }
  area.append(nav);
  if (trainerTab === 'source') trainerSource(area);
  else if (trainerTab === 'drafts') trainerDrafts(area);
  else if (trainerTab === 'edit') trainerEditor(area);
  else if (trainerTab === 'schedule') trainerSchedule(area);
  else trainerProgress(area);
  return area;
}
