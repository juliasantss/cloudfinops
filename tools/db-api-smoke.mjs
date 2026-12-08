/**
 * Smoke test de integração Express -> Prisma -> PostgreSQL.
 * Execução: node tools/db-api-smoke.mjs
 * Requer .env local e API iniciada em http://localhost:3000.
 * Somente leitura das entidades de negócio; realiza login para obter token.
 */
import 'dotenv/config';

const base = (process.env.API_BASE_URL ?? 'http://localhost:3000/api/v1').replace(/\/$/, '');

async function request(path, options = {}) {
  const res = await fetch(`${base}${path}`, options);
  const raw = await res.text();
  let body;
  try { body = raw ? JSON.parse(raw) : null; }
  catch { throw new Error(`${path}: resposta não é JSON (HTTP ${res.status})`); }
  if (!res.ok) {
    const message = body?.error?.message ?? body?.message ?? res.statusText;
    throw new Error(`${path}: HTTP ${res.status} — ${message}`);
  }
  return body;
}

const checks = [
  { name: 'Cobranças (resumo)', path: '/charges/summary', count: 225, pick: (d) => d.lineCount },
  { name: 'Orçamentos', path: '/budgets', count: 4, pick: (d) => d.meta?.total },
  { name: 'Anomalias', path: '/anomalies', count: 6, pick: (d) => d.meta?.total },
  { name: 'Recomendações', path: '/recommendations', count: 9, pick: (d) => d.meta?.total },
  { name: 'Recursos', path: '/resources', count: 180, pick: (d) => d.meta?.total },
  { name: 'Governança (total de recursos)', path: '/governance/compliance', count: 180, pick: (d) => d.overall?.total },
  { name: 'Políticas de tags', path: '/tag-policies', count: 3, pick: (d) => Array.isArray(d) ? d.length : undefined },
];

async function main() {
  if (!process.env.SEED_ADMIN_PASSWORD) {
    throw new Error('SEED_ADMIN_PASSWORD não está configurada no .env');
  }
  const email = process.env.SEED_ADMIN_EMAIL ?? 'admin@cloudfinops.local';
  const health = await request('/health');
  if (health?.status !== 'ok') throw new Error('Healthcheck não retornou status: ok');
  console.log('PASSOU | API /health');

  const login = await request('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: process.env.SEED_ADMIN_PASSWORD }),
  });
  if (!login?.accessToken) throw new Error('Login sem accessToken');
  console.log('PASSOU | Login autenticado');

  const headers = { Authorization: `Bearer ${login.accessToken}` };
  let passed = 0;
  let failed = 0;
  for (const c of checks) {
    try {
      const data = await request(c.path, { headers });
      const found = c.pick(data);
      if (!Number.isInteger(found)) throw new Error('Resposta sem contagem no formato esperado');
      if (found !== c.count) throw new Error(`Esperado ${c.count}; retornado ${found}`);
      console.log(`PASSOU | ${c.name}: ${found} registros`);
      passed++;
    } catch (error) {
      console.error(`FALHOU | ${c.name}: ${error.message}`);
      failed++;
    }
  }
  console.log(`\nResultado: ${passed}/${checks.length} consultas aprovadas.`);
  if (failed) process.exitCode = 1;
}

main().catch((error) => {
  console.error('FALHOU |', error.message);
  process.exitCode = 1;
});
