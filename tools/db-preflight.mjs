/**
 * Verifica as premissas do dataset sem Docker ou dependências npm.
 * node tools/db-preflight.mjs
 */
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const db = JSON.parse(readFileSync('api/db.json', 'utf8'));
const nomes = ['charges', 'resources', 'tagPolicies', 'budgets', 'anomalies', 'recommendations', 'priceCatalog'];
for (const nome of nomes) assert.ok(Array.isArray(db[nome]), `${nome} deve ser array`);
const unicos = (a, get) => new Set(a.map(get)).size === a.length;
const pairs = new Set([...db.charges, ...db.resources].map(x => `${x.provider}|${x.subAccountId}`));
assert.ok(unicos(db.charges, x => x.id), 'ID de cobrança duplicado');
assert.ok(unicos(db.resources, x => `${x.provider}:${x.resourceId}`), 'ID de recurso duplicado');
assert.ok(unicos(db.budgets, x => `${x.name}:${x.period}`), 'Orçamento duplicado');
assert.ok(unicos(db.priceCatalog, x => `${x.family}:${x.provider}:${x.regionId}`), 'SKU duplicado');
assert.ok(unicos(db.anomalies, x => x.id), 'Anomalia duplicada');
assert.ok(unicos(db.recommendations, x => x.id), 'Recomendação duplicada');
assert.ok(db.charges.every(x => x.subAccountId), 'Cobrança sem conta');
assert.ok(db.resources.every(x => x.subAccountId), 'Recurso sem conta');
for (const row of db.budgets) assert.ok(['provider','environment','subAccountId','serviceCategory'].includes(row.scopeType), 'Escopo desconhecido');
for (const row of [...db.anomalies,...db.recommendations]) assert.ok(['open','investigating','resolved','dismissed','blocked'].includes(row.status), 'Status desconhecido');
const enums = ['AWS', 'Microsoft Azure', 'Google Cloud'];
for (const row of [...db.charges,...db.resources,...db.anomalies,...db.recommendations,...db.priceCatalog]) {
  assert.ok(enums.includes(row.provider), `Provedor desconhecido: ${row.provider}`);
}
const envForAccount = new Map();
for (const row of [...db.charges,...db.resources]) {
  const key = `${row.provider}|${row.subAccountId}`;
  const env = row.environment || row.tags?.Environment;
  if (env) {
    const prev = envForAccount.get(key);
    assert.ok(!prev || prev === env, `Ambiente divergente para ${key}`);
    envForAccount.set(key, env);
  }
}
assert.equal(envForAccount.size,pairs.size,'Conta sem environment');
const countTags = db.resources.reduce((n,r) => n + Object.values(r.tags || {}).filter(v=>v!==null&&v!=='').length,0);
console.log('PRÉ-VALIDAÇÃO OK (sem conexão ao banco)');
console.table({contas:pairs.size,cobrancas:db.charges.length,recursos:db.resources.length,tags:countTags,politicas:db.tagPolicies.length,orcamentos:db.budgets.length,anomalias:db.anomalies.length,recomendacoes:db.recommendations.length,precos:db.priceCatalog.length});
