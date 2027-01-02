// Shared, text-only building blocks for the trainee and trainer panels.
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
function mermaidDiagram(source) {
  const holder = el('div', undefined, 'mermaid-diagram');
  const fallback = el('pre', source, 'code-block'); holder.append(fallback);
  if (!globalThis.mermaid) return holder;
  const id = 'awsystant-diagram-' + (++diagramId);
  diagramQueue = diagramQueue.then(async () => {
    if (!holder.isConnected) return;
    const style = getComputedStyle(document.body);
    const accent = style.getPropertyValue('--vscode-charts-blue').trim() || style.color;
    globalThis.mermaid.initialize({
      startOnLoad: false, theme: 'base', htmlLabels: false,
      fontFamily: style.fontFamily,
      themeVariables: {
        primaryColor: accent, primaryTextColor: style.getPropertyValue('--vscode-editor-background').trim() || style.backgroundColor,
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
  const title = el('strong'); title.append(icon(pass ? 'check' : 'alert'), el('span', pass ? 'Pass' : 'Needs work'));
  panel.append(title);
  if (r.correct.length) panel.append(el('strong', 'Found'), list(r.correct));
  if (r.issues.length) panel.append(el('strong', 'Still needed'), list(r.issues));
  panel.append(rich('p', r.hint), rich('p', r.next));
  return panel;
}
