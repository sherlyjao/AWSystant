# AWSystant rules

- Keep it simple. Prefer fewer files and no clever abstractions.
- Never put API keys in code or the repo. Future real keys go in VS Code SecretStorage.
- The webview never calls the AI or reads files; only the extension host does.
- The extension only reads files. It must never edit the trainee's code automatically.
- Do not invent lesson content from real course PDFs. Use only the sample file until real material is added.
- Ask before adding dependencies; justify each in one sentence.
