# AWSystant test checklist

## Automated

- [ ] Run `npm run compile`.
- [ ] Run `npm test`.
- [ ] Run `npm run preview`; open [http://127.0.0.1:4173](http://127.0.0.1:4173).

## Trainee screens

- [ ] Home shows available, in-progress, complete and locked sample lessons. Locked rows cannot be opened.
- [ ] Open a lesson. Browse note cards and command cards; copy a command.
- [ ] Use the last note card's Mini Quiz button. Pick a wrong choice, read what that choice does, retry, then answer correctly.
- [ ] Open the activity list. Earlier unfinished activities keep later ones locked.
- [ ] In the activity, compare the starter code, use **Check progress**, then edit the file yourself and check again.
- [ ] The exercise starts at the activity list and its manual task says **Waiting for trainer review**. There is no trainee action that marks it complete.
- [ ] Try the invented setup diagram's enlarge button and press Escape; focus should return to the button.
- [ ] Ask a question and confirm the short mock response.
- [ ] Resize preview to about 300px and 900px. In VS Code, try a light, dark and high-contrast theme.

## Trainer screens

- [ ] Set `awsystant.role` to `trainer` and reload.
- [ ] Select a local invented file or use the sample source; convert it to a draft.
- [ ] Edit the title, notes, quiz options, activity, or command. Reorder or delete a card and add a note. Review marked items.
- [ ] Save, reopen, then approve and publish a draft. Check that it appears in trainee mode after changing role.
- [ ] Schedule a due date and toggle whether that lesson appears for trainees.
- [ ] Open Progress and refresh. Five invented trainee records should appear when `awsystant.progressFolder` points at `samples/progress`.

## What the checks mean

The automated checks exercise lesson locking, quiz attempts and feedback, activity order, manual-review behavior, draft publishing, schedule persistence and progress aggregation. The code checker only searches for specified text in the open file: it does not run or compile trainee code. Shared-folder progress is file-based, so refresh the trainer view after files are written.
