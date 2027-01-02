# File guide

Each item below says in plain language what changed or what the new file does.

## Panel and workflow

- `media/main.js` now draws the trainee home, note cards, quiz, activities and task detail. It also handles chat and the browser preview's practice code box.
- `media/trainer.js` draws the trainer's source, drafts, editor, schedule and progress screens.
- `media/components.js` contains shared text-safe controls, command cards, diagrams and the enlarge dialog.
- `media/main.css` styles both roles with VS Code theme variables and responsive spacing.
- `media/deck.js` builds lesson note cards, formats safe inline code, and supplies quiz feedback and lightbox helpers.
- `src/panel/AwsystantViewProvider.ts` connects the panel to saved lessons, progress, trainer actions and the existing mock tutor.
- `src/panel/messages.ts` describes the typed messages exchanged by the panel and extension.
- `src/extension.ts` refreshes the panel when AWSystant settings change; F5 and the existing full-view command remain available.

## Lesson and trainer data

- `src/lessons/traineeTypes.ts` validates lesson, quiz and activity data, including optional due dates and publication state.
- `src/lessons/exerciseLoader.ts` adapts exercise JSON files to the common activity screen.
- `src/lessons/taskTools.ts` checks required text in an open file and formats a copyable documentation comment.
- `src/state/workflow.ts` decides lesson availability, quiz completion and activity order.
- `src/state/progress.ts` records quiz and activity attempts and identifies work waiting for trainer review.
- `src/trainer/materialSource.ts` reads local material or a public page and uses the existing local MockProvider generator to make a draft.
- `src/trainer/sharedFolder.ts` saves and publishes drafts and reads and writes shared progress JSON files.
- `tools/lesson-gen/src/providers.ts`, `src/generate.ts`, `src/schema.ts`, `src/types.ts`, `src/assemble.ts` and the two files in `src/prompts/` keep generated option explanations and command cards in the generator output.

## Samples, preview, and checks

- `samples/lessons/` has three invented lesson examples and one invented exercise.
- `samples/trainee-workspace/` has starter source files for the text checks.
- `samples/trainer-drafts/` and `samples/trainer-material/` give the trainer preview an invented draft and source.
- `samples/progress/` contains five invented trainee progress records.
- `scripts/preview.cjs` runs the local browser preview; `scripts/preview-api.js` supplies the selector and preview navigation.
- `test/trainee-workflow.test.ts` covers locking, activity order, quizzes, manual steps, publishing, scheduling and progress aggregation.
- `test/deck.test.ts` covers note card order and quiz feedback.
- `test/view-presentation.test.ts` covers command explanation validation, removed visual compatibility, safe text formatting and lightbox behavior.
- `README.md` explains setup and both roles; `TESTING.md` gives a manual click-through checklist.

## Choices and limits

The lesson index order is used for numbering and sequential unlocking. The trainer schedule controls whether each lesson is visible and its optional due date; there is no separate “selected lesson” field. Lesson items are considered scheduled by default for backwards compatibility.

Shared progress uses ordinary JSON files and a manual refresh. There is no login or real-time sync. The link source is intended for public pages; a login redirect gets a save-and-upload message. The local HTML reader is deliberately small and does not reproduce a full browser or private Google Sites content.

The converter and default tutor use the MockProvider. Generated output is a draft; the trainer must review it. Manual tasks are never completed by a trainee and currently keep a lesson from becoming complete. Trainers cannot yet approve manual task work.

The current activity checker searches for specified text in an open file. It does not execute Git commands or run/compile code. The requested read-only Git-state runner is not present in this starter repository, so it was not added as part of the panel changes.
