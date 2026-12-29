# File guide

## View

- `media/main.js` draws the cards, command explanations, summaries and diagram lightbox. It sends actions to the extension.
- `media/main.css` controls colors, spacing, command blocks and the narrow and wide layouts.
- `media/deck.js` builds the card order and helps with navigation, text formatting and saved positions. It keeps extra background on the introduction and skips repeated text.
- `media/ui-art.js` was removed. The view now keeps only small icons used by controls.
- `src/panel/AwsystantViewProvider.ts` connects the view to saved progress and exports the review list.
- `src/panel/messages.ts` lists the messages the view can send. There is no trainee completion message.
- `src/state/progress.ts` calculates scores and pending reviews. It adds pending reviews to the export without changing the saved progress format.

## Lesson data

- `src/lessons/commandSchema.ts` describes command explanations and flags parts without a meaning for review.
- `src/lessons/visualSchema.ts` accepts diagrams, steps and tables. It skips unsupported older visuals with a warning.
- `src/lessons/traineeTypes.ts` reads lesson data and its optional command explanations.
- `src/lessons/exerciseLoader.ts` turns exercise files into the card data used by the panel.

## Generator

- `tools/lesson-gen/src/schema.ts` checks the shape of generated lessons.
- `tools/lesson-gen/src/types.ts` describes the lesson and activity fields.
- `tools/lesson-gen/src/exercise.ts` checks exercise drafts and their optional explanations.
- `tools/lesson-gen/src/generate.ts` supplies the lesson output example used by the generator.
- `tools/lesson-gen/src/providers.ts` copies recognizable command lines into mock explanations and flags them for review.
- `tools/lesson-gen/src/assemble.ts` includes command explanations in the readable lesson plan.
- `tools/lesson-gen/src/prompts/lesson.md` tells the generator when to include explanations and diagrams.
- `tools/lesson-gen/src/prompts/exercise.md` gives the same guidance for exercises.
- `tools/lesson-gen/tests/pipeline.test.ts` checks that the mock copies invented command lines in order.

## Samples and preview

- `samples/lessons/git-basics.json` contains the invented practice workspace lesson and its quiz questions.
- `samples/lessons/practice-exercise.json` contains an invented exercise with a manual review task and a question.
- `samples/lessons/index.json` lists the sample files.
- `scripts/preview.cjs` serves the local sample panel and mock responses.
- `scripts/preview-api.js` lets the browser act like the VS Code panel and opens sample scenes.
- `scripts/capture-preview.py` captures the invented samples using Chrome.
- `docs/screenshots/` contains the refreshed narrow and wide screenshots.

## Tests and instructions

- `test/deck.test.ts` checks card order and navigation.
- `test/trainee.test.ts` checks lesson loading and progress, including pending reviews.
- `test/view-presentation.test.ts` checks command data, text formatting, themes and lightbox state.
- `README.md` explains how to run the project and how manual review works.
- `TESTING.md` lists the automated and manual checks.
- `docs/view-guide.md` describes the files you are reading about here.
