/**
 * Carregamento e validação das variáveis de ambiente.
 *
 * Validar na inicialização é deliberado: um segredo ausente derruba o
 * servidor imediatamente, com mensagem clara. Sem isso, a falha apareceria
 * no primeiro login — em produção, no pior momento possível.
 *
 * Nenhum valor sensível tem padrão. Um JWT_SECRET com fallback silencioso
 * assinaria tokens com uma chave que qualquer pessoa conheceria.
 */
import 'dotenv/config';
import { z } from 'zod';

const esquema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL é obrigatória.'),

  // 32 caracteres é o mínimo razoável para uma chave HMAC-SHA256.
  JWT_SECRET: z.string().min(32, 'JWT_SECRET precisa de ao menos 32 caracteres.'),
  JWT_EXPIRES_IN: z.string().default('15m'),
  REFRESH_SECRET: z.string().min(32, 'REFRESH_SECRET precisa de ao menos 32 caracteres.'),
  REFRESH_EXPIRES_IN: z.string().default('7d'),

  BCRYPT_ROUNDS: z.coerce.number().int().min(8).max(15).default(10),

  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
  RATE_LIMIT_WINDOW_MIN: z.coerce.number().int().positive().default(15),
});

const resultado = esquema.safeParse(process.env);

if (!resultado.success) {
  const problemas = resultado.error.issues
    .map((i) => `  · ${i.path.join('.')}: ${i.message}`)
    .join('\n');

  console.error('\nConfiguração inválida. Verifique o arquivo .env:\n');
  console.error(problemas);
  console.error('\nUse .env.example como referência.\n');
  process.exit(1);
}

export const env = resultado.data;

/**
 * Os dois segredos precisam ser diferentes.
 *
 * Com o mesmo valor, um access token roubado seria aceito como refresh
 * token, e o atacante renovaria a sessão indefinidamente.
 */
if (env.JWT_SECRET === env.REFRESH_SECRET) {
  console.error('\nJWT_SECRET e REFRESH_SECRET precisam ser diferentes.\n');
  process.exit(1);
}

export const isProduction = env.NODE_ENV === 'production';
