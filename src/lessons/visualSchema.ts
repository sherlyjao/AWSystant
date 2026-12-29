import { z } from 'zod';

export const visualSchema = z.object({
  id: z.string(), type: z.enum(['mermaid', 'steps', 'table']),
  title: z.string(), caption: z.string(), mermaid: z.string().optional(),
  steps: z.array(z.object({ label: z.string(), detail: z.string() })).optional(),
  table: z.object({ headers: z.array(z.string()), rows: z.array(z.array(z.string())) }).optional()
}).refine(v => v.type === 'mermaid' ? !!v.mermaid :
  v.type === 'steps' ? !!v.steps?.length : !!v.table?.headers.length, 'Missing visual content');

// Older files may contain visual types that the current view no longer displays.
export const visualsSchema = z.preprocess(value => {
  if (!Array.isArray(value)) return value;
  return value.filter(item => {
    if (item && typeof item === 'object' && typeof item.type === 'string' &&
        !['mermaid', 'steps', 'table'].includes(item.type)) {
      console.warn('Skipping unsupported visual type.');
      return false;
    }
    return true;
  });
}, z.array(visualSchema));
export type Visual = z.infer<typeof visualSchema>;
