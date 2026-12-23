# AWSystant

A VS Code side panel for practicing numbered coding lessons. Phase 1 uses a sample lesson and a mock tutor. The mock alternates between Pass and Needs work regardless of your code.

## Run the demo

1. Install Node.js (version 20 or newer) and VS Code.
2. Open this `awsystant` folder in VS Code.
3. Open the terminal and run `npm install`. This downloads the project packages.
4. Run `npm run compile` to turn TypeScript into JavaScript.
5. Press F5. A second VS Code window, called the Extension Development Host, opens.
6. In the second window, select the AWSystant icon in the Activity Bar and click **Load sample lesson**.
7. Open a Java file in that window. Click **Check this step**. Select some text first if you want the check to use only that selection.

You should see four steps and a feedback card after each check. Repeated checks alternate between the two mock results. The module buttons are placeholders.

## Development

After editing TypeScript, run `npm run compile` again before launching. Run `npm test` for the unit tests.

The extension host reads the lesson and editor text and sends review requests to the mock provider. The panel displays messages from the host. No real AI service, PDF import, code execution or automatic editing is included.

## Packages

- TypeScript compiles the extension.
- @types/node and @types/vscode provide type information for the host APIs.
- Zod validates lesson data and review replies.
- Vitest runs the unit tests.

## File guide

- `package.json` describes the extension, its sidebar, setting and commands for building it. The lockfile records the installed package versions.
- `tsconfig.json` tells TypeScript where to find source files and where to put compiled JavaScript.
- `.gitignore` keeps generated files out of Git; `.vscodeignore` controls what a future extension package includes.
- `AGENTS.md` records the project rules. `.vscode/launch.json` configures the F5 launch.
- `src/extension.ts` registers the sidebar when VS Code activates the extension.
- `src/panel/AwsystantViewProvider.ts` connects the sidebar to the host. `src/panel/messages.ts` defines the messages they exchange.
- `src/lessons/lessonTypes.ts` describes lessons and steps. `src/lessons/lessonLoader.ts` reads and checks lesson JSON.
- `src/ai/LLMProvider.ts` describes the tutor interface and feedback. `src/ai/MockProvider.ts` supplies alternating sample replies.
- `src/ai/checkStep.ts` builds the review request and validates replies. `src/ai/prompts/check.md` contains the tutor instructions.
- `media/main.js` draws the panel and handles clicks. `media/main.css` styles it using VS Code colors, and `media/icon.svg` supplies its sidebar icon.
- `samples/sample-lesson.json` contains the four practice steps.
- `test/lessonLoader.test.ts` checks lesson loading. `test/checkStep.test.ts` checks reply validation, retry and mock results.
