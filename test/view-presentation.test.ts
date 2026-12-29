import { describe, expect, it, vi } from 'vitest';
import { visualsSchema } from '../src/lessons/visualSchema';
import { commandExplainerSchema } from '../src/lessons/commandSchema';

const deck = require('../media/deck.js') as {
  inlineParts(text: string): { type: string; text: string }[];
  commandSegments(command: string, parts: { part: string }[]): { text: string; part: number }[];
  readTheme(storage: Storage): string;
  writeTheme(storage: Storage, name: string): void;
  lightboxState(open?: boolean, scale?: number, x?: number, y?: number): { open: boolean; scale: number; x: number; y: number };
};

describe('command presentation', () => {
  it('validates explanations and flags parts without a meaning', () => {
    const input = { command: 'git status', whatItDoes: 'Shows the state.', sourceRef: 'Practice 1',
      parts: [{ part: 'git', meaning: 'Runs Git.' }, { part: 'status', meaning: null }] };
    expect(commandExplainerSchema.parse(input).needsTrainerReview).toBe(true);
    expect(commandExplainerSchema.safeParse({ ...input, sourceRef: '' }).success).toBe(false);
    expect(commandExplainerSchema.safeParse({ ...input, parts: [{ part: 'git' }] }).success).toBe(false);
  });
  it('skips unsupported older visuals and keeps supported diagrams', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const result = visualsSchema.parse([
        { type: 'old-screen' }, { type: 'old-concept' },
        { id: 'flow', type: 'mermaid', title: 'Folders', caption: 'Practice', mermaid: 'flowchart TD\n A --> B' }
      ]);
      expect(result).toHaveLength(1);
      expect(result[0].type).toBe('mermaid');
      expect(warn).toHaveBeenCalledTimes(2);
    } finally { warn.mockRestore(); }
  });
  it('formats text and keeps command parts in their original order', () => {
    expect(deck.inlineParts('Use `demo.txt` and **review** git status.')).toEqual([
      { type: 'text', text: 'Use ' }, { type: 'code', text: 'demo.txt' },
      { type: 'text', text: ' and ' }, { type: 'bold', text: 'review' },
      { type: 'text', text: ' ' }, { type: 'code', text: 'git status' }, { type: 'text', text: '.' }
    ]);
    expect(deck.commandSegments('git commit -m "note"', [
      { part: 'git' }, { part: 'commit' }, { part: '-m' }, { part: '"note"' }
    ]).map(x => x.text).join('')).toBe('git commit -m "note"');
  });
  it('remembers the preview theme and bounds lightbox zoom', () => {
    const data = new Map<string, string>();
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } } as Storage;
    deck.writeTheme(storage, 'forest');
    expect(deck.readTheme(storage)).toBe('forest');
    for (const theme of ['aurora', 'pulse']) {
      deck.writeTheme(storage, theme);
      expect(deck.readTheme(storage)).toBe(theme);
    }
    expect(deck.lightboxState(true, 8, 2, 3)).toEqual({ open: true, scale: 4, x: 2, y: 3 });
    expect(deck.lightboxState(false).open).toBe(false);
  });
});
