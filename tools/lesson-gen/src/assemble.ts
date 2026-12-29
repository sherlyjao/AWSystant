import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Chunk, Lesson } from './types';
import { pageRef } from './chunk';
import { lessonSchema } from './schema';

export function lessonId(file: string): string {
  return file.replace(/\.pdf$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'lesson';
}

export function assemble(file: string, parts: { chunk: Chunk; lesson: Lesson }[]): Lesson {
  const id = lessonId(file);
  const sections = parts.flatMap(({ chunk, lesson }) => lesson.sections.map(section => ({
    ...section, pageRef: pageRef(chunk.pages), sourceRef: chunk.file + ' p. ' + pageRef(chunk.pages)
  }))).map((section, index) => ({
    ...section, id: id + '-section-' + (index + 1),
    activities: section.activities.map((a, i) => ({ ...a, id: id + '-s' + (index + 1) + '-a' + (i + 1) })),
    visuals: section.visuals.map((v, i) => ({ ...v, id: id + '-s' + (index + 1) + '-v' + (i + 1) })),
    quickChecks: section.quickChecks.map((q, i) => ({ ...q, id: id + '-s' + (index + 1) + '-q' + (i + 1) }))
  }));
  const pages = [...new Set(parts.flatMap(p => p.chunk.pages))];
  return lessonSchema.parse({
    id, kind: 'lesson', title: file.replace(/\.pdf$/i, ''), source: { file, pages: pageRef(pages) },
    objectives: [...new Set(parts.flatMap(p => p.lesson.objectives))], sections
  });
}

export function markdown(lesson: Lesson): string {
  const lines = ['# ' + lesson.title, '', 'Source: ' + lesson.source.file + ', pages ' + lesson.source.pages, ''];
  if (lesson.objectives.length) lines.push('## Objectives', ...lesson.objectives.map(x => '- ' + x), '');
  for (const s of lesson.sections) {
    lines.push('## ' + s.number + '. ' + s.title, '', 'Pages ' + s.pageRef, '', ...s.notes, '');
    for (const c of s.commandExplainers ?? []) {
      lines.push('### Command', '', '```', c.command, '```', c.whatItDoes,
        ...c.parts.map(p => '- ' + p.part + ': ' + (p.meaning ?? 'Trainer review')),
        ...(c.expectedOutput ? ['Expected output: ' + c.expectedOutput] : []),
        ...(c.watchOut ? ['Watch out: ' + c.watchOut] : []), 'Source: ' + c.sourceRef, '');
    }
    for (const term of s.keyTerms) lines.push('- ' + term.term + ': ' + term.meaning);
    for (const v of s.visuals) {
      lines.push('### ' + v.title, '', v.caption, '');
      if (v.mermaid) lines.push('```mermaid', v.mermaid, '```', '');
      if (v.steps) lines.push(...v.steps.map(x => '- ' + x.label + ': ' + x.detail), '');
      if (v.table) lines.push(v.table.headers.join(' | '), ...v.table.rows.map(r => r.join(' | ')), '');
    }
    for (const a of s.activities) {
      lines.push('### ' + a.number + '. ' + a.title, '', a.instructions, '');
      if (a.commands.length) lines.push('```', ...a.commands, '```', '');
      for (const c of a.commandExplainers ?? []) {
        lines.push('Command: ' + c.command, c.whatItDoes,
          ...c.parts.map(p => '- ' + p.part + ': ' + (p.meaning ?? 'Trainer review')), 'Source: ' + c.sourceRef);
      }
      lines.push('Expected output: ' + (a.expectedOutput ?? 'Not specified'),
        'Verification: ' + a.verification.type, 'Hint: ' + a.hint,
        'Source: ' + a.sourceRef, 'Trainer review: ' + (a.needsTrainerReview ? 'Required' : 'No'), '');
    }
    for (const q of s.quickChecks) lines.push('### ' + q.question,
      ...q.options.map((o, i) => '- ' + (i + 1) + '. ' + o),
      'Answer: ' + (q.answerIndex + 1) + '. ' + q.explanation, '');
  }
  return lines.join('\n');
}

export async function writeLessons(directory: string, lessons: Lesson[], errors: { file: string; chunk: number; reason: string }[]) {
  await mkdir(directory, { recursive: true });
  for (const lesson of lessons) {
    await writeFile(join(directory, lesson.id + '.json'), JSON.stringify(lesson, null, 2));
    await writeFile(join(directory, lesson.id + '.md'), markdown(lesson));
  }
  await writeFile(join(directory, 'index.json'), JSON.stringify(lessons.map(l => ({
    id: l.id, title: l.title, sectionCount: l.sections.length,
    activityCount: l.sections.reduce((n, s) => n + s.activities.length, 0)
  })), null, 2));
  await writeFile(join(directory, 'errors.json'), JSON.stringify(errors, null, 2));
}
