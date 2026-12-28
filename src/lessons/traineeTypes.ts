import { z } from 'zod';

const visual = z.object({
  id: z.string(), type: z.enum(['mermaid', 'steps', 'table']),
  title: z.string(), caption: z.string(), mermaid: z.string().optional(),
  steps: z.array(z.object({ label: z.string(), detail: z.string() })).optional(),
  table: z.object({ headers: z.array(z.string()), rows: z.array(z.array(z.string())) }).optional()
});
const activity = z.object({
  id: z.string(), number: z.number().int().positive(), title: z.string(),
  instructions: z.string(), commands: z.array(z.string()), expectedOutput: z.string().nullable(),
  verification: z.object({
    type: z.enum(['git-state', 'output', 'file', 'manual']),
    commands: z.array(z.string()), expect: z.string()
  }),
  hint: z.string(), needsTrainerReview: z.boolean(), sourceRef: z.string()
});
export const traineeLessonSchema = z.object({
  id: z.string(), title: z.string(), source: z.object({ file: z.string(), pages: z.string() }),
  objectives: z.array(z.string()),
  sections: z.array(z.object({
    id: z.string(), number: z.number().int().positive(), title: z.string(),
    pageRef: z.string(), sourceRef: z.string(), notes: z.array(z.string()),
    keyTerms: z.array(z.object({ term: z.string(), meaning: z.string() })),
    visuals: z.array(visual), activities: z.array(activity),
    quickChecks: z.array(z.object({
      id: z.string(), question: z.string(), options: z.array(z.string()).min(2),
      answerIndex: z.number().int().nonnegative(), explanation: z.string()
    }).refine(q => q.answerIndex < q.options.length))
  })).min(1)
});
export type TraineeLesson = z.infer<typeof traineeLessonSchema>;
export type Section = TraineeLesson['sections'][number];
export type Activity = Section['activities'][number];
