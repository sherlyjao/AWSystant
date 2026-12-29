# Testing the trainee panel

## Build and open

- [ ] Run `npm install`, `npm run compile` and `npm test` from the project folder.
- [ ] Press F5 and open AWSystant in the Extension Development Host.
- [ ] Run `npm run preview` and open the printed local address for a browser preview.
- [ ] Compare the preview at about 300px and at 900px or wider.
- [ ] Run **AWSystant: Open in full view** in VS Code and compare it with the sidebar.

## Cards and commands

- [ ] Open a lesson or exercise. Move with Back, Next and the arrow keys.
- [ ] Open Map, jump to a card, then reopen the panel and check the saved position.
- [ ] Copy a command and look for the **Copied** confirmation. Select each command part and read its meaning.
- [ ] Open **Explain this command** on an activity. Check the expected output and any **Watch out** text.
- [ ] Check that repeated notes do not create cards. Additional background, when available, is on the introduction card.
- [ ] Open a manual activity. Confirm it says **Waiting for trainer review**, has no completion button and allows Next.
- [ ] Open the section and lesson summaries. Check the pending review list, then export `awsystant-progress.json` and inspect its pending review entries.
- [ ] Answer a quick check incorrectly, then correctly. Review the feedback and quiz score. Ask about a command in the section and review the mock response.

## Appearance and keyboard

- [ ] Switch palettes in the sidebar and full view. Reopen the panel and check that the choice is retained.
- [ ] Check text and buttons in light, dark and high-contrast VS Code themes. High-contrast mode uses the editor colors.
- [ ] Open the palette with the keyboard, choose a radio option and close with Escape.
- [ ] Open a diagram using its expand button or the diagram itself. Try zoom and drag, then close with Escape, the X or the backdrop.
- [ ] Check that focus returns to Enlarge after closing. Tab through controls and check the visible focus indicators.
- [ ] Enable reduced motion and confirm transitions are disabled.

## Automated checks and limits

The tests cover card navigation, command formatting and data, unsupported visual skipping, manual review progress and export, and the mock generator. Automatic activity checking is currently unavailable in the extension. Verify the VS Code interactions manually in an Extension Development Host.

The screenshots in `docs/screenshots/` use invented sample content. On macOS, with Chrome and sips installed, run `python3 scripts/capture-preview.py` to refresh them.
