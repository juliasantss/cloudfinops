/**
 * Esquemas compartilhados entre recursos.
 *
 * Paginação, ordenação e identificador aparecem em quase toda rota.
 * Centralizar garante que o limite máximo e o padrão sejam os mesmos
 * em todo lugar.
 */
import { z } from 'zod';

/** Limite de 100 por página: sem teto, `?pageSize=999999` derruba o servidor. */
export const paginacaoSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
});

export const ordenacaoSchema = z.object({
  sort: z.string().optional(),
  order: z.enum(['asc', 'desc']).default('desc'),
});

/**
 * Ordenação restrita a uma lista de campos.
 *
 * Com `ordenacaoSchema` puro, um `?sort=qualquerCoisa` passa pela
 * validação e o serviço cai no campo padrão sem avisar ninguém — o
 * cliente pede uma ordem, recebe outra e não fica sabendo. Aqui o
 * valor inválido vira 400 com a lista do que é aceito.
 *
 * A lista permitida no serviço continua existindo: ela é a defesa
 * contra uma rota futura que esqueça este esquema.
 */
export function ordenacaoEntre<T extends readonly [string, ...string[]]>(campos: T) {
  return z.object({
    sort: z.enum(campos).optional(),
    order: z.enum(['asc', 'desc']).default('desc'),
  });
}

export const idParamSchema = z.object({
  id: z.string().uuid('Identificador inválido.'),
});

export const providerSchema = z.enum(['AWS', 'AZURE', 'GCP']);
export const environmentSchema = z.enum(['PROD', 'STAGING', 'DEV']);

/** Mês no formato ISO curto: 2026-09 */
export const mesSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use o formato AAAA-MM.');

export const periodoSchema = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});
