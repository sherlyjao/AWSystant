import { describe, expect, it } from 'vitest';

const deck = require('../media/deck.js') as {
  sectionContext: (lesson: object, section: object) => string[];
  buildDeck: (lesson: object, section: object) => { type: string }[];
  move: (index: number, delta: number, length: number) => number;
  remember: (state: object, lesson: string, section: string, index: number, length: number) => object;
  resume: (state: object, lesson: string, section: string, length: number) => number;
};

describe('card flow', () => {
  it('builds cards in learning order', () => {
    const cards = deck.buildDeck({ objectives: [] }, {
      notes: ['A note'], keyTerms: [{ term: 'A' }], visuals: [{ type: 'mermaid' }], commandExplainers: [{ command: 'git status' }],
      activities: [{}], quickChecks: [{}]
    });
    expect(cards.map(c => c.type)).toEqual(['intro', 'command', 'terms', 'visual', 'activity', 'quiz', 'ask', 'complete']);
  });
  it('keeps unique background without adding repetitive note cards', () => {
    expect(deck.sectionContext({ objectives: [] }, { title: 'Review status',
      commandExplainers: [{ whatItDoes: 'Shows the repository status.' }],
      notes: ['Shows the repository status.', 'The folder can contain several files.', 'The folder can contain several files.'] }))
      .toEqual(['The folder can contain several files.']);
  });
  it('keeps navigation inside the deck', () => {
    expect(deck.move(0, -1, 4)).toBe(0);
    expect(deck.move(3, 1, 4)).toBe(3);
    expect(deck.move(1, 1, 4)).toBe(2);
  });
  it('remembers each section independently and clamps old positions', () => {
    const state = deck.remember({}, 'one', 'a', 3, 5);
    expect(deck.resume(state, 'one', 'a', 2)).toBe(1);
    expect(deck.resume(state, 'one', 'b', 5)).toBe(0);
  });
});
