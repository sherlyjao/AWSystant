# Testing the local trainee panel

## Start

Open the AWSystant folder in VS Code. In its terminal run `npm install`, `npm run compile`, and `npm test`. Press F5 to open the Extension Development Host, then select AWSystant in the activity bar and open Lessons.

The panel uses the mock provider only. It does not send material to an AI service.

## Click-through checklist

- Open each lesson from Home and check its section list and progress bar.
- Continue into a section. Expand key terms and hints, review the steps and tables, and copy a command.
- Mermaid examples currently show their source in a code block.
- Select a quiz answer and check the feedback. Try another answer.
- Check an activity. Automatic Git checking is unavailable in this version. After a trainer has reviewed the work, use **Mark reviewed with trainer** to record it.
- Ask a section question and review the mock reply.
- Use Previous and Next to navigate. Open the summary and review the counts and mock feedback.
- Export progress and choose a location for awsystant-progress.json.
- Reload the VS Code window and confirm progress remains.
- Select text in an editor and run **AWSystant: Explain selection** from the command palette or context menu.
- Run **AWSystant: Reset progress** to clear saved progress after confirming.

## Mock scenarios

In VS Code Settings, change `awsystant.mockScenario` and request a mock response.

- `normal` gives the standard response.
- `alwaysPass` and `alwaysFail` force the mock check result.
- `invalidJson` triggers a retry and a friendly error.
- `slow` waits three seconds so you can see the loading state.
- `error` simulates an unavailable tutor.

Return the setting to `normal` afterward.

## Current limits

Automatic Git checks, a demo repository creator, and local Mermaid rendering are not included. The F5 click-through checklist requires a manual VS Code session. Compilation and automated tests cover the local code.

## File guide

- `src/lessons/traineeTypes.ts` describes the lesson data the panel accepts.
- `src/lessons/traineeLoader.ts` reads the lesson index and JSON files.
- `src/state/progress.ts` calculates progress and scores.
- `src/ai/completeJson.ts` reads mock replies and retries malformed JSON once.
- `src/panel/messages.ts` describes messages exchanged by the panel and extension.
- `samples/lessons/index.json` lists the sample lessons.
- `samples/lessons/git-basics.json` contains the introductory lesson.
- `samples/lessons/practice-exercise.json` contains the four practice activities.
- `test/trainee.test.ts` tests lesson loading, progress, messages and mock replies.
