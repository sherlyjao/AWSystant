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
  function quizFeedback(question, selected) {
    const correct = selected === question.answerIndex;
    return { correct, explanation: correct ? question.explanation :
      (question.optionExplanations || question.optionFeedback || [])[selected] || 'This choice needs trainer explanation.',
      answer: question.options[question.answerIndex] };
  }
  function buildNotesDeck(lesson) {
    const cards = [];
    for (const section of lesson.sections || []) {
      const add = card => cards.push({ ...card, sectionId: section.id });
      add({ type: 'intro', title: section.title });
      for (const note of sectionContext(lesson, section)) {
        const words = note.split(/\s+/);
        for (let i = 0; i < words.length; i += 60) add({ type: 'note', text: words.slice(i, i + 60).join(' ') });
      }
      for (const command of section.commandExplainers || []) add({ type: 'command', command });
      if (section.keyTerms?.length) add({ type: 'terms', terms: section.keyTerms });
      for (const visual of section.visuals || []) {
        if (['mermaid', 'steps', 'table'].includes(visual.type)) add({ type: 'visual', visual });
      }
    }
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
  return { sectionContext, buildNotesDeck, quizFeedback, commandSegments, clamp, move, lightboxState, inlineParts };
});
