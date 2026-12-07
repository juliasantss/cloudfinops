/**
 * Consultas de custo.
 *
 * Toda agregação roda no banco, não em JavaScript. Trazer 225 linhas para
 * somar na aplicação funciona; trazer o histórico de um ano não. `groupBy`
 * e `aggregate` do Prisma viram GROUP BY e SUM no PostgreSQL.
 */
import type { Prisma, Provider } from '@prisma/client';
import { prisma } from '../config/prisma.js';

export type FiltroCharges = {
  month?: string;
  provider?: Provider;
  serviceCategory?: string;
  environment?: 'PROD' | 'STAGING' | 'DEV';
  page: number;
  pageSize: number;
  sort?: string;
  order: 'asc' | 'desc';
};

/** Monta o WHERE a partir dos filtros presentes. */
function montarWhere(f: Partial<FiltroCharges>): Prisma.ChargeWhereInput {
  const where: Prisma.ChargeWhereInput = {};

  if (f.month) where.month = f.month;
  if (f.provider) where.provider = f.provider;
  if (f.serviceCategory) where.serviceCategory = f.serviceCategory;
  // O ambiente é atributo da conta, não da cobrança: filtra pela relação.
  if (f.environment) where.cloudAccount = { environment: f.environment };

  return where;
}

const CAMPOS_ORDENAVEIS = new Set([
  'month',
  'provider',
  'serviceName',
  'serviceCategory',
  'billedCost',
  'effectiveCost',
]);

export async function listar(filtros: FiltroCharges) {
  const where = montarWhere(filtros);

  // Campo de ordenação vem da query string. Sem esta lista, um valor
  // inesperado chegaria ao Prisma e viraria erro 500.
  const campo =
    filtros.sort && CAMPOS_ORDENAVEIS.has(filtros.sort) ? filtros.sort : 'billedCost';

  // As duas consultas em paralelo: o total não depende da página.
  const [dados, total] = await Promise.all([
    prisma.charge.findMany({
      where,
      orderBy: { [campo]: filtros.order },
      skip: (filtros.page - 1) * filtros.pageSize,
      take: filtros.pageSize,
      include: {
        cloudAccount: {
          select: { accountId: true, name: true, environment: true },
        },
      },
    }),
    prisma.charge.count({ where }),
  ]);

  return {
    data: dados,
    meta: { page: filtros.page, pageSize: filtros.pageSize, total },
  };
}

/** Totais consolidados do período. */
export async function resumo(month?: string) {
  const where = month ? { month } : {};

  const [agregado, porProvedor, porCategoria] = await Promise.all([
    prisma.charge.aggregate({
      where,
      _sum: { billedCost: true, effectiveCost: true, untaggedCost: true, noOwnerCost: true },
      _count: true,
    }),
    prisma.charge.groupBy({
      by: ['provider'],
      where,
      _sum: { billedCost: true },
      orderBy: { _sum: { billedCost: 'desc' } },
    }),
    prisma.charge.groupBy({
      by: ['serviceCategory'],
      where,
      _sum: { billedCost: true },
      orderBy: { _sum: { billedCost: 'desc' } },
      take: 10,
    }),
  ]);

  const total = Number(agregado._sum.billedCost ?? 0);

  return {
    month: month ?? 'todos',
    totalBilled: total,
    totalEffective: Number(agregado._sum.effectiveCost ?? 0),
    untaggedCost: Number(agregado._sum.untaggedCost ?? 0),
    unallocatedCost: Number(agregado._sum.noOwnerCost ?? 0),
    lineCount: agregado._count,
    byProvider: porProvedor.map((p) => ({
      provider: p.provider,
      billedCost: Number(p._sum.billedCost ?? 0),
      share: total > 0 ? Number(((Number(p._sum.billedCost ?? 0) / total) * 100).toFixed(2)) : 0,
    })),
    byCategory: porCategoria.map((c) => ({
      serviceCategory: c.serviceCategory,
      billedCost: Number(c._sum.billedCost ?? 0),
    })),
  };
}

/** Série mensal consolidada, para o gráfico de evolução. */
export async function serieMensal() {
  const linhas = await prisma.charge.groupBy({
    by: ['month'],
    _sum: { billedCost: true },
    orderBy: { month: 'asc' },
  });

  return linhas.map((l) => ({
    month: l.month,
    billedCost: Number(l._sum.billedCost ?? 0),
  }));
}

/** Custo por conta, respeitando o mês quando informado. */
export async function porConta(month?: string) {
  const linhas = await prisma.charge.groupBy({
    by: ['cloudAccountId'],
    where: month ? { month } : {},
    _sum: { billedCost: true },
    orderBy: { _sum: { billedCost: 'desc' } },
  });

  // groupBy não traz campos da relação: busca os nomes numa consulta só.
  const contas = await prisma.cloudAccount.findMany({
    where: { id: { in: linhas.map((l) => l.cloudAccountId) } },
    select: { id: true, accountId: true, name: true, provider: true, environment: true },
  });

  const porId = new Map(contas.map((c) => [c.id, c]));

  return linhas.map((l) => ({
    ...porId.get(l.cloudAccountId),
    billedCost: Number(l._sum.billedCost ?? 0),
  }));
}
