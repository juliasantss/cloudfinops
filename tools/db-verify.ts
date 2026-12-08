/** Verificação das entidades carregadas. npx tsx tools/db-verify.ts */
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';
const p = new PrismaClient();
const db = JSON.parse(readFileSync('api/db.json', 'utf8'));
async function main() {
  const [accounts, charges, resources, tags, policies, budgets, anomalies, recs, prices] = await Promise.all([
    p.cloudAccount.count(), p.charge.count(), p.resource.count(), p.resourceTag.count(),
    p.tagPolicy.count(), p.budget.count(), p.anomaly.count(),
    p.recommendation.count(), p.priceCatalogItem.count(),
  ]);
  const contasFonte = new Set([...db.charges, ...db.resources].map((x: { provider: string; subAccountId: string }) => `${x.provider}:${x.subAccountId}`)).size;
  const tagsFonte = db.resources.reduce((total: number, r: { tags?: Record<string, string> }) =>
    total + Object.values(r.tags ?? {}).filter(v => v != null && v !== '').length, 0);
  const linhas = [
    ['Contas', accounts, contasFonte],
    ['Cobranças', charges, db.charges.length],
    ['Recursos', resources, db.resources.length],
    ['Tags de recurso', tags, tagsFonte],
    ['Políticas de tags', policies, db.tagPolicies.length],
    ['Orçamentos', budgets, db.budgets.length],
    ['Anomalias', anomalies, db.anomalies.length],
    ['Recomendações', recs, db.recommendations.length],
    ['Itens de preço', prices, db.priceCatalog.length],
  ] as const;
  console.table(linhas.map(([tabela, atual, minimo]) => ({ tabela, atual, minimo, ok: atual >= minimo })));
  if (linhas.some(([, atual, minimo]) => atual < minimo)) throw new Error('Há menos dados no banco do que no JSON');
  const [todasContas, chavesCob, chavesRec] = await Promise.all([
    p.cloudAccount.findMany({ select: { id: true } }),
    p.charge.findMany({ select: { cloudAccountId: true } }),
    p.resource.findMany({ select: { cloudAccountId: true } }),
  ]);
  const ids = new Set(todasContas.map((x) => x.id));
  if (chavesCob.some(x => !ids.has(x.cloudAccountId)) ||
      chavesRec.some(x => !ids.has(x.cloudAccountId))) {
    throw new Error('Registro sem conta de nuvem (integridade referencial)');
  }
  console.log('Verificação de volume e integridade concluída.');
  console.log('Se não houver dados extras criados pela API, os contadores devem ser EXATAMENTE iguais.');
  console.log('Rode npm run db:seed novamente e repita este teste para comprovar idempotência.');
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => p.$disconnect());
