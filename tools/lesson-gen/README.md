# Lesson generator

This tool reads local PDFs and makes a draft lesson JSON and a Markdown plan for each PDF. The mock copies source excerpts and numbered lines for demonstration. A trainer must review the draft, especially pages with diagrams.

## Install and build

Use Node.js 20.16 or newer. Open a terminal in `tools/lesson-gen`, then run

```bash
npm install
npm run build
npm test
```

## Add material and preview

Place approved local PDF copies in `materials/`. The folder is ignored by Git. Run

```bash
npm run generate -- --dry-run
npm run generate
```

The first command prints counts and approximate word sizes. The second uses the default mock provider and writes files to `out/`. Read the Markdown plan and review flagged activities before using it.

To select one PDF or limit the number of chunks, use

```bash
```

Results are cached in `.cache/`. Failed chunks are recorded in `out/errors.json`. A run with errors exits with a nonzero status.

## Real AI, after approval

The real provider uses the OpenAI Chat Completions API. Create a local `.env` file with `PROVIDER=openai`, `LLM_MODEL` set to the model approved by your team, and `LLM_API_KEY` set to your approved key. The model must support JSON responses and temperature zero.

External requests require both `ALLOW_EXTERNAL_AI=yes` and the command flag `--confirm-external`. Ask your trainer for approval before using internal material with an external service. Never commit the `.env` file.

The command after approval is

```bash
npm run generate -- --confirm-external
```

The tool never runs verification commands. Their permitted forms are checked as lesson data. The extension integration is a later step.

## Exercise mode

Build with `npm run build`, then run `PROVIDER=mock npm run generate -- --kind exercise`.
Add `--dry-run` to see counts before generating. Draft JSON and Markdown go to
`out/exercises/`. The mock extracts numbered items where available and marks them
for trainer review. It cannot reliably infer acceptance criteria from prose or images.
