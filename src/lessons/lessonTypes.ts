export interface LessonStep {
  id: string;
  number: number;
  title: string;
  instructions: string;
  expectedOutput: string;
}
export interface Lesson {
  title: string;
  steps: LessonStep[];
}
