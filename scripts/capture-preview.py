"""Capture the local mock UI with original practice samples using Chrome and sips."""
import json
import shutil
import subprocess
import tempfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
output = root / "docs/screenshots"
output.mkdir(parents=True, exist_ok=True)
chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
index = json.loads((root / "samples/lessons/index.json").read_text())
lessons = [json.loads((root / "samples/lessons" / (x["id"] + ".json")).read_text()) for x in index]

with tempfile.TemporaryDirectory(prefix="awsystant-offline-") as folder:
    temp = Path(folder)
    for name in ["main.js", "deck.js", "main.css"]:
        shutil.copy(root / "media" / name, temp / name)
    shutil.copy(root / "media/vendor/mermaid.min.js", temp / "mermaid.min.js")
    (temp / "index.html").write_text(
        '<!doctype html><html><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width, initial-scale=1">'
        '<link rel="stylesheet" href="main.css"><link rel="stylesheet" href="capture.css"></head>'
        '<body class="preview"><main id="app"></main><script src="offline.js"></script>'
        '<script src="deck.js"></script><script src="mermaid.min.js"></script>'
        '<script src="main.js"></script></body></html>'
    )
    (temp / "capture.css").write_text("* { animation: none !important; transition: none !important; }")
    (temp / "offline.js").write_text("const sampleLessons = " + json.dumps(lessons) + r""";
function acquireVsCodeApi() { return {
 getState() { return {}; }, setState() {},
 postMessage(m) {
  const messages = [];
  if (m.type === 'ready') messages.push({type:'state',lessons:sampleLessons,progress:{}});
  if (m.type === 'viewTheme') messages.push(m);
  if (m.type === 'answer') {
   const q = sampleLessons.flatMap(l => l.sections.flatMap(s => s.quickChecks)).find(q => q.id === m.questionId);
   messages.push({type:'state',lessons:sampleLessons,progress:{[m.lessonId]:{activities:{},answers:{[m.questionId]:m.index}}}});
   if (q) messages.push({type:'answer',questionId:q.id,correct:q.answerIndex === m.index,explanation:q.explanation});
  }
  queueMicrotask(() => {
   for (const data of messages) window.dispatchEvent(new MessageEvent('message',{data}));
   window.dispatchEvent(new MessageEvent('message',{data:{type:'busy',busy:false}}));
  });
 }
}; }
window.addEventListener('message', event => {
 const scene = new URLSearchParams(location.search).get('scene');
 if (event.data.type !== 'state' || !scene || scene === 'home' || window.openedScene) return;
 window.openedScene = true;
 queueMicrotask(() => {
  if (scene.startsWith('theme-')) {
   applyTheme(scene.slice(6)); openLesson(sampleLessons[0]);
   goCard(cards().findIndex(c => c.type === 'visual')); return;
  }
  if (scene === 'theme') {
   applyTheme('forest'); document.querySelector('.theme-trigger').click(); return;
  }
  openLesson(sampleLessons[0]);
  if (scene === 'no-visual') { openSection(sampleLessons[0].sections[1]); goCard(0); return; }
  const type = scene === 'manual' ? 'activity' : scene === 'diagram' || scene === 'lightbox' ? 'visual' : scene === 'quiz-result' || scene === 'quiz-wrong' ? 'quiz' : scene;
  const i = cards().findIndex(c => c.type === type);
  if (i < 0) return;
  goCard(i);
  if (scene === 'breakdown') document.querySelector('.part-chip')?.click();
  if (scene === 'lightbox') document.querySelector('.expand-visual')?.click();
  if (scene === 'quiz-result') document.querySelector('.option')?.click();
  if (scene === 'quiz-wrong') document.querySelectorAll('.option')[1]?.click();
 });
});
""")
    scenes = ["home", "command", "breakdown", "manual", "diagram", "no-visual", "theme", "theme-forest", "theme-sunset", "theme-violet", "theme-aurora", "theme-pulse", "lightbox", "quiz", "quiz-result", "quiz-wrong", "ask",
              "wide-command", "wide-manual", "wide-diagram", "wide-no-visual"]
    for scene in scenes:
        wide = scene.startswith("wide-")
        target = scene[5:] if wide else scene
        (temp / "frame.html").write_text(
            '<!doctype html><html><body style="margin:0"><iframe style="display:block;margin:0 auto;'
            'width:320px;height:650px;border:0" src="index.html?scene=' + target + '"></iframe></body></html>'
        )
        url = (temp / ("index.html" if wide else "frame.html")).as_uri()
        if wide:
            url += "?scene=" + target
        with tempfile.TemporaryDirectory(prefix="awsystant-chrome-") as profile:
            png = temp / (scene + ".png")
            subprocess.run([chrome, "--headless", "--no-first-run", "--disable-background-networking",
                            "--user-data-dir=" + profile, "--window-size=" + ("1200,760" if wide else "500,650"),
                            "--virtual-time-budget=5000", "--screenshot=" + str(png), url],
                           capture_output=True, timeout=45, check=True)
            if not wide:
                subprocess.run(["sips", "--cropToHeightWidth", "650", "320", "--cropOffset", "0", "90", str(png)],
                               capture_output=True, check=True)
            subprocess.run(["sips", "-s", "format", "jpeg", str(png), "--out", str(output / (scene + ".jpg"))],
                           capture_output=True, check=True)
        print(scene)
