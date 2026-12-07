/**
 * Validação compartilhada por anomalias e recomendações.
 *
 * As duas têm o mesmo ciclo de tratamento, então o esquema é um só.
 */
import { z } from 'zod';
import { paginacaoSchema, ordenacaoSchema, providerSchema } from './common.validators.js';

export const statusSchema = z.enum([
  'OPEN',
  'INVESTIGATING',
  'RESOLVED',
  'DISMISSED',
  'BLOCKED',
]);

export const severitySchema = z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']);

export const alterarStatusSchema = z.object({
  status: statusSchema,
});

export const atribuirSchema = z.object({
  // `null` desatribui. Sem essa opção, uma atribuição errada ficaria presa.
  assignedToId: z.string().uuid('Identificador de usuário inválido.').nullable(),
});

export const listarAnomaliasSchema = paginacaoSchema.merge(ordenacaoSchema).extend({
  status: statusSchema.optional(),
  severity: severitySchema.optional(),
  provider: providerSchema.optional(),
});

export const listarRecomendacoesSchema = paginacaoSchema.merge(ordenacaoSchema).extend({
  status: statusSchema.optional(),
  priority: severitySchema.optional(),
  provider: providerSchema.optional(),
});
