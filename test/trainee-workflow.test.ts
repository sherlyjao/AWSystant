import { describe, expect, it } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { loadTraineeLessons } from '../src/lessons/traineeLoader';
import { documentationComment, evaluateActivity } from '../src/lessons/taskTools';
import { emptyProgress, recordActivityCheck, recordAnswer } from '../src/state/progress';
import { activityAvailable, activitiesOf, isComplete, lessonRows, questionsOf, quizPassed } from '../src/state/workflow';
import { readDrafts, saveDraft, publishDraft, updateSchedule, writeProgress, readProgress, trainerRows } from '../src/trainer/sharedFolder';
import { isPanelMessage } from '../src/panel/messages';

const samples = () => loadTraineeLessons(resolve('samples/lessons'));
describe('trainee workflow', () => {
  it('unlocks lessons after both the quiz and activities are complete', async () => {
    const lessons = await samples(), lesson = lessons[0];
    expect(lessonRows(lessons, {}, true).map(l => l.status)).toEqual(['available', 'locked', 'locked', 'locked']);
    expect(lessonRows(lessons, {}, false).every(l => l.status === 'available')).toBe(true);
    let p = emptyProgress();
    for (const a of activitiesOf(lesson)) p = recordActivityCheck(p, a, true);
    expect(isComplete(lesson, p)).toBe(false);
    for (const q of questionsOf(lesson)) p = recordAnswer(p, q.id, q.answerIndex);
    expect(isComplete(lesson, p)).toBe(true);
    expect(lessonRows(lessons, { [lesson.id]: p }, true).map(l => l.status)).toEqual(['complete', 'available', 'locked', 'locked']);
    expect(lessonRows([{ ...lesson, scheduled: false }, lessons[1]], {}, true)).toHaveLength(1);
  });
  it('records retries and gates activities in order', async () => {
    const [lesson] = await samples(), [first, second] = activitiesOf(lesson), q = questionsOf(lesson)[0];
    let p = recordAnswer(emptyProgress(), q.id, (q.answerIndex + 1) % q.options.length);
    expect(quizPassed(lesson, p)).toBe(false);
    p = recordAnswer(p, q.id, q.answerIndex);
    expect(p.quizAttempts?.[q.id]).toBe(2);
    expect(quizPassed(lesson, p)).toBe(true);
    expect(activityAvailable(lesson, p, second.id)).toBe(false);
    p = recordActivityCheck(p, first, false);
    p = recordActivityCheck(p, first, true);
    expect(p.activities[first.id].attempts).toBe(2);
    expect(activityAvailable(lesson, p, second.id)).toBe(true);
  });
  it('keeps manual tasks pending while allowing the next task to open', async () => {
    const exercise = (await samples()).find(l => l.kind === 'exercise')!;
    const [first, second] = activitiesOf(exercise), p = emptyProgress();
    expect(recordActivityCheck(p, first, true)).toEqual(p);
    expect(activityAvailable(exercise, p, second.id)).toBe(true);
    expect(isComplete(exercise, p)).toBe(false);
  });
  it('checks the sample code and makes a copyable comment', async () => {
    const [lesson] = await samples(), task = activitiesOf(lesson)[0];
    expect(evaluateActivity(task, 'export function greet(name) { return ""; }').status).toBe('needs_work');
    expect(evaluateActivity(task, "export function greet(name) { return 'Hello, ' + name; }").status).toBe('pass');
    expect(documentationComment(task.documentation!)).toContain('@param name');
    expect(isPanelMessage({ type: 'help', lessonId: 'a', activityId: 'b' })).toBe(true);
  });
});

describe('shared trainer folder', () => {
  it('saves drafts, publishes, schedules and aggregates progress files', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'awsystant-test-'));
    try {
      const [lesson] = await samples();
      const drafts = join(folder, 'drafts'), published = join(folder, 'published'), progress = join(folder, 'progress');
      const draft = await saveDraft(drafts, lesson);
      expect((await readDrafts(drafts))[0].status).toBe('draft');
      const publishedLesson = await publishDraft(published, draft);
      expect(publishedLesson.status).toBe('published');
      await updateSchedule(published, publishedLesson, '2027-01-15', false);
      expect((await loadTraineeLessons(published))[0]).toMatchObject({ dueDate: '2027-01-15', scheduled: false });
      const p = recordAnswer(emptyProgress(), questionsOf(lesson)[0].id, 0);
      await writeProgress(progress, 'Sample Trainee', { [lesson.id]: p }, [lesson]);
      await writeFile(join(progress, 'awsystant-progress-incomplete.json'), '{');
      const records = await readProgress(progress);
      expect(records).toHaveLength(1);
      expect(trainerRows(records, [lesson])[0]).toMatchObject({ traineeName: 'Sample Trainee', quizAttempts: 1 });
    } finally { await rm(folder, { recursive: true, force: true }); }
  });
});
