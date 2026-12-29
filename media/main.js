const api = acquireVsCodeApi();
const deck = AwsystantDeck;
const app = document.getElementById('app');
let saved = api.getState() || {};
let lessons = [], progress = {}, page = 'home', lessonId = '', sectionId = '', index = 0;
let busy = true, error = '', reply = '', summary, explanation, homeIndex = 0, mapOpen = false;
let enlarged = false, askDraft = '', focusHeading = false, restored = false;
let theme = 'vscode', copiedCommand = '', copyTimer, diagramId = 0, diagramQueue = Promise.resolve();
const results = new Map();
const icons = {
  next: 'M9 5l7 7-7 7', back: 'M15 5l-7 7 7 7',
  check: 'M5 12l4 4L19 6', alert: 'M12 3l10 18H2z M12 9v5 M12 17h.01',
  close: 'M6 6l12 12 M18 6L6 18', expand: 'M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5',
  appearance: 'M12 3v2 M12 19v2 M3 12h2 M19 12h2 M5.6 5.6l1.5 1.5 M16.9 16.9l1.5 1.5 M18.4 5.6l-1.5 1.5 M7.1 16.9l-1.5 1.5 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',
  book: 'M12 7c-2-2-5-3-9-2v13c4-1 7 0 9 2 2-2 5-3 9-2V5c-4-1-7 0-9 2z M12 7v13',
  terminal: 'M4 6l6 6-6 6 M12 18h8',
  visual: 'M4 5h6v5H4z M14 14h6v5h-6z M7 10v6h7',
  task: 'M9 4h6v3H9z M8 5H5v15h14V5h-3 M8 12l2 2 5-5 M8 17h7',
  chat: 'M4 5h16v12H9l-5 4z M8 9h8 M8 13h5',
  review: 'M4 19h16 M7 15v-4 M12 15V5 M17 15V8',
  map: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15',
  copy: 'M8 8h12v12H8z M16 8V4H4v12h4',
  home: 'M3 11l9-8 9 8 M6 10v10h12V10 M10 20v-6h4v6',
  export: 'M12 3v12 M7 10l5 5 5-5 M4 16v5h16v-5'
};
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'ui-icon');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', icons[name] || icons.check);
  svg.append(path); return svg;
}
function button(label, fn, cls = '', symbol) {
  const b = el('button', undefined, cls);
  b.type = 'button';
  const actionIcon = symbol || ({ Copy: 'copy', Copied: 'check', Map: 'map', Home: 'home',
    Ask: 'chat', 'Export progress': 'export', 'Check this step': 'check', 'Check this task': 'check' })[label];
  if (actionIcon) b.append(icon(actionIcon));
  b.append(el('span', label));
  b.disabled = busy;
  b.addEventListener('click', fn);
  return b;
}
function send(message) {
  if (busy) return;
  busy = true; error = ''; render(); api.postMessage(message);
}
function current() { return lessons.find(l => l.id === lessonId); }
function section() { return current()?.sections.find(s => s.id === sectionId); }
function cards() { const s = section(); return s ? deck.buildDeck(current(), s) : []; }
function lp(l) { return progress[l.id] || { activities: {}, answers: {} }; }
function stats(l, sections = l.sections) {
  const p = lp(l), a = sections.flatMap(s => s.activities), q = sections.flatMap(s => s.quickChecks);
  return { passed: a.filter(x => x.verification.type !== 'manual' && p.activities[x.id]?.status === 'pass').length,
    pending: a.filter(x => x.verification.type === 'manual'), total: a.length, correct: q.filter(x => p.answers[x.id] === x.answerIndex).length, quizTotal: q.length };
}
function savePosition() {
  saved = deck.remember(saved, lessonId, sectionId, index, cards().length);
  api.setState(saved);
}
function show(p) {
  page = p; error = ''; mapOpen = false; enlarged = false; focusHeading = true;
  if (p === 'home') { saved = { ...saved, route: null }; api.setState(saved); }
  render();
}
function openSection(s) {
  sectionId = s.id; index = deck.resume(saved, lessonId, sectionId, cards().length);
  reply = ''; askDraft = '';
  saved = { ...saved, route: { lessonId, sectionId }, sections: { ...(saved.sections || {}), [lessonId]: sectionId } };
  savePosition(); show('deck');
}
function openLesson(l) {
  lessonId = l.id;
  const last = saved.sections?.[l.id];
  const s = l.sections.find(x => x.id === last) || l.sections[0];
  if (s) openSection(s);
}
function goCard(i) {
  index = deck.clamp(i, cards().length);
  saved = { ...saved, sections: { ...(saved.sections || {}), [lessonId]: sectionId } };
  savePosition(); reply = ''; askDraft = ''; enlarged = false; mapOpen = false; focusHeading = true; render();
}
function heading(parent, title) {
  const h = rich('h1', title, 'card-title');
  h.tabIndex = -1; parent.append(h); return h;
}
function rich(tag, text, cls) {
  const n = el(tag, undefined, cls);
  for (const part of deck.inlineParts(String(text ?? ''))) {
    n.append(part.type === 'text' ? document.createTextNode(part.text) :
      el(part.type === 'code' ? 'code' : 'strong', part.text, part.type === 'code' ? 'inline-code' : ''));
  }
  return n;
}
function list(items) {
  const ul = el('ul', undefined, 'plain-list');
  for (const item of items) ul.append(rich('li', item));
  return ul;
}
function applyTheme(value) {
  theme = deck.themeName(value);
  document.documentElement.dataset.theme = theme;
}
function themePicker() {
  const wrap = el('div', undefined, 'theme-picker');
  let dismiss = () => {};
  const trigger = button('Theme', () => {
    const existing = wrap.querySelector('.theme-popover');
    if (existing) { dismiss(); return; }
    const pop = el('div', undefined, 'theme-popover');
    pop.setAttribute('role', 'radiogroup'); pop.setAttribute('aria-label', 'Color theme');
    const names = { vscode: 'Follow VS Code', royal: 'Royal Blue', forest: 'Forest', sunset: 'Sunset', violet: 'Violet', mono: 'Mono', aurora: 'Aurora', pulse: 'Pulse' };
    const options = [];
    const outside = e => {
      if (!wrap.isConnected) { document.removeEventListener('pointerdown', outside, true); return; }
      if (!wrap.contains(e.target)) { pop.remove(); trigger.setAttribute('aria-expanded', 'false');
        document.removeEventListener('pointerdown', outside, true); }
    };
    document.addEventListener('pointerdown', outside, true);
    const close = () => {
      document.removeEventListener('pointerdown', outside, true);
      pop.remove(); trigger.setAttribute('aria-expanded', 'false'); trigger.focus();
    };
    dismiss = close;
    for (const name of deck.themes) {
      const b = el('button', undefined, 'theme-option'); b.type = 'button'; b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(name === theme)); b.tabIndex = name === theme ? 0 : -1;
      const swatch = el('span', undefined, 'swatch'); swatch.dataset.swatch = name;
      if (name === theme) swatch.append(icon('check'));
      b.append(swatch, el('span', names[name]));
      b.addEventListener('click', () => {
        applyTheme(name); api.postMessage({ type: 'viewTheme', theme: name }); close();
        if (page === 'deck') { render(); app.querySelector('.theme-trigger')?.focus(); }
      });
      options.push(b); pop.append(b);
    }
    pop.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.stopPropagation(); close(); }
      if (['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'].includes(e.key)) {
        e.preventDefault(); e.stopPropagation();
        const i = options.indexOf(document.activeElement);
        const next = (i + (e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1) + options.length) % options.length;
        options.forEach((b, j) => { b.tabIndex = j === next ? 0 : -1; }); options[next].focus();
      }
    });
    pop.addEventListener('focusout', e => {
      if (e.relatedTarget && !wrap.contains(e.relatedTarget)) {
        document.removeEventListener('pointerdown', outside, true);
        pop.remove(); trigger.setAttribute('aria-expanded', 'false');
      }
    });
    wrap.append(pop); trigger.setAttribute('aria-expanded', 'true');
    options[deck.themes.indexOf(theme)].focus();
  }, 'icon-button theme-trigger', 'appearance');
  trigger.disabled = false; trigger.setAttribute('aria-label', 'Choose color theme');
  trigger.title = 'Choose color theme';
  trigger.setAttribute('aria-expanded', 'false'); trigger.setAttribute('aria-haspopup', 'true');
  wrap.append(trigger); return wrap;
}
function header() {
  const h = el('header', undefined, 'topbar');
  const brand = el('div', undefined, 'brand');
  const mark = el('span', undefined, 'brand-mark'); mark.append(icon('book'));
  brand.append(mark, el('strong', 'AWSystant'));
  const actions = el('div', undefined, 'header-actions');
  actions.append(el('span', 'Mock mode', 'pill'), themePicker());
  h.append(brand, actions); return h;
}
function hero(parent, kind, title, supporting, symbol) {
  const band = el('header', undefined, 'card-hero hero-' + kind.toLowerCase().replace(/\s+/g, '-'));
  const tag = el('span', undefined, 'identity-tag');
  tag.append(icon(({ Concept: 'book', Visual: 'visual', 'Do it': 'task', Check: 'check', Ask: 'chat', Review: 'review' })[kind] || symbol || 'book'), el('span', kind));
  band.append(tag); heading(band, title);
  if (supporting) band.append(rich('p', supporting, 'hero-support'));
  parent.append(band); return band;
}
function commandTeaching(explainer, compact = false) {
  const wrap = el('section', undefined, 'command-teaching' + (compact ? ' compact' : ''));
  const cmd = explainer.command;
  const block = el('div', undefined, 'terminal-block');
  const top = el('div', undefined, 'terminal-head');
    const copy = button(copiedCommand === cmd ? 'Copied' : 'Copy', () => {
    copiedCommand = cmd; clearTimeout(copyTimer);
    send({ type: 'copy', text: cmd });
    copyTimer = setTimeout(() => { copiedCommand = ''; if (!busy) render(); }, 1600);
  }, 'copy-button');
  const location = el('span', undefined, 'terminal-label');
  location.append(icon('terminal'), el('span', explainer.whereToRun || 'Command'));
  top.append(location, copy);
  const pre = el('pre', undefined, 'terminal-code');
  const code = el('code');
  if (/^git\b|^npm\b|^node\b/.test(cmd) || explainer.whereToRun === 'Terminal') pre.append(el('span', '$ ', 'prompt-mark'));
  const parts = explainer.parts || [];
  for (const segment of deck.commandSegments(cmd, parts)) {
    const span = el('span', undefined, 'command-part');
    span.dataset.part = String(segment.part);
    for (const token of segment.text.match(/"[^"]*"|'[^']*'|\S+|\s+/g) || []) {
      const cls = /^\s+$/.test(token) ? '' : token.startsWith('-') ? 'cmd-flag' :
        cmd.indexOf(token) === 0 ? 'cmd-name' : 'cmd-arg';
      span.append(el('span', token, cls));
    }
    code.append(span);
  }
  pre.append(code); block.append(top, pre); wrap.append(block);
  const detail = el('div', undefined, 'command-details');
  detail.append(el('h2', 'What it does'), rich('p', explainer.whatItDoes || 'Ask your trainer to explain this command.'));
  if (parts.length) {
    detail.append(el('h2', 'Breaking it down'));
    const chips = el('div', undefined, 'command-chips');
    const meaning = el('p', 'Select a part to see its meaning.', 'part-meaning muted');
    meaning.setAttribute('role', 'status');
    parts.forEach((part, i) => {
      const chip = button(part.part, () => {
        for (const n of code.querySelectorAll('.command-part')) n.classList.toggle('part-selected', n.dataset.part === String(i));
        for (const n of chips.querySelectorAll('button')) n.setAttribute('aria-pressed', String(n === chip));
        meaning.textContent = part.meaning ?? 'This part needs trainer review.';
      }, 'part-chip');
      chip.disabled = false; chip.setAttribute('aria-pressed', 'false'); chips.append(chip);
    });
    detail.append(chips, meaning);
  }
  if (explainer.expectedOutput) detail.append(outputBlock(explainer.expectedOutput));
  if (explainer.watchOut) detail.append(el('h2', 'Watch out'), rich('p', explainer.watchOut));
  if (explainer.needsTrainerReview) detail.append(el('p', 'Some details need trainer review.', 'muted'));
  if (compact) {
    const reveal = el('details', undefined, 'hint command-reveal');
    reveal.append(el('summary', 'Explain this command'), detail); wrap.append(reveal);
  } else wrap.append(detail);
  return wrap;
}
function basicExplainer(command, sourceRef) {
  return { command, whatItDoes: 'Ask your trainer to explain this command.', parts: [], sourceRef, needsTrainerReview: true };
}
function outputBlock(text) {
  const block = el('div', undefined, 'output-block');
  block.append(el('span', 'You should see', 'block-label'), el('pre', text, 'code-block')); return block;
}
function home() {
  const area = el('section', undefined, 'home');
  area.append(el('span', 'TRAINING SPACE', 'eyebrow'));
  heading(area, 'Welcome');
  area.append(el('p', 'Pick up your next lesson or practice exercise.', 'muted'));
  if (!lessons.length) {
    area.append(el('p', 'No lessons found. Check your lesson folder.', 'muted'));
  } else {
    homeIndex = deck.clamp(homeIndex, lessons.length);
    const l = lessons[homeIndex], st = stats(l);
    const done = st.total ? Math.round(st.passed / st.total * 100) : 0;
    const card = el('article', undefined, 'home-card surface');
    const track = el('div', undefined, 'progress-track');
    const fill = el('div', undefined, 'progress-fill'); fill.style.width = done + '%'; track.append(fill);
    const badge = el('span', undefined, 'pill home-badge');
    badge.append(icon(l.kind === 'exercise' ? 'task' : 'book'), el('span', l.kind === 'exercise' ? 'Exercise' : 'Lesson'));
    card.append(badge,
      el('h2', l.title), el('p', st.passed + ' of ' + st.total + ' tasks passed', 'muted'), track,
      button('Continue', () => openLesson(l), 'primary', 'next'));
    area.append(card);
    const nav = el('div', undefined, 'home-nav');
    nav.append(button('Previous', () => { homeIndex--; render(); }, 'secondary', 'back'),
      el('span', (homeIndex + 1) + ' / ' + lessons.length, 'muted'),
      button('Next', () => { homeIndex++; render(); }, 'secondary', 'next'));
    nav.firstChild.disabled = busy || homeIndex === 0;
    nav.lastChild.disabled = busy || homeIndex === lessons.length - 1;
    area.append(nav);
  }
  return area;
}
function mermaidDiagram(source) {
  const holder = el('div', undefined, 'mermaid-diagram');
  const fallback = el('pre', source, 'code-block'); holder.append(fallback);
  if (!globalThis.mermaid) return holder;
  const id = 'awsystant-diagram-' + (++diagramId);
  diagramQueue = diagramQueue.then(async () => {
    if (!holder.isConnected) return;
    const style = getComputedStyle(document.body);
    const accent = style.getPropertyValue('--accent').trim() || '#315bd6';
    globalThis.mermaid.initialize({
      startOnLoad: false, theme: 'base', htmlLabels: false,
      fontFamily: style.fontFamily,
      themeVariables: {
        primaryColor: accent, primaryTextColor: style.getPropertyValue('--accent-text').trim() || '#fff',
        primaryBorderColor: accent, lineColor: accent, background: style.backgroundColor,
        secondaryColor: style.backgroundColor, tertiaryColor: style.backgroundColor
      },
      flowchart: { htmlLabels: false, curve: 'basis', padding: 12 },
      themeCSS: '.node rect { rx: 10px; ry: 10px; }'
    });
    const diagramSource = window.innerWidth < 430
      ? source.replace(/^(\s*(?:flowchart|graph)\s+)(LR|RL)\b/i,
        (_, prefix, direction) => prefix + (direction.toUpperCase() === 'RL' ? 'BT' : 'TD'))
      : source;
    const result = await globalThis.mermaid.render(id, diagramSource);
    const parsed = new DOMParser().parseFromString(result.svg, 'image/svg+xml');
    if (parsed.documentElement.localName !== 'svg') return;
    holder.replaceChildren(document.importNode(parsed.documentElement, true));
  }).catch(() => { /* Keep the source visible if the diagram cannot be rendered. */ });
  return holder;
}
function visualContent(v) {
  const body = el('div', undefined, 'visual-body');
  if (v.type === 'steps') {
    const ol = el('ol', undefined, 'visual-steps');
    for (const s of v.steps || []) {
      const item = el('li'); item.append(el('strong', s.label), rich('p', s.detail)); ol.append(item);
    }
    body.append(ol);
  } else if (v.type === 'table' && v.table) {
    const table = el('table'), head = el('tr');
    for (const h of v.table.headers) head.append(el('th', h));
    table.append(head);
    for (const row of v.table.rows) {
      const tr = el('tr'); for (const cell of row) tr.append(rich('td', cell)); table.append(tr);
    }
    body.append(table);
  } else if (v.mermaid) {
    body.append(mermaidDiagram(v.mermaid));
  }
  return body;
}
function openLightbox(v, opener) {
  enlarged = true;
  let state = deck.lightboxState(true), points = new Map(), distance = 0;
  const dialog = el('dialog', undefined, 'lightbox');
  dialog.setAttribute('aria-label', v.title + ' enlarged');
  const top = el('div', undefined, 'lightbox-header');
  const close = button('Close', () => dialog.close(), 'icon-button', 'close');
  close.setAttribute('aria-label', 'Close enlarged view');
  top.append(el('h2', v.title), close);
  const viewport = el('div', undefined, 'zoom-viewport');
  const content = visualContent(v); viewport.append(content);
  const zoomable = v.type === 'mermaid';
  if (zoomable) {
    viewport.classList.add('zoomable');
    const paint = () => { content.style.transform = 'translate(' + state.x + 'px,' + state.y + 'px) scale(' + state.scale + ')'; };
    viewport.addEventListener('wheel', e => {
      e.preventDefault(); state = deck.lightboxState(true, state.scale * (e.deltaY < 0 ? 1.12 : 1 / 1.12), state.x, state.y); paint();
    }, { passive: false });
    const span = () => {
      const a = [...points.values()]; return a.length < 2 ? 0 : Math.hypot(a[0].x-a[1].x, a[0].y-a[1].y);
    };
    viewport.addEventListener('pointerdown', e => {
      points.set(e.pointerId, { x: e.clientX, y: e.clientY }); distance = span(); viewport.setPointerCapture(e.pointerId);
    });
    viewport.addEventListener('pointermove', e => {
      const previous = points.get(e.pointerId); if (!previous) return;
      points.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const nextDistance = span();
      state = points.size > 1 && distance ? deck.lightboxState(true, state.scale * nextDistance / distance, state.x, state.y) :
        deck.lightboxState(true, state.scale, state.x + e.clientX - previous.x, state.y + e.clientY - previous.y);
      distance = nextDistance; paint();
    });
    const release = e => { points.delete(e.pointerId); distance = span(); };
    viewport.addEventListener('pointerup', release); viewport.addEventListener('pointercancel', release);
  }
  dialog.append(top, viewport, rich('p', v.caption, 'lightbox-caption'));
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => {
    enlarged = false; dialog.remove(); (opener.isConnected ? opener : app.querySelector('.expand-visual'))?.focus();
  }, { once: true });
  document.body.append(dialog); dialog.showModal(); close.focus();
}
function resultPanel(r) {
  const pass = r.status === 'pass';
  const panel = el('div', undefined, 'result ' + (pass ? 'pass' : 'needs'));
  panel.setAttribute('role', 'status'); panel.setAttribute('aria-live', 'polite');
  const title = el('strong'); title.append(icon(pass ? 'check' : 'alert'), el('span', pass ? 'Nice work!' : 'Almost there'));
  panel.append(title, list(r.correct.length ? r.correct : r.issues), rich('p', r.hint), rich('p', r.next));
  return panel;
}
function renderCard(parent, c) {
  const l = current(), s = section();
  if (c.type === 'intro') {
    hero(parent, 'Concept', c.title, 'Start this section', 'concept');
    parent.append(el('p', 'Estimated time · ' + Math.max(2, Math.ceil(cards().length * 0.75)) + ' min', 'pill'));
    if (c.objectives.length) parent.append(el('h2', 'Objectives'), list(c.objectives));
    const context = deck.sectionContext(l, s);
    if (context.length) {
      const background = el('details', undefined, 'hint');
      background.append(el('summary', 'Background'), list(context)); parent.append(background);
    }
    if (l.kind === 'exercise') {
      if (l.prerequisites?.length) parent.append(el('h2', 'Prerequisites'), list(l.prerequisites));
      if (l.setup?.length) parent.append(el('h2', 'Setup'), list(l.setup));
    }
  } else if (c.type === 'command') {
    heading(parent, 'Command guide');
    parent.append(commandTeaching(c.command));
  } else if (c.type === 'terms') {
    hero(parent, 'Concept', 'Key terms', 'Select a term to see its meaning.', 'concept');
    const chips = el('div', undefined, 'chips');
    for (const t of c.terms) {
      const detail = el('details', undefined, 'term');
      detail.append(el('summary', t.term), rich('p', t.meaning)); chips.append(detail);
    }
    parent.append(chips);
  } else if (c.type === 'visual') {
    hero(parent, 'Visual', c.visual.title, 'Review the structure or workflow', 'visual');
    const frame = el('div', undefined, 'visual-frame');
    const bar = el('div', undefined, 'visual-header');
    bar.append(el('span', 'Diagram', 'block-label'));
    const expand = button('Enlarge', () => openLightbox(c.visual, expand), 'icon-button expand-visual', 'expand');
    expand.setAttribute('aria-label', 'Enlarge'); expand.title = 'Enlarge';
    bar.append(expand);
    const content = visualContent(c.visual); content.classList.add('click-visual');
    content.addEventListener('click', () => openLightbox(c.visual, expand));
    frame.append(bar, content, rich('p', c.visual.caption, 'visual-caption')); parent.append(frame);
  } else if (c.type === 'activity') {
    const a = c.activity, result = results.get(a.id);
    if (result) parent.append(resultPanel(result));
    hero(parent, 'Do it', a.title, (l.kind === 'exercise' ? 'Task ' : 'Activity ') + a.number, 'task');
    const checklist = el('ol', undefined, 'activity-track');
    const at = s.activities.findIndex(x => x.id === a.id);
    for (const x of s.activities.slice(Math.max(0, at - 1), Math.min(s.activities.length, at + 2))) {
      const row = el('li', undefined, x.id === a.id ? 'current-step' : 'other-step');
      row.value = x.number; row.title = x.title; row.setAttribute('aria-label', x.number + '. ' + x.title);
      row.append(el('span', String(x.number), 'step-number'), el('span', x.title, 'step-name'));
      if (x.id === a.id) row.setAttribute('aria-current', 'step'); checklist.append(row);
    }
    parent.append(checklist);
    if (a.verification.type === 'manual') {
      const pending = el('p', 'Waiting for trainer review', 'pending-review');
      pending.setAttribute('role', 'status'); parent.append(pending);
    }
    const explainers = a.commandExplainers || [];
    const commands = [...new Set([...a.commands, ...explainers.map(e => e.command)])];
    for (const cmd of commands) parent.append(commandTeaching(
      explainers.find(e => e.command === cmd) || basicExplainer(cmd, a.sourceRef), true));
    if (a.expectedOutput && !explainers.some(e => e.expectedOutput === a.expectedOutput)) parent.append(outputBlock(a.expectedOutput));
    parent.append(el('h2', 'Do this'), list(a.instructions.split(/\n+/).filter(Boolean)));
    if (l.criteria?.[a.id]?.length) parent.append(el('h2', 'Acceptance criteria'), list(l.criteria[a.id]));
    const hint = el('details', undefined, 'hint'); hint.append(el('summary', 'Show hint'), rich('p', a.hint || 'Review the instructions with your trainer.'));
    parent.append(hint);
    if (a.verification.type !== 'manual') {
      parent.append(button(l.kind === 'exercise' ? 'Check this task' : 'Check this step',
        () => send({ type: 'check', lessonId, activityId: a.id }), 'primary', 'check'));
    }
    if (a.verification.type !== 'manual' && !result && lp(l).activities[a.id]) parent.append(el('p', 'Saved · ' + lp(l).activities[a.id].status, 'muted'));
  } else if (c.type === 'quiz') {
    const q = c.question;
    hero(parent, 'Check', q.question, 'Choose one answer', 'check');
    const answer = lp(l).answers[q.id];
    q.options.forEach((o, i) => parent.append(button(o, () => send({ type: 'answer', lessonId, questionId: q.id, index: i }),
      'option' + (answer === i ? ' selected' : ''))));
    if (answer !== undefined) {
      const r = el('div', undefined, 'result ' + (answer === q.answerIndex ? 'pass' : 'needs'));
      r.setAttribute('role', 'status'); r.setAttribute('aria-live', 'polite');
      const status = el('strong');
      status.append(icon(answer === q.answerIndex ? 'check' : 'alert'), el('span', answer === q.answerIndex ? 'Correct' : 'Try again'));
      r.append(status);
      if (answer !== q.answerIndex) r.append(el('p', 'Choose another answer.'));
      parent.append(r);
    }
  } else if (c.type === 'ask') {
    hero(parent, 'Ask', 'Ask about this section', 'Get a mock tutor response', 'chat');
    const input = el('textarea'); input.value = askDraft; input.placeholder = 'Type your question';
    input.setAttribute('aria-label', 'Your question'); input.addEventListener('input', () => { askDraft = input.value; });
    parent.append(input, button('Ask', () => { if (askDraft.trim()) send({ type: 'ask', lessonId, sectionId, question: askDraft.trim() }); }, 'primary'));
    if (reply) { const r = rich('p', reply, 'result pass'); r.setAttribute('role', 'status'); parent.append(r); }
  } else if (c.type === 'complete') {
    hero(parent, 'Review', 'Section summary', 'Review your progress');
    const st = stats(l, [s]);
    parent.append(el('p', st.passed + ' of ' + st.total + ' steps passed', 'reading'),
      el('p', 'Quiz score · ' + st.correct + ' / ' + st.quizTotal, 'muted'));
    if (st.pending.length) parent.append(el('h2', 'Pending trainer review'), list(st.pending.map(a => a.title)));
    const i = l.sections.findIndex(x => x.id === s.id);
    parent.append(button(i + 1 < l.sections.length ? 'Next section' : 'View summary', () => {
      if (i + 1 < l.sections.length) openSection(l.sections[i + 1]);
      else { show('summary'); send({ type: 'summary', lessonId }); }
    }, 'primary', 'next'));
  }
}
function mapView() {
  const panel = el('aside', undefined, 'map-panel');
  panel.append(el('h2', 'Section map'));
  const l = current(), s = section();
  if (!s) return panel;
  const labels = { intro: 'Introduction', command: 'Command guide', terms: 'Key terms', visual: 'Visual', activity: 'Activity',
    quiz: 'Quick check', ask: 'Ask tutor', complete: 'Completion' };
  cards().forEach((c, i) => {
    const symbol = ({ intro: 'book', command: 'terminal', terms: 'book', visual: 'visual',
      activity: 'task', quiz: 'check', ask: 'chat', complete: 'review' })[c.type];
    const b = button((i + 1) + '. ' + (c.title || c.command?.command || c.activity?.title || c.visual?.title || c.question?.question || labels[c.type]),
      () => { show('deck'); goCard(i); }, 'map-item' + (i === index ? ' selected' : ''), symbol);
    panel.append(b);
  });
  if (l.sections.length > 1) {
    panel.append(el('h2', 'Sections'));
    for (const sec of l.sections) panel.append(button(sec.title, () => openSection(sec), 'map-item', 'book'));
  }
  return panel;
}
function render() {
  app.replaceChildren(); app.append(header());
  if (error) { const e = el('p', error, 'error'); e.setAttribute('role', 'alert'); app.append(e); }
  if (page === 'home') app.append(home());
  else if (page === 'explanation' && explanation) {
    const card = el('section', undefined, 'surface content-card');
    heading(card, 'Selection explanation'); card.append(rich('p', explanation.explanation));
    card.append(button('Home', () => show('home'), 'secondary')); app.append(card);
  } else if (page === 'summary' && current()) {
    const st = stats(current()), card = el('section', undefined, 'surface content-card');
    heading(card, 'Lesson summary'); card.append(el('p', st.passed + ' steps passed · ' + st.correct + '/' + st.quizTotal + ' quiz score'));
    if (st.pending.length) card.append(el('h2', 'Pending trainer review'), list(st.pending.map(a => a.title)));
    if (summary) card.append(rich('p', summary.summary), el('h2', 'Strengths'), list(summary.strengths), el('h2', 'Review'), list(summary.review));
    card.append(button('Export progress', () => send({ type: 'export' }), 'primary'),
      button('Home', () => show('home'), 'secondary')); app.append(card);
  } else if (page === 'deck' && section()) {
    const all = cards(), c = all[index];
    const toolbar = el('div', undefined, 'deck-toolbar');
    toolbar.append(button('Home', () => show('home'), 'text-button', 'back'),
      el('span', (index + 1) + ' of ' + all.length, 'counter'),
      button('Map', () => { mapOpen = !mapOpen; render(); }, 'text-button'));
    app.append(toolbar);
    const bar = el('div', undefined, 'progress-track');
    const fill = el('div', undefined, 'progress-fill'); fill.style.width = ((index + 1) / all.length * 100) + '%';
    bar.append(fill); app.append(bar);
    const layout = el('div', undefined, 'deck-layout');
    if (mapOpen || window.innerWidth >= 900) layout.append(mapView());
    const card = el('article', undefined, 'surface content-card');
    renderCard(card, c); layout.append(card); app.append(layout);
    const updateFade = () => {
      card.classList.toggle('has-overflow', card.scrollHeight > card.clientHeight + 1);
      card.classList.toggle('at-bottom', card.scrollTop + card.clientHeight >= card.scrollHeight - 2);
    };
    card.addEventListener('scroll', updateFade); requestAnimationFrame(updateFade);
    const nav = el('footer', undefined, 'deck-nav');
    const back = button('Back', () => goCard(index - 1), 'secondary', 'back');
    const next = button('Next', () => goCard(index + 1), c.type === 'activity' ? 'secondary' : 'primary', 'next');
    back.disabled = busy || index === 0; next.disabled = busy || index === all.length - 1;
    nav.append(back, next); app.append(nav);
  }
  if (busy) {
    const loading = el('div', 'Loading…', 'loading'); loading.setAttribute('role', 'status'); app.append(loading);
  }
  if (focusHeading) { app.querySelector('h1')?.focus({ preventScroll: true }); focusHeading = false; }
}
window.addEventListener('keydown', event => {
  if (page !== 'deck' || busy || mapOpen || enlarged || /INPUT|TEXTAREA|BUTTON|SUMMARY/.test(event.target.tagName) && event.target.tagName !== 'BUTTON') return;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault(); goCard(deck.move(index, event.key === 'ArrowLeft' ? -1 : 1, cards().length));
  }
});
window.addEventListener('message', event => {
  const m = event.data;
  if (m.type === 'viewTheme') {
    const changed = theme !== deck.themeName(m.theme); applyTheme(m.theme);
    if (changed && page === 'deck') render();
    return;
  }
  if (m.type === 'state') {
    lessons = m.lessons; progress = m.progress;
    if (!restored) {
      restored = true;
      const l = lessons.find(x => x.id === saved.route?.lessonId);
      const s = l?.sections.find(x => x.id === saved.route?.sectionId);
      if (s) { lessonId = l.id; openSection(s); }
    }
  }
  if (m.type === 'busy') busy = m.busy;
  if (m.type === 'error') error = m.message;
  if (m.type === 'result') results.set(m.activityId, m.result);
  if (m.type === 'reply') reply = m.answer;
  if (m.type === 'summary') summary = m;
  if (m.type === 'explanation') { explanation = m; page = 'explanation'; focusHeading = true; }
  render();
});
window.addEventListener('resize', render);
applyTheme('vscode'); render(); api.postMessage({ type: 'ready' });
