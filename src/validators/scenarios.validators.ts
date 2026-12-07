/**
 * Validação dos cenários do simulador.
 */
import { z } from 'zod';
import { providerSchema } from './common.validators.js';

export const criarScenarioSchema = z.object({
  name: z.string().min(3, 'Dê um nome ao cenário.').max(120).trim(),
  family: z.string().min(1).max(60),
  description: z.string().min(1).max(200),
  quantity: z.coerce.number().int().positive().max(100_000),
  hours: z.coerce.number().int().positive().max(744), // 31 dias × 24 h
  unit: z.string().min(1).max(30),
  cheapestProvider: providerSchema,
  cheapestRegion: z.string().min(1).max(60),
  monthlyCost: z.coerce.number().nonnegative(),
  spread: z.coerce.number().nonnegative(),
});
