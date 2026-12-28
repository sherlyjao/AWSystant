import type { Chunk, Material } from './types';

export function splitMaterial(material: Material, maxWords = 2800): Chunk[] {
  if (maxWords < 1) throw new Error('Chunk size must be positive.');
  const chunks: Chunk[] = [];
  let lines: string[] = [];
  let pages: number[] = [];
  let words = 0;
  let title = '';
  const flush = () => {
    if (lines.length) chunks.push({ file: material.file, pages, text: lines.join('\n'), title });
    lines = []; pages = []; words = 0; title = '';
  };
  for (const page of material.pages) {
    const rows = page.text.split(/\n/).map(s => s.trim()).filter(Boolean);
    // Short opening lines often identify a slide or section heading.
    const heading = rows[0] && rows[0].length < 90 && !/[.!?;]$/.test(rows[0]);
    if (heading && lines.length && rows[0] !== title) flush();
    for (const row of rows) {
      // Explicit section labels and hierarchical numbers can also occur within a page.
      const sectionHeading = /^(?:section|chapter|lesson|part)\s+\d+\b|^\d+(?:\.\d+)+\s+\S/i.test(row);
      if (sectionHeading && lines.length && row !== title) flush();
      const tokens = row.split(/\s+/);
      for (let offset = 0; offset < tokens.length; offset += maxWords) {
        const part = tokens.slice(offset, offset + maxWords);
        if (words + part.length > maxWords) flush();
        if (!title) title = part.join(' ').slice(0, 100);
        lines.push(part.join(' '));
        if (!pages.includes(page.number)) pages.push(page.number);
        words += part.length;
      }
    }
  }
  flush();
  return chunks;
}

export function pageRef(pages: number[]): string {
  return pages.length === 1 ? String(pages[0]) : pages.join(', ');
}
