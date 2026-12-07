/**
 * Esquemas de validação das rotas de autenticação.
 *
 * Separados dos controllers para que o mesmo esquema possa ser
 * reaproveitado em teste, e para que a regra de formato tenha um lugar só.
 */
import { z } from 'zod';

/**
 * Regra de senha.
 *
 * Oito caracteres com letra e número é o piso. Exigir símbolo e trocas
 * frequentes leva a senhas anotadas em papel — orientação do próprio NIST,
 * que recomenda priorizar comprimento sobre complexidade.
 *
 * O teto de 72 é o limite do bcrypt: o que passa disso é truncado em
 * silêncio, e duas senhas longas diferentes virariam o mesmo hash.
 */
const senha = z
  .string()
  .min(8, 'A senha precisa de ao menos 8 caracteres.')
  .max(72, 'A senha pode ter no máximo 72 caracteres.')
  .regex(/[a-zA-Z]/, 'A senha precisa conter ao menos uma letra.')
  .regex(/[0-9]/, 'A senha precisa conter ao menos um número.');

const email = z
  .string()
  .min(1, 'Informe o e-mail.')
  .email('Formato de e-mail inválido.')
  .toLowerCase()
  .trim();

export const registerSchema = z.object({
  name: z.string().min(3, 'O nome precisa de ao menos 3 caracteres.').max(120).trim(),
  email,
  password: senha,
  jobTitle: z.string().max(120).trim().optional(),
  team: z.string().max(60).trim().optional(),
});

export const loginSchema = z.object({
  email,
  // Sem regra de formato no login: a senha já está cadastrada, e recusar
  // por formato revelaria qual é a política de senha vigente.
  password: z.string().min(1, 'Informe a senha.'),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(1, 'Informe o refresh token.'),
});

export const updateProfileSchema = z.object({
  profile: z.enum(['EXECUTIVE', 'FINOPS', 'ENGINEERING']),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
