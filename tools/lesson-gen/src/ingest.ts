import { readdir, readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { PDFParse } from 'pdf-parse';
import type { Material } from './types';

export async function readPdf(path: string, file: string): Promise<Material> {
  const parser = new PDFParse({ data: await readFile(path) });
  try {
    const result = await parser.getText();
    return { file, pages: result.pages.map(p => ({ number: p.num, text: p.text.trim() })) };
  } finally {
    await parser.destroy();
  }
}

export async function listPdfs(directory: string, only?: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = entries.filter(e => e.isFile() && extname(e.name).toLowerCase() === '.pdf')
    .map(e => e.name).sort();
  if (only !== undefined && !files.includes(only)) throw new Error('The requested PDF was not found in materials/.');
  return only === undefined ? files : [only];
}

export async function ingest(directory: string, only?: string): Promise<Material[]> {
  const files = await listPdfs(directory, only);
  const materials: Material[] = [];
  for (const file of files) {
    try { materials.push(await readPdf(join(directory, file), file)); }
    catch { throw new Error('A PDF could not be read. Check the files in materials/.'); }
  }
  return materials;
}
