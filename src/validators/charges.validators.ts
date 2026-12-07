/**
 * Validação das consultas de custo.
 */
import { z } from 'zod';
import {
  paginacaoSchema,
  ordenacaoEntre,
  providerSchema,
  mesSchema,
} from './common.validators.js';

/** Mesma lista do serviço, para o erro sair na validação e não em silêncio. */
const CAMPOS_CHARGES = [
  'month',
  'provider',
  'serviceName',
  'serviceCategory',
  'billedCost',
  'effectiveCost',
] as const;

export const listarChargesSchema = paginacaoSchema
  .merge(ordenacaoEntre(CAMPOS_CHARGES))
  .extend({
    month: mesSchema.optional(),
    provider: providerSchema.optional(),
    serviceCategory: z.string().max(60).optional(),
    environment: z.enum(['PROD', 'STAGING', 'DEV']).optional(),
  });

export const serieDiariaSchema = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  provider: providerSchema.optional(),
});

export const resumoSchema = z.object({
  month: mesSchema.optional(),
});
