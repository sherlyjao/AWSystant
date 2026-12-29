# AWSystant

AWSystant is a VS Code panel for working through coding lessons and practice exercises. The current trainee view uses the MockProvider. The sample content is invented for this project.

## Open the extension

1. Open this folder in VS Code with Node.js 20 or newer installed.
2. Run `npm install` and `npm run compile` in the terminal.
3. Press F5 to open the Extension Development Host.
4. Select AWSystant in the activity bar and open Lessons.

Use Continue to open a card deck. Back, Next, the arrow keys and Map move between cards. The panel remembers your last card. The palette button changes the colors. Run **AWSystant: Open in full view** from the Command Palette for an editor tab.

## Try the browser preview

Run `npm run preview` and open http://127.0.0.1:4173. Resize the browser to compare the narrow and wide layouts. Direct sample links are available for [commands](http://127.0.0.1:4173/?scene=command), [quiz questions](http://127.0.0.1:4173/?scene=quiz), [asking the tutor](http://127.0.0.1:4173/?scene=ask), [manual review](http://127.0.0.1:4173/?scene=manual) and [diagrams](http://127.0.0.1:4173/?scene=diagram).

The trainee view keeps additional background on the introduction card when it adds information. Repeated notes do not get their own cards. Quick checks show feedback after an answer is selected. The mock tutor can explain commands listed in the current section.

## Commands and review

Command cards show the command, where to run it when known, an explanation and selectable parts. Expected output and tips appear when supplied. Activity commands have an **Explain this command** disclosure. Diagrams appear for setup or structure and can be enlarged with the expand button or by selecting the diagram.

A manual activity displays **Waiting for trainer review**. Trainees cannot mark it complete. It does not prevent moving to the next card. The summary and exported progress list manual activities as pending trainer review. A future trainer-side feature may record a trainer's decision. That feature is not built yet.

Automatic activity checking is unavailable in the current extension checkout. A nonmanual activity can request a check, but the panel reports that it is unavailable. The mock preview and tests do not run commands in a trainee workspace.

## Lesson data

The default sample folder is `samples/lessons/`. Set `awsystant.lessonsPath` in VS Code to use another folder. Lessons and exercises can include optional `commandExplainers` on a section or activity.

Each explainer has `command`, `whatItDoes`, `parts` and `sourceRef`. Optional fields include `whereToRun`, `expectedOutput` and `watchOut`. A part has a `part` and a `meaning`. Set the meaning to null and `needsTrainerReview` to true when the source does not explain it.

Supported visuals are Mermaid diagrams, steps and tables. Older unsupported visual types are skipped with a console warning. Select **Enlarge** to open a visual, then use Escape, the close button or the surrounding backdrop to close it.

## Generate drafts

The separate [lesson generator](tools/lesson-gen/README.md) prepares drafts from local PDFs. Use the mock provider first and review drafts with a trainer. Keep internal materials and generated files in the ignored folders. External AI requires the existing explicit approval settings and is not used by this preview.

## Project guide

See [TESTING.md](TESTING.md) for the walkthrough and [the file guide](docs/view-guide.md) for a plain-language explanation of the changed files. Sample screenshots are in [docs/screenshots](docs/screenshots/).
