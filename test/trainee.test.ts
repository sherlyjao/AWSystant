import { describe, expect, it, vi } from 'vitest';
import { resolve } from 'node:path';
import { loadTraineeLessons } from '../src/lessons/traineeLoader';
import { completeJson } from '../src/ai/completeJson';
import { MockProvider } from '../src/ai/MockProvider';
import { emptyProgress, recordActivityCheck, sectionStatus, stats, progressSnapshot } from '../src/state/progress';
import { isPanelMessage } from '../src/panel/messages';
import { z } from 'zod';

describe('trainee lessons', () => {
  it('loads the sample lessons and tracks progress', async () => {
    const lessons = await loadTraineeLessons(resolve('samples/lessons'));
    expect(lessons.map(l => l.title)).toEqual(['JavaScript greeting practice', 'Store a value', 'Format a message', 'Practice exercise']);
    const lesson = lessons.find(l => l.id === 'practice-exercise')!;
    const section = lesson.sections[0];
    const p = recordActivityCheck(emptyProgress(), section.activities[0], true);
    expect(sectionStatus(section, p)).toBe('not started');
    expect(stats(lesson, p).passed).toBe(0);
    expect(stats(lesson, p).pendingTrainerReview).toHaveLength(2);
    expect(progressSnapshot(lessons, {})[lesson.id].pendingTrainerReview).toHaveLength(2);
  });
  it('validates messages', () => {
    expect(isPanelMessage({ type: 'ready' })).toBe(true);
    expect(isPanelMessage({ type: 'manual', lessonId: 'a', activityId: 'b' })).toBe(false);
    expect(isPanelMessage({ type: 'answer', index: '0' })).toBe(false);
  });
});

describe('mock replies', () => {
  const schema = z.object({ answer: z.string() });
  it('answers a trainee question using the section command explanation', async () => {
    const answer = await completeJson(new MockProvider(), { kind: 'ask', question: 'What does git status do?',
      commands: [{ command: 'git status', whatItDoes: 'Shows the practice repository status.' }] }, schema);
    expect(answer.answer).toBe('Shows the practice repository status.');
  });
  it('retries malformed JSON once', async () => {
    const complete = vi.fn().mockResolvedValueOnce('{').mockResolvedValueOnce('{"answer":"ok"}');
    expect(await completeJson({ complete }, {}, schema)).toEqual({ answer: 'ok' });
    expect(complete).toHaveBeenCalledTimes(2);
  });
  it('reports invalid JSON and errors', async () => {
    await expect(completeJson(new MockProvider('invalidJson'), {}, schema)).rejects.toThrow('unreadable');
    await expect(completeJson(new MockProvider('error'), {}, schema)).rejects.toThrow('unavailable');
  });
  it('supports forced results', async () => {
    const request = { system: '', user: JSON.stringify({ kind: 'check', passed: false }), json: true };
    expect(JSON.parse(await new MockProvider('alwaysPass').complete(request)).status).toBe('pass');
    expect(JSON.parse(await new MockProvider('alwaysFail').complete(request)).status).toBe('needs_work');
  });
  it('can simulate a slow response', async () => {
    vi.useFakeTimers();
    try {
      const response = new MockProvider('slow').complete({ system: '', user: '{"kind":"ask"}', json: true });
      await vi.advanceTimersByTimeAsync(3000);
      expect(JSON.parse(await response).answer).toBeTruthy();
    } finally { vi.useRealTimers(); }
  });
});

it('keeps manual activities pending even when older progress marked them passed', async () => {
  const lesson = (await loadTraineeLessons(resolve('samples/lessons'))).find(l => l.id === 'practice-exercise')!;
  const activity = lesson.sections[0].activities[0];
  const legacy = { activities: { [activity.id]: { status: 'pass' as const, attempts: 1 } }, answers: {} };
  expect(recordActivityCheck(emptyProgress(), activity, true)).toEqual(emptyProgress());
  expect(stats(lesson, legacy).passed).toBe(0);
  const snapshot = progressSnapshot([lesson], { [lesson.id]: legacy })[lesson.id];
  expect(snapshot.activities[activity.id]).toBeUndefined();
  expect(snapshot.pendingTrainerReview?.[0].status).toBe('pending trainer review');
});
