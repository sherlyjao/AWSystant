// Local preview using invented sample lessons and the existing mock tutor.
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { MockProvider } = require('../out/ai/MockProvider');
const { completeJson } = require('../out/ai/completeJson');
const { emptyProgress, progressSnapshot, stats } = require('../out/state/progress');
const { traineeLessonSchema } = require('../out/lessons/traineeTypes');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFile(path.join(root, file), 'utf8');
let progress = {};
const provider = new MockProvider();
async function main() {
  const index = JSON.parse(await read('samples/lessons/index.json'));
  const lessons = await Promise.all(index.map(x => read('samples/lessons/' + x.id + '.json').then(JSON.parse).then(x => traineeLessonSchema.parse(x))));
  const routes = {
    '/': ['text/html', '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/media/main.css"></head><body class="preview"><main id="app"></main><script src="/preview-api.js"></script><script src="/media/deck.js"></script><script src="/media/vendor/mermaid.min.js"></script><script src="/media/main.js"></script></body></html>'],
    '/preview-api.js': ['text/javascript', await read('scripts/preview-api.js')]
  };
  for (const file of ['main.css', 'deck.js', 'vendor/mermaid.min.js', 'main.js']) routes['/media/' + file] =
    [file.endsWith('.css') ? 'text/css' : 'text/javascript', await read('media/' + file)];
  const server = http.createServer(async (req, res) => {
    try {
      const pathname = (req.url || '').split('?')[0];
      if (req.method === 'GET' && routes[pathname]) {
        const [type, body] = routes[pathname]; res.writeHead(200, { 'Content-Type': type }); res.end(body); return;
      }
      if (req.method !== 'POST' || req.url !== '/message') { res.writeHead(404).end(); return; }
      let body = ''; for await (const part of req) body += part;
      const m = JSON.parse(body);
      const l = lessons.find(x => x.id === m.lessonId);
      const p = l ? progress[l.id] || emptyProgress() : emptyProgress();
      const messages = [];
      if (m.type === 'ready') messages.push({ type: 'state', lessons, progress });
      if (m.type === 'answer' && l) {
        const q = l.sections.flatMap(s => s.quickChecks).find(q => q.id === m.questionId);
        if (q && q.options[m.index] !== undefined) {
          progress[l.id] = { ...p, answers: { ...p.answers, [q.id]: m.index } };
          messages.push({ type: 'state', lessons, progress }, { type: 'answer', questionId: q.id, correct: q.answerIndex === m.index, explanation: q.explanation });
        }
      }
      if (m.type === 'check' && l) {
        const a = l.sections.flatMap(s => s.activities).find(a => a.id === m.activityId);
        if (a && a.verification.type !== 'manual') messages.push({ type: 'error',
          message: 'Automatic checking is unavailable. This step needs trainer review.' });
      }
      if (m.type === 'ask' && l) {
        const section = l.sections.find(s => s.id === m.sectionId);
        if (section) messages.push({ type: 'reply', ...JSON.parse(await provider.complete({
          system: '', user: JSON.stringify({ kind: 'ask', question: m.question, sectionTitle: section.title,
            commands: [...(section.commandExplainers || []), ...section.activities.flatMap(a => a.commandExplainers || [])] }), json: true })) });
      }
      if (m.type === 'summary' && l) messages.push({ type: 'summary', lessonId: l.id,
        ...JSON.parse(await provider.complete({ system: '', user: JSON.stringify({ kind: 'summary', ...stats(l, p) }), json: true })) });
      if (m.type === 'copy') messages.push({ type: 'copy', text: m.text });
      if (m.type === 'export') messages.push({ type: 'export', progress: progressSnapshot(lessons, progress) });
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(messages));
    } catch { res.writeHead(400).end('[]'); }
  });
  server.listen(4173, '127.0.0.1', () => console.log('Preview: http://127.0.0.1:4173'));
}
main().catch(() => { console.error('Could not start preview. Compile the project first.'); process.exitCode = 1; });
