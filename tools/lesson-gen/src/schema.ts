import { z } from 'zod';
import { isAllowedCommand } from './commands';

import { visualsSchema } from '../../../src/lessons/visualSchema';
import { commandExplainersSchema } from '../../../src/lessons/commandSchema';

const activity = z.object({
  id: z.string().min(1), number: z.number().int().positive(), title: z.string(),
  instructions: z.string(), commands: z.array(z.string()), commandExplainers: commandExplainersSchema, expectedOutput: z.string().nullable(),
  verification: z.object({
    type: z.enum(['git-state', 'output', 'file', 'manual']),
    commands: z.array(z.string().refine(isAllowedCommand, 'Unsupported verification command')),
    expect: z.string()
  }),
  hint: z.string(), needsTrainerReview: z.boolean(), sourceRef: z.string().min(1)
}).refine(a => a.expectedOutput !== null ||
  (a.verification.type === 'manual' && a.needsTrainerReview), 'Missing output requires manual review')
  .refine(a => a.verification.type !== 'git-state' || a.verification.commands.length > 0,
    'Git state needs verification commands');

const quickCheck = z.object({
  id: z.string(), question: z.string(), options: z.array(z.string()).min(2),
  answerIndex: z.number().int().nonnegative(), explanation: z.string(), optionExplanations: z.array(z.string()).optional()
}).refine(q => q.answerIndex < q.options.length && (!q.optionExplanations || q.optionExplanations.length === q.options.length), 'Invalid answer options');

export const lessonSchema = z.object({
  kind: z.literal('lesson').default('lesson'),
  status: z.enum(['draft', 'published']).optional(), dueDate: z.string().optional(), description: z.string().optional(),
  id: z.string().min(1), title: z.string().min(1),
  source: z.object({ file: z.string().min(1), pages: z.string().min(1) }),
  objectives: z.array(z.string()),
  sections: z.array(z.object({
    id: z.string().min(1), number: z.number().int().positive(), title: z.string(),
    pageRef: z.string().min(1), sourceRef: z.string().min(1), notes: z.array(z.string()),
    keyTerms: z.array(z.object({ term: z.string(), meaning: z.string() })),
    visuals: visualsSchema, commandExplainers: commandExplainersSchema, activities: z.array(activity), quickChecks: z.array(quickCheck)
  })).min(1)
});
