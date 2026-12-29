(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AwsystantDeck = factory();
})(globalThis, function () {
  // Keep extra context available on the intro without repeating the commands or tasks.
  function sectionContext(lesson, section) {
    const normalize = text => String(text || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    const existing = [section.title, ...(lesson.objectives || []),
      ...(section.commandExplainers || []).map(c => c.whatItDoes),
      ...(section.activities || []).flatMap(a => [a.title, a.instructions]), ...(section.keyTerms || []).map(t => t.meaning)]
      .map(normalize).filter(Boolean);
    return (section.notes || []).filter(note => {
      const text = normalize(note);
      const words = new Set(text.split(' ').filter(w => w.length > 3));
      if (!text || existing.some(e => {
        if (e.includes(text) || (e.length >= 12 && text.includes(e))) return true;
        const other = new Set(e.split(' '));
        return words.size >= 4 && [...words].filter(w => other.has(w)).length / words.size >= 0.75;
      })) return false;
      existing.push(text); return true;
    });
  }
  function buildDeck(lesson, section) {
    const cards = [{ type: 'intro', title: section.title, objectives: lesson.objectives || [] }];
    for (const command of section.commandExplainers || []) cards.push({ type: 'command', command });
    if (section.keyTerms?.length) cards.push({ type: 'terms', terms: section.keyTerms });
    for (const visual of section.visuals || []) {
      if (['mermaid', 'steps', 'table'].includes(visual.type)) cards.push({ type: 'visual', visual });
    }
    for (const activity of section.activities || []) cards.push({ type: 'activity', activity });
    for (const question of section.quickChecks || []) cards.push({ type: 'quiz', question });
    cards.push({ type: 'ask' }, { type: 'complete' });
    return cards;
  }
  // Locate each supplied part in order, keeping the original command unchanged.
  function commandSegments(command, parts) {
    const segments = []; let cursor = 0;
    parts.forEach((part, index) => {
      const at = command.indexOf(part.part, cursor);
      if (at < 0 || !part.part) return;
      if (at > cursor) segments.push({ text: command.slice(cursor, at), part: -1 });
      segments.push({ text: part.part, part: index }); cursor = at + part.part.length;
    });
    if (cursor < command.length) segments.push({ text: command.slice(cursor), part: -1 });
    return segments;
  }
  function clamp(index, length) {
    return Math.max(0, Math.min(Number.isInteger(index) ? index : 0, Math.max(0, length - 1)));
  }
  function move(index, delta, length) { return clamp(index + delta, length); }
  function remember(state, lessonId, sectionId, index, length) {
    return { ...state, positions: { ...(state.positions || {}), [JSON.stringify([lessonId, sectionId])]: clamp(index, length) } };
  }
  function resume(state, lessonId, sectionId, length) {
    return clamp(state.positions?.[JSON.stringify([lessonId, sectionId])], length);
  }
  const themes = ['vscode', 'royal', 'forest', 'sunset', 'violet', 'mono', 'aurora', 'pulse'];
  function themeName(value) { return themes.includes(value) ? value : 'vscode'; }
  function readTheme(storage) {
    try { return themeName(storage.getItem('awsystant-preview-theme')); } catch { return 'vscode'; }
  }
  function writeTheme(storage, value) {
    try { storage.setItem('awsystant-preview-theme', themeName(value)); } catch { /* Storage may be unavailable. */ }
  }
  function lightboxState(open = false, scale = 1, x = 0, y = 0) {
    return { open: !!open, scale: Math.max(1, Math.min(4, scale)), x, y };
  }
  function inlineParts(text) {
    const parts = [], pattern = /`([^`]+)`|\*\*([^*]+)\*\*|\b[\w-]+\.(?:js|ts|json|md|txt|html|pdf|java|css)\b|\bgit (?:commit|config|checkout|branch|remote|status|init|log|add|push|pull|clone|merge|diff|rev-parse)(?:[ \t]+(?:--?[\w-]+|"[^"]*"|'[^']*'))*/g;
    let last = 0, m;
    while ((m = pattern.exec(text))) {
      if (m.index > last) parts.push({ type: 'text', text: text.slice(last, m.index) });
      parts.push({ type: m[2] !== undefined ? 'bold' : 'code', text: m[1] ?? m[2] ?? m[0] });
      last = pattern.lastIndex;
    }
    if (last < text.length) parts.push({ type: 'text', text: text.slice(last) });
    return parts;
  }
  return { sectionContext, buildDeck, commandSegments, clamp, move, remember, resume, themes, themeName, readTheme, writeTheme, lightboxState, inlineParts };
});
