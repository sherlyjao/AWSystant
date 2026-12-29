import { z } from 'zod';

import { visualsSchema } from './visualSchema';
import { commandExplainersSchema } from './commandSchema';

const activity = z.object({
  id: z.string(), number: z.number().int().positive(), title: z.string(),
  instructions: z.string(), commands: z.array(z.string()), commandExplainers: commandExplainersSchema, expectedOutput: z.string().nullable(),
  verification: z.object({
    type: z.enum(['git-state', 'output', 'file', 'manual']),
    commands: z.array(z.string()), expect: z.string()
  }),
  hint: z.string(), needsTrainerReview: z.boolean(), sourceRef: z.string()
});
export const traineeLessonSchema = z.object({
  kind: z.enum(['lesson', 'exercise']).optional(),
  prerequisites: z.array(z.string()).optional(), setup: z.array(z.string()).optional(),
  deliverables: z.array(z.string()).optional(),
  reflection: z.array(z.object({ question: z.string() })).optional(),
  criteria: z.record(z.array(z.string())).optional(),
  id: z.string(), title: z.string(), source: z.object({ file: z.string(), pages: z.string() }),
  objectives: z.array(z.string()),
  sections: z.array(z.object({
    id: z.string(), number: z.number().int().positive(), title: z.string(),
    pageRef: z.string(), sourceRef: z.string(), notes: z.array(z.string()),
    keyTerms: z.array(z.object({ term: z.string(), meaning: z.string() })),
    visuals: visualsSchema, commandExplainers: commandExplainersSchema, activities: z.array(activity),
    quickChecks: z.array(z.object({
      id: z.string(), question: z.string(), options: z.array(z.string()).min(2),
      answerIndex: z.number().int().nonnegative(), explanation: z.string()
    }).refine(q => q.answerIndex < q.options.length))
  })).min(1)
});
export type TraineeLesson = z.infer<typeof traineeLessonSchema>;
export type Section = TraineeLesson['sections'][number];
export type Activity = Section['activities'][number];
