import { parseArgs } from 'node:util';
import { resolve, join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { config } from 'dotenv';
import { ingest } from './ingest';
import { splitMaterial } from './chunk';
import { MockProvider, OpenAIProvider } from './providers';
import { generateChunk } from './generate';
import { assemble, lessonId, writeLessons } from './assemble';
import type { Chunk, Lesson } from './types';
import { Exercise, generateExercise, exerciseSchema, writeExercises } from './exercise';

async function main() {
  const root = process.cwd();
  config({ path: join(root, '.env'), quiet: true });
  const { values } = parseArgs({ options: {
    'dry-run': { type: 'boolean', default: false },
    'confirm-external': { type: 'boolean', default: false },
    only: { type: 'string' }, limit: { type: 'string' }, kind: { type: 'string', default: 'lesson' }
  }, strict: true });
  if (values.kind !== 'lesson' && values.kind !== 'exercise') throw new Error('--kind must be lesson or exercise.');
  const limit = values.limit === undefined ? Infinity : Number(values.limit);
  if (limit !== Infinity && (!Number.isSafeInteger(limit) || limit < 1)) {
    throw new Error('--limit must be a positive integer.');
  }
  const providerName = process.env.PROVIDER || 'mock';
  if (!['mock', 'openai'].includes(providerName)) throw new Error('PROVIDER must be mock or openai.');
  const materials = await ingest(resolve(root, 'materials'), values.only);
  if (!materials.length) throw new Error('No PDFs found in materials/.');
  let remaining = limit;
  const groups: { file: string; chunks: Chunk[] }[] = [];
  for (const material of materials) {
    const chunks = splitMaterial(material).slice(0, remaining);
    remaining -= chunks.length;
    if (chunks.length) groups.push({ file: material.file, chunks });
  }
  if (values['dry-run']) {
    let count = 0, words = 0;
    for (const group of groups) {
      const size = group.chunks.reduce((n, c) => n + c.text.split(/\s+/).length, 0);
      count += group.chunks.length; words += size;
      console.log(group.file + ': ' + group.chunks.length + ' chunks, ~' + size + ' words');
    }
    console.log('Total: ' + count + ' chunks, ~' + words + ' words');
    return;
  }
  const provider = providerName === 'openai'
    ? new OpenAIProvider(values['confirm-external'])
    : new MockProvider();
  const model = providerName === 'openai' ? process.env.LLM_MODEL! : 'mock';
  const prompt = await readFile(join(root, 'src/prompts', values.kind + '.md'), 'utf8');
  const exercises: Exercise[] = [];
  const lessons: Lesson[] = [];
  const errors: { file: string; chunk: number; reason: string }[] = [];
  const ids = new Set<string>();
  for (const group of groups) {
    const id = lessonId(group.file);
    if (ids.has(id)) throw new Error('PDF names must produce unique lesson IDs.');
    ids.add(id);
    const parts: { chunk: Chunk; lesson: Lesson }[] = [];
    const exerciseParts: Exercise[] = [];
    for (const [index, chunk] of group.chunks.entries()) {
      try {
        if (values.kind === 'exercise') {
          exerciseParts.push(await generateExercise(provider, chunk, index + 1, id, prompt,
            join(root, '.cache'), providerName, model));
          continue;
        }
        const lesson = await generateChunk(provider, chunk, index + 1, id, prompt,
          join(root, '.cache'), providerName, model);
        parts.push({ chunk, lesson });
      } catch {
        errors.push({ file: group.file, chunk: index + 1, reason: 'Generation or validation failed.' });
      }
    }
    if (parts.length) lessons.push(assemble(group.file, parts));
    if (exerciseParts.length) {
      const pages = [...new Set(group.chunks.flatMap(c => c.pages))].sort((a, b) => a - b);
      exercises.push(exerciseSchema.parse({
        ...exerciseParts[0], id, title: group.file.replace(/\.pdf$/i, ''),
        source: { file: group.file, pages: pages.join(', ') },
        prerequisites: [...new Set(exerciseParts.flatMap(e => e.prerequisites))],
        setup: [...new Set(exerciseParts.flatMap(e => e.setup))],
        tasks: exerciseParts.flatMap(e => e.tasks).map((t, i) => ({ ...t, id: id + '-task-' + (i + 1) })),
        deliverables: [...new Set(exerciseParts.flatMap(e => e.deliverables))],
        reflection: exerciseParts.flatMap(e => e.reflection ?? [])
      }));
    }
  }
  if (values.kind === 'exercise') await writeExercises(join(root, 'out/exercises'), exercises);
  else await writeLessons(join(root, 'out'), lessons, errors);
  console.log('Wrote ' + (values.kind === 'exercise' ? exercises.length : lessons.length) + ' items. Failed chunks: ' + errors.length + '.');
  if (errors.length) process.exitCode = 1;
}
main().catch(error => {
  // Do not print provider errors or material text.
  const safe = error instanceof Error && /^(--limit|PROVIDER|External AI|Set LLM_|No PDFs|The requested PDF|A PDF could not|PDF names)/.test(error.message);
  console.error(safe ? error.message : 'Lesson generation failed. Check the local setup.');
  process.exitCode = 1;
});
