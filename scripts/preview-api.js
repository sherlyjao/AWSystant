// The preview uses the same panel messages, with a local in-memory host.
const query = new URLSearchParams(location.search);
const scene = query.get('scene') || 'home';
const previewRole = query.get('role') || (scene.startsWith('trainer-') ? 'trainer' : 'trainee');
function acquireVsCodeApi() {
  const key = 'awsystant-preview-view';
  const emit = data => window.dispatchEvent(new MessageEvent('message', { data }));
  return {
    getState() { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } },
    setState(state) { localStorage.setItem(key, JSON.stringify(state)); },
    async postMessage(message) {
      if (message.type === 'position') {
        // Position is also kept locally for immediate navigation.
      } else emit({ type: 'busy', busy: true });
      try {
        const task = activities().find(a => a.id === message.activityId);
        const body = message.type === 'check' && task?.codeCheck
          ? { ...message, code: previewDrafts[task.codeCheck.file] || '' } : message;
        const response = await fetch('/message?scene=' + encodeURIComponent(scene) + '&role=' + previewRole,
          { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        if (!response.ok) throw new Error('Preview request failed.');
        for (const m of await response.json()) {
          if (m.type === 'copy') await navigator.clipboard.writeText(m.text);
          else emit(m);
        }
      } catch { emit({ type: 'error', message: 'Preview request failed. Try again.' }); }
      finally { if (message.type !== 'position') emit({ type: 'busy', busy: false }); }
    }
  };
}
let previewOpened = false;
window.addEventListener('message', e => {
  if (e.data.type === 'previewFiles') Object.assign(previewDrafts, e.data.files);
  if (e.data.type !== 'busy' || e.data.busy || previewOpened || !lessons.length) return;
  previewOpened = true;
  queueMicrotask(() => {
    if (scene === 'trainer-edit' && trainerData.drafts.length) {
      trainerDraft = JSON.parse(JSON.stringify(trainerData.drafts[0])); trainerTab = 'edit'; render(); return;
    }
    if (scene === 'trainer-drafts') { trainerTab = 'drafts'; render(); return; }
    if (scene === 'trainer-progress') { trainerTab = 'progress'; render(); return; }
    if (scene === 'trainer-schedule') { trainerTab = 'schedule'; render(); return; }
    if (scene.startsWith('trainer-') || scene.startsWith('home')) return;
    openLesson(lessons[0].id, false);
    if (scene === 'quiz' || scene === 'quiz-wrong' || scene === 'quiz-correct') {
      go('quiz');
      if (scene !== 'quiz') {
        const q = questions()[0]; if (!q) return;
        feedback = scene === 'quiz-correct' ? q.answerIndex : (q.answerIndex + 1) % q.options.length;
        send({ type: 'answer', lessonId, questionId: q.id, index: feedback });
      }
    } else if (scene === 'notes-command' || scene === 'notes-diagram') {
      const at = notes().findIndex(c => c.type === (scene === 'notes-command' ? 'command' : 'visual'));
      if (at >= 0) go('notes', at);
    } else if (scene === 'activities') go('activities');
    else if (scene === 'activity-pass' || scene === 'activity-needs') {
      const a = activities()[0]; go('activity', 0, a.id);
      if (scene === 'activity-pass' && a.codeCheck) {
        previewDrafts[a.codeCheck.file] = "export function greet(name) { return 'Hello, ' + name; }";
      }
      send({ type: 'check', lessonId, activityId: a.id });
    }
  });
});
document.addEventListener('DOMContentLoaded', () => {
  const nav = document.getElementById('preview-nav'), label = document.createElement('label');
  label.textContent = 'Preview screen ';
  const select = document.createElement('select');
  const scenes = ['home', 'home-available', 'notes', 'notes-command', 'notes-diagram', 'quiz', 'quiz-wrong', 'quiz-correct', 'activities',
    'activity-needs', 'activity-pass', 'trainer-source', 'trainer-drafts', 'trainer-edit', 'trainer-schedule', 'trainer-progress'];
  for (const s of scenes) {
    const option = document.createElement('option'); option.value = s; option.textContent = s.replace(/-/g, ' ');
    option.selected = s === scene; select.append(option);
  }
  select.addEventListener('change', () => { location.href = '/?scene=' + encodeURIComponent(select.value); });
  label.append(select); nav.append(label);
});
