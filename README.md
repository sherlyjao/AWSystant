# AWSystant

AWSystant is a VS Code panel for trainee lessons and exercises, with a small trainer workspace for preparing and publishing practice. It uses invented sample content and the MockProvider; this project makes no external AI requests.

## Start the extension

1. Install Node.js 20 or newer.
2. Run `npm install` in this folder.
3. Run `npm install --prefix tools/lesson-gen` to install the existing local material converter's dependencies.
4. Run `npm run compile`, open the project in VS Code, and press F5.
5. In the Extension Development Host, open AWSystant from the activity bar.

For browser preview, run `npm run preview` and open [http://127.0.0.1:4173](http://127.0.0.1:4173). Use the selector at the top to open trainee and trainer examples, including quiz feedback, task checking, draft editing, scheduling and progress. Preview edits stay in memory. Resize to about 300px or 900px.

## Trainee flow

Home lists lessons and exercises. With `awsystant.requirePreviousLesson` enabled (the default), each next item unlocks after the previous one is complete. A lesson needs every quiz answer correct and every non-manual activity passed. Exercises open directly to their activity list. Manual tasks say “Waiting for trainer review”; trainees have no button to mark them done.

Lesson notes appear as cards, followed by the mini quiz and then activities. Wrong quiz answers explain the choice and show the correct answer; retry until correct. Activities can show code references, expected output, a text-based code check, a Javadoc or JSDoc comment draft, and a mock question box. The extension reads open workspace text for a code check, but never edits trainee files.

## Trainer setup

Set `awsystant.role` to `trainer` in VS Code Settings and reload the panel. **Source** can select local PDF, HTML, text or Markdown files, or accept a public URL. Login-protected pages must be saved and uploaded instead; AWSystant does not store credentials or cookies. **Convert to cards** uses the existing local generator and MockProvider to create a draft. Review the draft fields, then choose **Approve and publish** to make it available to trainees. Review markers mean trainer attention is needed. Conversion is a draft, not an approved training plan.

The panel also has a schedule screen. Set a due date and choose whether an item appears in the trainee list. The lesson index order determines lesson numbers and unlock order.

## Shared progress folder

Set `awsystant.progressFolder` to the same shared folder for trainer and trainee computers. Set `awsystant.traineeName` separately on each trainee computer. After a progress change the extension writes `awsystant-progress-<name>.json`; trainer mode reads those files when refreshed. This is a file-based demo, not live sync or authenticated storage. `samples/progress/` contains five invented records for preview.

Useful settings:

- `awsystant.lessonsPath`: published lesson folder; default `samples/lessons`.
- `awsystant.draftsPath`: trainer draft folder; default `.awsystant/drafts`.
- `awsystant.progressFolder`: optional shared progress folder; default empty.
- `awsystant.traineeName`: file name label; default `Trainee`.
- `awsystant.requirePreviousLesson`: gate later items; default true.
- `awsystant.role`: `trainee` or `trainer`; default trainee.

## Checks, privacy and future work

The current code checker compares required text in an open file; it does not compile or run code. It is a basic practice aid and can give false positives. Activities without a supported check wait for trainer review. A trainer-side way to mark manual work complete is future work, along with real-time sync and authentication.

The extension's default tutor is the MockProvider. The lesson generator can have an OpenAI provider, but its safeguards require both `ALLOW_EXTERNAL_AI=yes` and `--confirm-external`; this trainer screen does not call it. Confirm organization approval before sending any training content to an external service.

## Project files and testing

See [docs/view-guide.md](docs/view-guide.md) for a short explanation of changed and new files. Run `npm run compile` and `npm test`; see [TESTING.md](TESTING.md) for the screen walkthrough.
