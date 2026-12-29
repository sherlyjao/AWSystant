import { describe, expect, it } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateExercise, writeExercises } from '../tools/lesson-gen/src/exercise';
import { MockProvider } from '../tools/lesson-gen/src/providers';
import { loadExercises } from '../src/lessons/exerciseLoader';

describe('exercise drafts', () => {
  it('generates and loads invented tasks in order', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'awsystant-test-'));
    try {
      const exercise = await generateExercise(new MockProvider(), {
        file: 'toy.pdf', pages: [1], title: 'Toy',
        text: '1. Make a blue tile.\n2. Label the tile.'
      }, 1, 'toy', 'Exercise', join(dir, 'cache'), 'mock', 'mock');
      expect(exercise.kind).toBe('exercise');
      expect(exercise.tasks.map(t => t.number)).toEqual([1, 2]);
      expect(exercise.tasks.every(t => t.needsTrainerReview)).toBe(true);
      await writeExercises(join(dir, 'exercises'), [exercise]);
      const views = await loadExercises(join(dir, 'exercises'));
      expect(views[0].kind).toBe('exercise');
      expect(views[0].sections[0].activities).toHaveLength(2);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });
});
