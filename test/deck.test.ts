import { describe, expect, it } from 'vitest';

const deck = require('../media/deck.js') as {
  buildNotesDeck: (lesson: object) => { type: string }[];
  sectionContext: (lesson: object, section: object) => string[];
  quizFeedback: (question: object, selected: number) => { correct: boolean; explanation: string; answer: string };
  move: (index: number, delta: number, length: number) => number;
};

describe('card flow', () => {
  it('keeps quiz and activities out of the notes deck', () => {
    const cards = deck.buildNotesDeck({ objectives: [], sections: [{
      id: 's', title: 'Practice', notes: ['A short idea.'], commandExplainers: [{ command: 'demo' }],
      keyTerms: [{ term: 'A' }], visuals: [{ type: 'mermaid' }], activities: [{}], quickChecks: [{}]
    }] });
    expect(cards.map(c => c.type)).toEqual(['intro', 'note', 'command', 'terms', 'visual']);
  });
  it('does not repeat command explanations in notes', () => {
    expect(deck.sectionContext({ objectives: [] }, { title: 'Review status',
      commandExplainers: [{ whatItDoes: 'Shows the repository status.' }],
      notes: ['Shows the repository status.', 'The folder can contain several files.', 'The folder can contain several files.'] }))
      .toEqual(['The folder can contain several files.']);
  });
  it('explains the selected wrong option and identifies the correct answer', () => {
    const q = { options: ['A', 'B'], answerIndex: 0, explanation: 'A is correct.',
      optionExplanations: ['A is correct.', 'B describes a different step.'] };
    expect(deck.quizFeedback(q, 1)).toEqual({ correct: false, explanation: 'B describes a different step.', answer: 'A' });
    expect(deck.quizFeedback(q, 0).correct).toBe(true);
  });
  it('keeps navigation inside the deck', () => {
    expect(deck.move(0, -1, 4)).toBe(0);
    expect(deck.move(3, 1, 4)).toBe(3);
    expect(deck.move(1, 1, 4)).toBe(2);
  });
});
