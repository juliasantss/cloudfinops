/**
 * Instância única do Prisma Client.
 *
 * Um PrismaClient por processo. Criar um por requisição esgotaria o pool
 * de conexões do PostgreSQL em poucos acessos simultâneos.
 *
 * Em desenvolvimento, o watch do tsx recarrega os módulos e criaria uma
 * nova instância a cada mudança — por isso o client fica pendurado no
 * globalThis, que sobrevive ao recarregamento.
 */
import { PrismaClient } from '@prisma/client';
import { env, isProduction } from './env.js';

const globalComPrisma = globalThis as typeof globalThis & {
  __prisma?: PrismaClient;
};

export const prisma: PrismaClient =
  globalComPrisma.__prisma ??
  new PrismaClient({
    log: isProduction ? ['error'] : ['warn', 'error'],
    datasources: { db: { url: env.DATABASE_URL } },
  });

if (!isProduction) globalComPrisma.__prisma = prisma;

/** Verifica a conexão antes de o servidor começar a aceitar requisições. */
export async function conectarBanco(): Promise<boolean> {
  try {
    await prisma.$connect();
    return true;
  } catch (erro) {
    console.error('\nNão foi possível conectar ao banco de dados.');
    console.error(`  ${(erro as Error).message}\n`);
    console.error('Verifique se o PostgreSQL está em execução:');
    console.error('  npm run db:up\n');
    return false;
  }
}

export async function desconectarBanco(): Promise<void> {
  await prisma.$disconnect();
}
