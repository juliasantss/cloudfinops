/**
 * CloudFinOps - carga idempotente do dataset sintético FOCUS 1.4.
 * Executar com: npm run db:seed
 *
 * Usa as tabelas já definidas no schema da branch feat/backend-express.
 * Não altera a estrutura da API ou a lógica dos services.
 */
import 'dotenv/config';
import bcrypt from 'bcrypt';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  PrismaClient,
  Prisma,
  type Provider,
  type Environment,
  type ScopeType,
  type Severity,
  type WorkflowStatus,
  type Effort,
} from '@prisma/client';

const prisma = new PrismaClient();

type Item = Record<string, any>;
type Fonte = {
  charges: Item[];
  resources: Item[];
  tagPolicies: Item[];
  budgets: Item[];
  anomalies: Item[];
  recommendations: Item[];
  priceCatalog: Item[];
};

function uuidFixo(entidade: string, idOriginal: string): string {
  // UUID estável por registro: permite upsert mesmo nas tabelas sem unique natural.
  const bytes = createHash('sha256')
    .update(`CloudFinOps/FOCUS1.4/${entidade}/${idOriginal}`)
    .digest()
    .subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const h = bytes.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

function provedor(valor: unknown): Provider {
  switch (String(valor).trim().toLowerCase()) {
    case 'aws': return 'AWS';
    case 'microsoft azure':
    case 'azure': return 'AZURE';
    case 'google cloud':
    case 'gcp': return 'GCP';
    default: throw new Error(`Provedor desconhecido no JSON: ${String(valor)}`);
  }
}

function ambiente(valor: unknown): Environment | undefined {
  switch (String(valor ?? '').trim().toLowerCase()) {
    case 'prod':
    case 'producao':
    case 'produção': return 'PROD';
    case 'staging':
    case 'homologacao':
    case 'homologação': return 'STAGING';
    case 'dev':
    case 'desenvolvimento': return 'DEV';
    case '': return undefined;
    default: throw new Error(`Ambiente desconhecido no JSON: ${String(valor)}`);
  }
}

function severidade(valor: unknown): Severity {
  switch (String(valor ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()) {
    case 'critica':
    case 'critical': return 'CRITICAL';
    case 'alta':
    case 'high': return 'HIGH';
    case 'media':
    case 'medium': return 'MEDIUM';
    case 'baixa':
    case 'low': return 'LOW';
    default: throw new Error(`Gravidade desconhecida: ${String(valor)}`);
  }
}

function status(valor: unknown): WorkflowStatus {
  const v = String(valor ?? 'open').toUpperCase();
  if (v === 'OPEN' || v === 'INVESTIGATING' || v === 'RESOLVED' ||
      v === 'DISMISSED' || v === 'BLOCKED') return v;
  throw new Error(`Status desconhecido: ${String(valor)}`);
}

function esforco(valor: unknown): Effort {
  const v = String(valor ?? 'medium').toUpperCase();
  if (v === 'LOW' || v === 'MEDIUM' || v === 'HIGH') return v;
  throw new Error(`Esforço/risco desconhecido: ${String(valor)}`);
}

function escopo(valor: unknown): ScopeType {
  switch (valor) {
    case 'provider': return 'PROVIDER';
    case 'environment': return 'ENVIRONMENT';
    case 'subAccountId': return 'SUB_ACCOUNT';
    case 'serviceCategory': return 'SERVICE_CATEGORY';
    default: throw new Error(`Escopo desconhecido: ${String(valor)}`);
  }
}

function decimal(valor: unknown, campo: string): Prisma.Decimal {
  if (typeof valor !== 'number' && typeof valor !== 'string') {
    throw new Error(`${campo}: valor decimal ausente`);
  }
  const texto = String(valor);
  if (!Number.isFinite(Number(texto))) throw new Error(`${campo}: número inválido ${texto}`);
  return new Prisma.Decimal(texto);
}

function dataUtc(valor: unknown): Date {
  if (typeof valor !== 'string') throw new Error(`Data ausente: ${String(valor)}`);
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(valor) ? `${valor}T00:00:00.000Z` : valor);
  if (Number.isNaN(date.getTime())) throw new Error(`Data inválida: ${valor}`);
  return date;
}

function textoObrigatorio(valor: unknown, campo: string): string {
  const v = String(valor ?? '').trim();
  if (!v) throw new Error(`Campo obrigatório ausente: ${campo}`);
  return v;
}

async function main() {
  const senha = process.env.SEED_ADMIN_PASSWORD;
  if (!senha || senha.trim().length < 8) {
    throw new Error('Configure SEED_ADMIN_PASSWORD no .env (mínimo 8 caracteres).');
  }
  const email = process.env.SEED_ADMIN_EMAIL ?? 'admin@cloudfinops.local';
  const db = JSON.parse(readFileSync(resolve(process.cwd(), 'api/db.json'), 'utf8')) as Fonte;
  for (const campo of ['charges', 'resources', 'tagPolicies', 'budgets', 'anomalies',
    'recommendations', 'priceCatalog'] as const) {
    if (!Array.isArray(db[campo])) throw new Error(`Dataset inválido: ${campo} não é array`);
  }

  const admin = await prisma.user.upsert({
    where: { email },
    update: {}, // não sobrescrever senha ou papel alterados pelo administrador
    create: {
      name: 'Administrador',
      email,
      passwordHash: await bcrypt.hash(senha, 10),
      role: 'ADMIN',
      allowedProfiles: ['EXECUTIVE', 'FINOPS', 'ENGINEERING'],
      profile: 'FINOPS',
      team: 'plataforma',
      jobTitle: 'Administrador da plataforma',
    },
  });
  console.log(`Admin: ${admin.email}`);

  // 1. Políticas de governança (lidas pelo serviço de conformidade).
  for (const p of db.tagPolicies) {
    const key = textoObrigatorio(p.key, 'tagPolicies.key');
    await prisma.tagPolicy.upsert({
      where: { key },
      update: {}, // mantém eventual edição de política feita via API
      create: {
        id: uuidFixo('tagPolicy', String(p.id ?? key)),
        key,
        purpose: textoObrigatorio(p.purpose, 'tagPolicies.purpose'),
        required: Boolean(p.required),
        allowedValues: (p.allowedValues as unknown[]).map(String),
      },
    });
  }

  // 2. Contas: a API antiga NÃO tem coleção accounts; derivar das cobranças
  // e dos recursos. A conta deve existir antes da FK em Charge/Resource.
  type Conta = { provider: Provider; accountId: string; name: string; environment?: Environment };
  const contas = new Map<string, Conta>();
  function coletarConta(r: Item, deRecurso = false) {
    const provider = provedor(r.provider);
    const accountId = textoObrigatorio(r.subAccountId, 'subAccountId');
    const key = `${provider}:${accountId}`;
    const env = ambiente(r.environment ?? (deRecurso ? r.tags?.Environment : undefined));
    const name = String(r.subAccountName ?? accountId);
    const atual = contas.get(key);
    if (!atual) {
      contas.set(key, { provider, accountId, name, environment: env });
    } else {
      if (atual.environment && env && atual.environment !== env) {
        throw new Error(`Ambientes conflitantes para a conta ${key}`);
      }
      if (!atual.environment) atual.environment = env;
      if (atual.name === atual.accountId && name !== accountId) atual.name = name;
    }
  }
  db.charges.forEach((r) => coletarConta(r));
  db.resources.forEach((r) => coletarConta(r, true));
  const idsContas = new Map<string, string>();
  for (const [key, conta] of contas) {
    if (!conta.environment) throw new Error(`Conta ${key} sem environment; revise o dataset`);
    const registro = await prisma.cloudAccount.upsert({
      where: { provider_accountId: { provider: conta.provider, accountId: conta.accountId } },
      update: {},
      create: {
        id: uuidFixo('account', key),
        provider: conta.provider,
        accountId: conta.accountId,
        name: conta.name,
        environment: conta.environment,
      },
    });
    idsContas.set(key, registro.id);
  }

  // 3. Cobranças, consumidas por dashboard, custos, orçamentos e métricas.
  for (const c of db.charges) {
    const provider = provedor(c.provider);
    const cloudAccountId = idsContas.get(`${provider}:${c.subAccountId}`);
    if (!cloudAccountId) throw new Error(`Conta ausente para cobrança ${c.id}`);
    const id = uuidFixo('charge', textoObrigatorio(c.id, 'charge.id'));
    await prisma.charge.upsert({
      where: { id },
      update: {},
      create: {
        id,
        month: textoObrigatorio(c.month, 'charge.month'),
        provider,
        serviceName: textoObrigatorio(c.serviceName, 'charge.serviceName'),
        serviceCategory: textoObrigatorio(c.serviceCategory, 'charge.serviceCategory'),
        serviceSubcategory: c.serviceSubcategory || null,
        regionId: textoObrigatorio(c.regionId, 'charge.regionId'),
        regionName: c.regionName || null,
        billedCost: decimal(c.billedCost, 'charge.billedCost'),
        effectiveCost: decimal(c.effectiveCost, 'charge.effectiveCost'),
        taggedCost: decimal(c.taggedCost ?? 0, 'charge.taggedCost'),
        untaggedCost: decimal(c.untaggedCost ?? 0, 'charge.untaggedCost'),
        noOwnerCost: decimal(c.noOwnerCost ?? 0, 'charge.noOwnerCost'),
        cloudAccountId,
      },
    });
  }

  // 4. Inventário: recurso antes de sua tags, porque cada tag tem FK.
  let quantTags = 0;
  for (const r of db.resources) {
    const provider = provedor(r.provider);
    const cloudAccountId = idsContas.get(`${provider}:${r.subAccountId}`);
    if (!cloudAccountId) throw new Error(`Conta ausente para recurso ${r.id}`);
    const resourceId = textoObrigatorio(r.resourceId, 'resource.resourceId');
    const registro = await prisma.resource.upsert({
      where: { provider_resourceId: { provider, resourceId } },
      update: {},
      create: {
        id: uuidFixo('resource', textoObrigatorio(r.id, 'resource.id')),
        resourceId,
        resourceName: r.resourceName || null,
        resourceType: textoObrigatorio(r.resourceType, 'resource.resourceType'),
        provider,
        serviceName: textoObrigatorio(r.serviceName, 'resource.serviceName'),
        serviceCategory: textoObrigatorio(r.serviceCategory, 'resource.serviceCategory'),
        regionId: textoObrigatorio(r.regionId, 'resource.regionId'),
        monthlyCost: decimal(r.monthlyCost, 'resource.monthlyCost'),
        cloudAccountId,
      },
    });
    for (const [key, value] of Object.entries((r.tags ?? {}) as Record<string, string>)) {
      if (value == null || value === '') continue;
      await prisma.resourceTag.upsert({
        where: { resourceId_key: { resourceId: registro.id, key } },
        update: {},
        create: {
          id: uuidFixo('resourceTag', `${provider}:${resourceId}:${key}`),
          resourceId: registro.id,
          key,
          value: String(value),
        },
      });
      quantTags++;
    }
  }

  // 5. Orçamentos. `consumed`, `forecast`, `status` ficam fora: são
  // calculados pelo budgets.service.ts a partir das cobranças.
  for (const b of db.budgets) {
    const scopeType = escopo(b.scopeType);
    const scopeValue = scopeType === 'PROVIDER' ? provedor(b.scopeValue)
      : scopeType === 'ENVIRONMENT' ? ambiente(b.scopeValue)
      : textoObrigatorio(b.scopeValue, 'budget.scopeValue');
    if (!scopeValue) throw new Error(`Escopo inválido no orçamento ${b.name}`);
    const name = textoObrigatorio(b.name, 'budget.name');
    const period = textoObrigatorio(b.period, 'budget.period');
    await prisma.budget.upsert({
      where: { name_period: { name, period } },
      update: {},
      create: {
        id: uuidFixo('budget', textoObrigatorio(b.id, 'budget.id')),
        name,
        scopeType,
        scopeValue,
        period,
        amount: decimal(b.amount, 'budget.amount'),
        alertThresholdPct: Number(b.alertThresholdPct ?? 80),
        createdById: admin.id,
      },
    });
  }

  // 6. Fluxos de anomalias e recomendações: manter status atual na reexecução.
  for (const a of db.anomalies) {
    const id = uuidFixo('anomaly', textoObrigatorio(a.id, 'anomaly.id'));
    await prisma.anomaly.upsert({
      where: { id },
      update: {},
      create: {
        id,
        provider: provedor(a.provider),
        serviceName: textoObrigatorio(a.serviceName, 'anomaly.serviceName'),
        detectedAt: dataUtc(a.detectedAt ?? a.date),
        baselineCost: decimal(a.baselineCost, 'anomaly.baselineCost'),
        observedCost: decimal(a.observedCost, 'anomaly.observedCost'),
        deviationPct: decimal(a.deviationPct, 'anomaly.deviationPct'),
        monthlyImpact: decimal(a.monthlyImpact, 'anomaly.monthlyImpact'),
        severity: severidade(a.severity),
        status: status(a.status),
        probableCause: a.probableCause || null,
      },
    });
  }
  for (const r of db.recommendations) {
    const id = uuidFixo('recommendation', textoObrigatorio(r.id, 'recommendation.id'));
    await prisma.recommendation.upsert({
      where: { id },
      update: {},
      create: {
        id,
        title: textoObrigatorio(r.title, 'recommendation.title'),
        provider: provedor(r.provider),
        serviceCategory: textoObrigatorio(r.serviceCategory, 'recommendation.serviceCategory'),
        problem: textoObrigatorio(r.problem, 'recommendation.problem'),
        action: textoObrigatorio(r.action, 'recommendation.action'),
        estimatedMonthlySavings: decimal(r.estimatedMonthlySavings, 'recommendation.estimatedMonthlySavings'),
        priority: severidade(r.priority),
        effort: esforco(r.effort),
        risk: esforco(r.risk),
        status: status(r.status),
      },
    });
  }

  // 7. Catálogo usado pelo simulador multicloud.
  for (const p of db.priceCatalog) {
    const family = textoObrigatorio(p.family, 'priceCatalog.family');
    const provider = provedor(p.provider);
    const regionId = textoObrigatorio(p.regionId, 'priceCatalog.regionId');
    await prisma.priceCatalogItem.upsert({
      where: { family_provider_regionId: { family, provider, regionId } },
      update: {},
      create: {
        id: uuidFixo('price', textoObrigatorio(p.id, 'priceCatalog.id')),
        family,
        provider,
        regionId,
        description: textoObrigatorio(p.description, 'priceCatalog.description'),
        skuName: textoObrigatorio(p.skuName, 'priceCatalog.skuName'),
        unit: textoObrigatorio(p.unit, 'priceCatalog.unit'),
        unitPrice: decimal(p.unitPrice, 'priceCatalog.unitPrice'),
        currency: String(p.currency ?? 'USD'),
        source: String(p.source ?? 'synthetic-snapshot'),
        capturedAt: dataUtc(p.capturedAt),
      },
    });
  }

  const esperados = {
    cloudAccount: contas.size,
    charge: db.charges.length,
    resource: db.resources.length,
    resourceTag: quantTags,
    budget: db.budgets.length,
    anomaly: db.anomalies.length,
    recommendation: db.recommendations.length,
    priceCatalogItem: db.priceCatalog.length,
    tagPolicy: db.tagPolicies.length,
  };
  console.log('Semente finalizada (registros de origem processados):');
  console.table(esperados);
  // Os contadores são do arquivo de origem, não necessariamente os totais
  // do banco (que pode conter registros adicionais criados pela API).
  console.log('Execute: npx tsx tools/db-persistence-test.ts (testes de integridade).');
}

main().catch((erro) => {
  console.error('Falha na semente:', erro);
  process.exitCode = 1;
}).finally(async () => prisma.$disconnect());
