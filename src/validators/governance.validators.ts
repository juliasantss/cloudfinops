/**
 * Validação de governança e políticas de tag.
 */
import { z } from 'zod';
import { paginacaoSchema, ordenacaoSchema, providerSchema } from './common.validators.js';

export const listarResourcesSchema = paginacaoSchema.merge(ordenacaoSchema).extend({
  provider: providerSchema.optional(),
  // `coerce.boolean()` trataria "false" como true, porque string não vazia
  // é verdadeira em JavaScript. Por isso a comparação explícita.
  compliant: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  search: z.string().max(120).trim().optional(),
  missingTag: z.string().max(60).optional(),
});

export const criarTagPolicySchema = z.object({
  key: z
    .string()
    .min(2)
    .max(60)
    .regex(/^[A-Za-z][A-Za-z0-9]*$/, 'A chave deve ser alfanumérica e começar com letra.'),
  purpose: z.string().min(10, 'Descreva a finalidade da tag.').max(300),
  required: z.boolean().default(true),
  allowedValues: z
    .array(z.string().min(1).max(60))
    .min(1, 'Informe ao menos um valor aceito.')
    .max(50),
});

export const atualizarTagPolicySchema = criarTagPolicySchema
  .partial()
  .refine((d) => Object.keys(d).length > 0, 'Informe ao menos um campo para alterar.');
