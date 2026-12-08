/**
 * Ajuste pontual dos índices do schema EXISTENTE, sem substituir o modelo.
 * Execute uma vez após extrair o patch no repo: node tools/db-prepare-schema.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
const path = 'prisma/schema.prisma';
const original = readFileSync(path, 'utf8');
const trocas = [
  [
    '@@index([month, provider])',
    '@@index([month, provider, serviceCategory], map: "charges_month_provider_category_idx")',
  ],
  [
    '@@index([status])\n  @@index([severity])',
    '@@index([status, severity], map: "anomalies_status_severity_idx")\n  @@index([severity])',
  ],
];
let result = original;
for (const [antes, depois] of trocas) {
  if (result.includes(depois)) continue; // idempotente
  const ocorrencias = result.split(antes).length - 1;
  if (ocorrencias !== 1) {
    throw new Error(`Schema inesperado: esperado exatamente 1 ocorrência de ${JSON.stringify(antes)}; achado ${ocorrencias}. Nenhuma alteração aplicada.`);
  }
  result = result.replace(antes, depois);
}
if (result !== original) {
  writeFileSync(path, result);
  console.log('Índices do Prisma atualizados. Confira: git diff -- prisma/schema.prisma');
} else {
  console.log('Schema já contém os índices (nenhuma mudança).');
}
