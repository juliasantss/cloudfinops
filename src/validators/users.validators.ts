import { z } from 'zod';
export const alterarPapelSchema = z.object({
  role: z.enum(['ADMIN', 'ANALYST', 'VIEWER']),
}).strict();
