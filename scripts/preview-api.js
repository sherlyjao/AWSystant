// Browser equivalent of the small VS Code webview API used by the UI.
function acquireVsCodeApi() {
  const key = 'awsystant-preview-view';
  return {
    getState() { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } },
    setState(state) { localStorage.setItem(key, JSON.stringify(state)); },
    async postMessage(message) {
      if (message.type === 'viewTheme') {
        AwsystantDeck.writeTheme(localStorage, message.theme);
        window.dispatchEvent(new MessageEvent('message', { data: message }));
        return;
      }
      if (message.type === 'ready') window.dispatchEvent(new MessageEvent('message', {
        data: { type: 'viewTheme', theme: AwsystantDeck.readTheme(localStorage) }
      }));
      window.dispatchEvent(new MessageEvent('message', { data: { type: 'busy', busy: true } }));
      try {
        const response = await fetch('/message', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(message) });
        if (!response.ok) throw new Error('Preview request failed.');
        for (const m of await response.json()) {
          if (m.type === 'copy') await navigator.clipboard.writeText(m.text);
          else if (m.type === 'export') {
            const url = URL.createObjectURL(new Blob([JSON.stringify(m.progress, null, 2)], { type: 'application/json' }));
            const a = document.createElement('a'); a.href = url; a.download = 'awsystant-progress.json'; a.click(); URL.revokeObjectURL(url);
          } else window.dispatchEvent(new MessageEvent('message', { data: m }));
        }
      } catch {
        window.dispatchEvent(new MessageEvent('message', { data: { type: 'error', message: 'Preview request failed. Try again.' } }));
      } finally {
        window.dispatchEvent(new MessageEvent('message', { data: { type: 'busy', busy: false } }));
      }
    }
  };
}

// Optional links open a sample card directly.
window.addEventListener('message', event => {
  const scene = new URLSearchParams(location.search).get('scene');
  if (event.data.type !== 'state' || !scene || window.previewSceneOpened) return;
  window.previewSceneOpened = true;
  queueMicrotask(() => {
    if (!lessons.length) return;
    openLesson(lessons[0]);
    if (scene === 'no-visual') { openSection(lessons[0].sections[1]); goCard(0); return; }
    const i = cards().findIndex(c => scene === 'diagram' ? c.type === 'visual' :
      scene === 'manual' ? c.type === 'activity' && c.activity.verification.type === 'manual' : c.type === scene);
    if (i >= 0) goCard(i);
  });
});
