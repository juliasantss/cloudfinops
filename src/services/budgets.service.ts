/**
 * Orçamentos — o recurso com CRUD completo.
 *
 * Decisão central: `consumed` e `forecast` NÃO são colunas do banco.
 * São calculados a partir de `Charge` no momento da consulta.
 *
 * Guardar valor derivado criaria duas fontes de verdade que divergem
 * assim que uma cobrança nova entra. O custo de calcular é um SUM com
 * índice; o custo de divergir é um painel que mente.
 */
import type { Prisma, ScopeType } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { notFound, conflict } from '../errors/AppError.js';

export type BudgetInput = {
  name: string;
  scopeType: ScopeType;
  scopeValue: string;
  period: string;
  amount: number;
  alertThresholdPct?: number;
};

type BudgetBase = {
  id: string;
  name: string;
  scopeType: ScopeType;
  scopeValue: string;
  period: string;
  amount: Prisma.Decimal;
  alertThresholdPct: number;
};

/**
 * Traduz o escopo do orçamento em filtro de cobrança.
 *
 * É o que liga as duas tabelas sem chave estrangeira: um orçamento de
 * ambiente precisa somar cobranças de várias contas.
 */
function filtroDoEscopo(
  scopeType: ScopeType,
  scopeValue: string,
): Prisma.ChargeWhereInput {
  switch (scopeType) {
    case 'PROVIDER':
      return { provider: scopeValue as Prisma.ChargeWhereInput['provider'] };
    case 'ENVIRONMENT':
      return {
        cloudAccount: { environment: scopeValue as 'PROD' | 'STAGING' | 'DEV' },
      };
    case 'SUB_ACCOUNT':
      return { cloudAccount: { accountId: scopeValue } };
    case 'SERVICE_CATEGORY':
      return { serviceCategory: scopeValue };
  }
}

/** Dias decorridos e totais do mês de referência. */
function diasDoPeriodo(period: string) {
  const [ano, mes] = period.split('-').map(Number);
  const totalDias = new Date(ano, mes, 0).getDate();

  const hoje = new Date();
  const mesCorrente = hoje.getFullYear() === ano && hoje.getMonth() + 1 === mes;
  const decorridos = mesCorrente ? hoje.getDate() : totalDias;

  return { decorridos, totalDias, mesCorrente };
}

/**
 * Acrescenta consumo, projeção e situação ao orçamento.
 *
 * A projeção é linear: o ritmo dos dias restantes repete a média dos dias
 * decorridos. É simples e explicável — o que importa mais que precisão
 * numa ferramenta de decisão.
 *
 * `forecastConfidence` existe porque projetar com 3 dias de amostra não é
 * confiável, e esconder isso seria pior que declarar.
 */
async function calcular<T extends BudgetBase>(orcamento: T) {
  const { decorridos, totalDias, mesCorrente } = diasDoPeriodo(orcamento.period);

  const agregado = await prisma.charge.aggregate({
    where: {
      month: orcamento.period,
      ...filtroDoEscopo(orcamento.scopeType, orcamento.scopeValue),
    },
    _sum: { billedCost: true },
  });

  const amount = Number(orcamento.amount);
  const consumed = Number(agregado._sum.billedCost ?? 0);
  const forecast = decorridos > 0 ? (consumed / decorridos) * totalDias : 0;

  return {
    ...orcamento,
    amount,
    consumed: Number(consumed.toFixed(2)),
    forecast: Number(forecast.toFixed(2)),
    consumedPct: amount > 0 ? Number(((consumed / amount) * 100).toFixed(1)) : 0,
    forecastPct: amount > 0 ? Number(((forecast / amount) * 100).toFixed(1)) : 0,
    status: forecast > amount ? 'exceeding' : 'ok',
    alertTriggered: amount > 0 && (consumed / amount) * 100 >= orcamento.alertThresholdPct,
    forecastConfidence: mesCorrente && decorridos < 7 ? 'low' : 'normal',
    forecastBasisDays: decorridos,
  };
}

/* ------------------------------------------------------------------ */

export async function listar(filtros: {
  page: number;
  pageSize: number;
  period?: string;
  scopeType?: ScopeType;
}) {
  const where: Prisma.BudgetWhereInput = {};
  if (filtros.period) where.period = filtros.period;
  if (filtros.scopeType) where.scopeType = filtros.scopeType;

  const [orcamentos, total] = await Promise.all([
    prisma.budget.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (filtros.page - 1) * filtros.pageSize,
      take: filtros.pageSize,
      include: { createdBy: { select: { id: true, name: true } } },
    }),
    prisma.budget.count({ where }),
  ]);

  // Os cálculos em paralelo: cada um é uma agregação independente.
  const comCalculo = await Promise.all(orcamentos.map(calcular));

  return {
    data: comCalculo,
    meta: { page: filtros.page, pageSize: filtros.pageSize, total },
  };
}

export async function buscar(id: string) {
  const orcamento = await prisma.budget.findUnique({
    where: { id },
    include: { createdBy: { select: { id: true, name: true } } },
  });

  if (!orcamento) throw notFound('Orçamento');
  return calcular(orcamento);
}

export async function criar(dados: BudgetInput, createdById: string) {
  const duplicado = await prisma.budget.findFirst({
    where: { name: dados.name, period: dados.period },
    select: { id: true },
  });

  if (duplicado) {
    throw conflict(`Já existe um orçamento chamado "${dados.name}" em ${dados.period}.`);
  }

  const criado = await prisma.budget.create({
    data: { ...dados, createdById },
    include: { createdBy: { select: { id: true, name: true } } },
  });

  return calcular(criado);
}

/** PUT: substitui o registro inteiro. */
export async function substituir(id: string, dados: BudgetInput) {
  await garantirQueExiste(id);

  const atualizado = await prisma.budget.update({
    where: { id },
    data: dados,
    include: { createdBy: { select: { id: true, name: true } } },
  });

  return calcular(atualizado);
}

/** PATCH: altera apenas os campos enviados. */
export async function atualizar(id: string, dados: Partial<BudgetInput>) {
  await garantirQueExiste(id);

  const atualizado = await prisma.budget.update({
    where: { id },
    data: dados,
    include: { createdBy: { select: { id: true, name: true } } },
  });

  return calcular(atualizado);
}

export async function excluir(id: string): Promise<void> {
  await garantirQueExiste(id);
  await prisma.budget.delete({ where: { id } });
}

/** Dono do registro, usado pelo middleware `ownerOrAdmin`. */
export async function donoDoOrcamento(id: string): Promise<string | null> {
  const orcamento = await prisma.budget.findUnique({
    where: { id },
    select: { createdById: true },
  });
  return orcamento?.createdById ?? null;
}

/**
 * O Prisma lançaria P2025 sozinho, mas com mensagem genérica. Verificar
 * antes permite dizer qual recurso não existe.
 */
async function garantirQueExiste(id: string): Promise<void> {
  const existe = await prisma.budget.findUnique({ where: { id }, select: { id: true } });
  if (!existe) throw notFound('Orçamento');
}
