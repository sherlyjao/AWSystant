"""Capture invented preview scenes with the Chrome already installed on macOS."""
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs/screenshots"
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
SCENES = [
    "home", "notes-command", "notes-diagram", "quiz-wrong", "quiz-correct",
    "activities", "activity-needs", "activity-pass", "trainer-source",
    "trainer-edit", "trainer-schedule", "trainer-progress",
]

OUT.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory(prefix="awsystant-capture-") as profile:
    for scene in SCENES:
        output = OUT / (scene + ".png")
        subprocess.run([
            CHROME, "--headless", "--no-first-run", "--disable-background-networking",
            "--user-data-dir=" + profile + "/" + scene, "--window-size=1100,780",
            "--virtual-time-budget=4000", "--screenshot=" + str(output),
            "http://127.0.0.1:4173/?scene=" + scene,
        ], check=True, capture_output=True, timeout=45)
        print(output.name)
