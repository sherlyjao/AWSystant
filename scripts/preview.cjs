// Local demonstration. Changes made in the preview stay in memory.
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { MockProvider } = require('../out/ai/MockProvider');
const { loadTraineeLessons } = require('../out/lessons/traineeLoader');
const { evaluateActivity } = require('../out/lessons/taskTools');
const { emptyProgress, recordAnswer, recordActivityCheck } = require('../out/state/progress');
const { lessonRows, activitiesOf, questionsOf, activityAvailable, quizPassed } = require('../out/state/workflow');
const { readDrafts, trainerRows, readProgress } = require('../out/trainer/sharedFolder');
const { LocalFileSource, UrlSource, makeDraft } = require('../out/trainer/materialSource');
const root = path.resolve(__dirname, '..');
const sessions = new Map();
const read = file => fs.readFile(path.join(root, file), 'utf8');
const provider = new MockProvider();

async function main() {
  const initialLessons = await loadTraineeLessons(path.join(root, 'samples/lessons'));
  const initialDrafts = await readDrafts(path.join(root, 'samples/trainer-drafts'));
  const records = await readProgress(path.join(root, 'samples/progress'));
  const files = {};
  for (const name of ['Greeting.js', 'Values.js', 'Format.js']) {
    const file = 'samples/trainee-workspace/' + name; files[file] = await read(file);
  }
  function session(scene) {
    if (sessions.has(scene)) return sessions.get(scene);
    const lessons = structuredClone(initialLessons), progress = {};
    if (!['home-available', 'notes', 'quiz', 'quiz-wrong', 'quiz-correct', 'activity-needs'].includes(scene)) {
      const first = lessons[0], second = lessons[1], p = emptyProgress();
      for (const a of activitiesOf(first)) p.activities[a.id] = { status: 'pass', attempts: 1 };
      for (const q of questionsOf(first)) p.answers[q.id] = q.answerIndex;
      progress[first.id] = p;
      if (second) progress[second.id] = { ...emptyProgress(), position: { stage: 'notes', index: 0 } };
    }
    const first = lessons[0];
    if (['activities', 'activity-needs', 'activity-pass'].includes(scene)) {
      const p = emptyProgress();
      for (const q of questionsOf(first)) p.answers[q.id] = q.answerIndex;
      if (scene === 'activity-pass') {
        for (const a of activitiesOf(first)) p.activities[a.id] = { status: 'pass', attempts: 1 };
      }
      progress[first.id] = p;
    }
    const s = { lessons, progress, drafts: structuredClone(initialDrafts), sources: [] };
    sessions.set(scene, s); return s;
  }
  const routes = {
    '/': ['text/html', '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/media/main.css"></head><body class="preview"><nav id="preview-nav"></nav><main id="app"></main><script src="/preview-api.js"></script><script src="/media/deck.js"></script><script src="/media/vendor/mermaid.min.js"></script><script src="/media/components.js"></script><script src="/media/trainer.js"></script><script src="/media/main.js"></script></body></html>'],
    '/preview-api.js': ['text/javascript', await read('scripts/preview-api.js')]
  };
  for (const file of ['main.css', 'deck.js', 'vendor/mermaid.min.js', 'components.js', 'trainer.js', 'main.js']) {
    routes['/media/' + file] = [file.endsWith('.css') ? 'text/css' : 'text/javascript', await read('media/' + file)];
  }
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://127.0.0.1:4173');
      if (req.method === 'GET' && routes[url.pathname]) {
        const [type, body] = routes[url.pathname]; res.writeHead(200, { 'Content-Type': type }); res.end(body); return;
      }
      if (req.method !== 'POST' || url.pathname !== '/message') { res.writeHead(404).end(); return; }
      let body = ''; for await (const part of req) body += part;
      const m = JSON.parse(body), scene = url.searchParams.get('scene') || 'home';
      const role = url.searchParams.get('role') === 'trainer' || scene.startsWith('trainer-') ? 'trainer' : 'trainee';
      const s = session(scene), messages = [];
      const workflow = () => ({ type: 'workflow', lessons: s.lessons, progress: s.progress, role,
        rows: lessonRows(s.lessons, s.progress, true) });
      const trainer = () => ({ type: 'trainer', drafts: s.drafts, sources: s.sources,
        rows: trainerRows(records, s.lessons) });
      const l = s.lessons.find(x => x.id === m.lessonId), p = l ? s.progress[l.id] || emptyProgress() : emptyProgress();
      const a = l && activitiesOf(l).find(x => x.id === m.activityId);
      if (m.type === 'ready') {
        messages.push(workflow(), { type: 'previewFiles', files });
        if (role === 'trainer') messages.push(trainer());
      } else if (m.type === 'position' && l) {
        s.progress[l.id] = { ...p, position: m.position, updatedAt: new Date().toISOString() };
        messages.push(workflow());
      } else if (m.type === 'answer' && l) {
        const q = questionsOf(l).find(x => x.id === m.questionId);
        if (q && q.options[m.index] !== undefined) {
          s.progress[l.id] = recordAnswer(p, q.id, m.index); messages.push(workflow(), { type: 'answer', questionId: q.id });
        }
      } else if (m.type === 'check' && l && a?.codeCheck && a.verification.type !== 'manual' &&
        activityAvailable(l, p, a.id) && quizPassed(l, p)) {
        const result = evaluateActivity(a, String(m.code || ''));
        s.progress[l.id] = recordActivityCheck(p, a, result.status === 'pass');
        messages.push(workflow(), { type: 'result', activityId: a.id, result });
      } else if (m.type === 'ask' && l) {
        const section = l.sections.find(x => x.id === m.sectionId);
        const answer = await provider.complete({ system: '', json: true, user: JSON.stringify({ kind: 'ask',
          question: m.question, sectionTitle: section?.title, commands: section?.commandExplainers || [] }) });
        messages.push({ type: 'reply', ...JSON.parse(answer) });
      } else if (m.type === 'trainerBrowse' && role === 'trainer') {
        s.sources = ['Number practice.txt']; messages.push(trainer());
      } else if (m.type === 'refresh') {
        messages.push(workflow()); if (role === 'trainer') messages.push(trainer());
      } else if (m.type === 'trainerSchedule' && role === 'trainer') {
        const lesson = s.lessons.find(l => l.id === m.lessonId);
        if (lesson) { lesson.dueDate = m.dueDate || undefined; lesson.scheduled = m.scheduled; }
        messages.push(workflow(), trainer());
      } else if (m.type === 'trainerConvert' && role === 'trainer') {
        const source = m.url ? new UrlSource(m.url) :
          new LocalFileSource(path.join(root, 'samples/trainer-material/Number practice.txt'), root);
        const draft = await makeDraft(source, root);
        const base = draft.id; let i = 2;
        while (s.drafts.some(d => d.id === draft.id)) draft.id = base + '-' + i++;
        s.drafts.push(draft); messages.push(trainer());
      } else if ((m.type === 'trainerSave' || m.type === 'trainerPublish') && role === 'trainer') {
        const draft = { ...m.lesson, status: 'draft' };
        s.drafts = [...s.drafts.filter(d => d.id !== draft.id), draft];
        if (m.type === 'trainerPublish') {
          s.lessons = [...s.lessons.filter(l => l.id !== draft.id), { ...draft, status: 'published' }];
          s.drafts = s.drafts.filter(d => d.id !== draft.id); messages.push(workflow());
        }
        messages.push(trainer());
      } else if (m.type === 'copy') messages.push({ type: 'copy', text: m.text });
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(messages));
    } catch (e) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify([{ type: 'error', message: e instanceof Error ? e.message : 'Preview request failed.' }]));
    }
  });
  server.listen(4173, '127.0.0.1', () => console.log('Preview: http://127.0.0.1:4173'));
}
main().catch(() => { console.error('Could not start preview. Compile the project first.'); process.exitCode = 1; });
