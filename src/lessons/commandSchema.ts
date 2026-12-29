import { z } from 'zod';

export const commandExplainerSchema = z.object({
  command: z.string().min(1),
  whereToRun: z.string().optional(),
  whatItDoes: z.string(),
  parts: z.array(z.object({ part: z.string().min(1), meaning: z.string().nullable() })),
  expectedOutput: z.string().nullable().optional(),
  watchOut: z.string().optional(),
  sourceRef: z.string().min(1),
  needsTrainerReview: z.boolean().default(false)
}).transform(c => ({
  ...c, needsTrainerReview: c.needsTrainerReview || c.parts.some(p => p.meaning === null)
}));
export const commandExplainersSchema = z.array(commandExplainerSchema).optional();
export type CommandExplainer = z.infer<typeof commandExplainerSchema>;
