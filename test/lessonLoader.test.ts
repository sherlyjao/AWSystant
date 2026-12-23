import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseLesson } from '../src/lessons/lessonLoader';

describe('lesson loading', () => {
  it('loads the sample', () => {
    const lesson = parseLesson(readFileSync('samples/sample-lesson.json', 'utf8'));
    expect(lesson.steps).toHaveLength(4);
  });
  it('rejects invalid lessons', () => {
    expect(() => parseLesson('{"title":"Bad","steps":[]}')).toThrow();
    expect(() => parseLesson('{')).toThrow();
  });
});
