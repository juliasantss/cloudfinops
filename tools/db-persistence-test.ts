/**
 * Teste SEGURO de persistência: cria registros temporários e limpa depois.
 * Exige banco local: npx tsx tools/db-persistence-test.ts
 * Não altera as tabelas do back-end, nem o estado de negócios do projeto.
 */
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { Prisma, PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
let falhas = 0;
function garantir(cond: boolean, msg: string) {
  console.log(`${cond ? 'PASSOU' : 'FALHOU'} | ${msg}`);
  if (!cond) falhas++;
}
async function main() {
  const accountId = `teste-db-${randomUUID()}`;
  const id = randomUUID();
  try {
    await prisma.cloudAccount.create({
      data: { id, accountId, provider: 'AWS', name: 'Teste removível', environment: 'DEV' },
    });
    // Teste 1: P2002 - violação da unicidade de (provider, accountId).
    let codigo1 = '';
    try {
      await prisma.cloudAccount.create({
        data: { accountId, provider: 'AWS', name: 'Duplicata', environment: 'DEV' },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError) codigo1 = e.code;
    }
    garantir(codigo1 === 'P2002', `unicidade de conta bloqueada (esperado P2002, recebido ${codigo1 || 'nenhum'})`);

    // Teste 2: P2003 - FK de conta inexistente em Charge.
    let codigo2 = '';
    try {
      await prisma.charge.create({
        data: {
          month: '2026-09', provider: 'AWS', serviceName: 'Teste', serviceCategory: 'Compute',
          regionId: 'us-east-1', billedCost: new Prisma.Decimal(1),
          effectiveCost: new Prisma.Decimal(1), cloudAccountId: randomUUID(),
        },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError) codigo2 = e.code;
    }
    garantir(codigo2 === 'P2003', `FK bloqueada (esperado P2003, recebido ${codigo2 || 'nenhum'})`);

    // Teste 3: prova de rollback automático em transação.
    const key = `__teste_rollback_${randomUUID()}`;
    try {
      await prisma.$transaction(async (tx) => {
        await tx.tagPolicy.create({
          data: { key, purpose: 'Teste transitório', allowedValues: ['dev'], required: false },
        });
        throw new Error('ROLLBACK_INTENCIONAL');
      });
    } catch (e) {
      if (!(e instanceof Error && e.message === 'ROLLBACK_INTENCIONAL')) throw e;
    }
    const criada = await prisma.tagPolicy.count({ where: { key } });
    garantir(criada === 0, 'rollback da transação removeu a política criada');
  } finally {
    await prisma.cloudAccount.deleteMany({ where: { id } });
  }
  if (falhas) throw new Error(`${falhas} teste(s) não passou/passaram`);
  console.log('3 verificações de persistência concluídas. Registros temporários removidos.');
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
