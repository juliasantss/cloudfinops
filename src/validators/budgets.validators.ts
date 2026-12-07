/**
 * Validação dos orçamentos.
 */
import { z } from 'zod';
import { mesSchema, paginacaoSchema, ordenacaoSchema } from './common.validators.js';

const escopo = z.enum(['PROVIDER', 'ENVIRONMENT', 'SUB_ACCOUNT', 'SERVICE_CATEGORY']);

export const criarBudgetSchema = z.object({
  name: z.string().min(3, 'O nome precisa de ao menos 3 caracteres.').max(120).trim(),
  scopeType: escopo,
  scopeValue: z.string().min(1, 'Informe o escopo.').max(120),
  period: mesSchema,
  // Teto alto mas finito: protege contra erro de digitação que viraria
  // um orçamento de bilhões e quebraria os gráficos.
  amount: z.coerce
    .number()
    .positive('O limite precisa ser maior que zero.')
    .max(100_000_000, 'Limite acima do permitido.'),
  alertThresholdPct: z.coerce.number().int().min(1).max(200).default(80),
});

/** PUT substitui o registro inteiro, então repete o esquema de criação. */
export const substituirBudgetSchema = criarBudgetSchema;

/**
 * PATCH altera parte do registro.
 *
 * `.partial()` torna tudo opcional; `.refine` impede corpo vazio, que
 * seria uma requisição sem efeito respondendo 200.
 */
export const atualizarBudgetSchema = criarBudgetSchema
  .partial()
  .refine((d) => Object.keys(d).length > 0, 'Informe ao menos um campo para alterar.');

export const listarBudgetsSchema = paginacaoSchema.merge(ordenacaoSchema).extend({
  period: mesSchema.optional(),
  scopeType: escopo.optional(),
});
