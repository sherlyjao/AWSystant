import { readFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import type { TraineeLesson } from '../lessons/traineeTypes';
import { traineeLessonSchema } from '../lessons/traineeTypes';

interface Material { file: string; pages: { number: number; text: string }[] }
export interface MaterialSource { read(): Promise<Material> }

function htmlText(html: string): string {
  return html.replace(/<(script|style|nav|footer)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<\/(?:h[1-6]|p|li|pre|div|section)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .split('\n').map(s => s.trim()).filter(Boolean).join('\n');
}

// The existing generator supplies PDF extraction and lesson generation.
function generator(root: string, name: string) {
  try { return require(join(root, 'tools/lesson-gen/dist/tools/lesson-gen/src', name + '.js')); }
  catch { throw new Error('Build the lesson generator first. See the README.'); }
}
export class LocalFileSource implements MaterialSource {
  constructor(private readonly file: string, private readonly extensionRoot: string) {}
  async read(): Promise<Material> {
    const name = basename(this.file), ext = extname(name).toLowerCase();
    if (ext === '.pdf') return generator(this.extensionRoot, 'ingest').readPdf(this.file, name);
    if (!['.html', '.htm', '.txt', '.md'].includes(ext)) throw new Error('Choose a PDF, HTML, text or Markdown file.');
    const text = await readFile(this.file, 'utf8');
    return { file: name, pages: [{ number: 1, text: ext === '.html' || ext === '.htm' ? htmlText(text) : text }] };
  }
}
export class UrlSource implements MaterialSource {
  constructor(private readonly url: string) {}
  async read(): Promise<Material> {
    const url = new URL(this.url);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Enter a web page URL.');
    const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (response.status === 401 || response.status === 403 || /accounts\.google\.com/i.test(response.url)) {
      throw new Error('This page needs a login. Save it and upload the file instead.');
    }
    if (!response.ok) throw new Error('The page could not be loaded.');
    const html = await response.text();
    if (/<title[^>]*>\s*(?:sign in|log in|login)\b/i.test(html)) {
      throw new Error('This page needs a login. Save it and upload the file instead.');
    }
    return { file: (basename(url.pathname) || url.hostname) + '.html', pages: [{ number: 1, text: htmlText(html) }] };
  }
}
export async function makeDraft(source: MaterialSource, root: string): Promise<TraineeLesson> {
  const material = await source.read();
  const { splitMaterial } = generator(root, 'chunk');
  const { validatedReply, OUTPUT_SHAPE } = generator(root, 'generate');
  const { assemble } = generator(root, 'assemble');
  const { MockProvider } = generator(root, 'providers');
  const chunks = splitMaterial(material) as { file: string; pages: number[]; text: string; title: string }[];
  if (!chunks.length) throw new Error('No readable text was found in this source.');
  const prompt = await readFile(join(root, 'tools/lesson-gen/src/prompts/lesson.md'), 'utf8');
  const provider = new MockProvider(), parts = [];
  for (const [index, chunk] of chunks.entries()) {
    const lesson = await validatedReply(provider, prompt + '\n' + JSON.stringify(OUTPUT_SHAPE),
      JSON.stringify({ id: 'draft', number: index + 1, chunk }));
    parts.push({ chunk, lesson });
  }
  const lesson = assemble(material.file, parts);
  return traineeLessonSchema.parse({ ...lesson, status: 'draft' });
}
