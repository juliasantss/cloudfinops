/**
 * Anomalias e recomendações.
 *
 * Os dois recursos compartilham o mesmo ciclo de tratamento — aberta, em
 * análise, resolvida — então dividem o serviço. Separar criaria dois
 * arquivos quase idênticos que divergiriam na primeira correção.
 */
import type { Prisma, Provider, Severity, WorkflowStatus } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { notFound, unprocessable } from '../errors/AppError.js';

/* ------------------------------------------------------------------ */
/* Anomalias                                                           */
/* ------------------------------------------------------------------ */

export type FiltroAnomalias = {
  page: number;
  pageSize: number;
  status?: WorkflowStatus;
  severity?: Severity;
  provider?: Provider;
};

/**
 * Ordenação por gravidade.
 *
 * No PostgreSQL um tipo enum ordena pela ordem em que os valores foram
 * declarados, não em ordem alfabética. Em `schema.prisma` o enum
 * `Severity` está declarado CRITICAL, HIGH, MEDIUM, LOW — exatamente a
 * ordem de gravidade. Por isso `severity: 'asc'` já entrega a ordem
 * certa, e a declaração do enum não pode ser reordenada sem quebrar
 * esta consulta.
 *
 * Ordenar aqui e não em JavaScript importa: a ordenação precisa ser
 * aplicada antes de `skip`/`take`. Ordenar a página já recortada
 * deixaria uma anomalia CRITICAL de impacto baixo presa na página 3,
 * em vez de no topo da primeira.
 */
export async function listarAnomalias(filtros: FiltroAnomalias) {
  const where: Prisma.AnomalyWhereInput = {};
  if (filtros.status) where.status = filtros.status;
  if (filtros.severity) where.severity = filtros.severity;
  if (filtros.provider) where.provider = filtros.provider;

  const [registros, total] = await Promise.all([
    prisma.anomaly.findMany({
      where,
      skip: (filtros.page - 1) * filtros.pageSize,
      take: filtros.pageSize,
      orderBy: [{ severity: 'asc' }, { monthlyImpact: 'desc' }],
      include: { assignedTo: { select: { id: true, name: true } } },
    }),
    prisma.anomaly.count({ where }),
  ]);

  return {
    data: registros,
    meta: { page: filtros.page, pageSize: filtros.pageSize, total },
  };
}

export async function buscarAnomalia(id: string) {
  const anomalia = await prisma.anomaly.findUnique({
    where: { id },
    include: { assignedTo: { select: { id: true, name: true } } },
  });

  if (!anomalia) throw notFound('Anomalia', true);
  return anomalia;
}

/**
 * Transições permitidas.
 *
 * Sem esta tabela, uma anomalia resolvida voltaria a "aberta" por um PATCH
 * qualquer, e o histórico perderia sentido. Estado final não reabre.
 */
const TRANSICOES: Record<WorkflowStatus, WorkflowStatus[]> = {
  OPEN: ['INVESTIGATING', 'RESOLVED', 'DISMISSED'],
  INVESTIGATING: ['RESOLVED', 'DISMISSED', 'OPEN'],
  RESOLVED: [],
  DISMISSED: ['OPEN'],
  BLOCKED: ['OPEN', 'INVESTIGATING', 'DISMISSED'],
};

const ROTULO: Record<WorkflowStatus, string> = {
  OPEN: 'aberta',
  INVESTIGATING: 'em análise',
  RESOLVED: 'resolvida',
  DISMISSED: 'ignorada',
  BLOCKED: 'bloqueada',
};

function validarTransicao(atual: WorkflowStatus, novo: WorkflowStatus): void {
  if (atual === novo) return;

  if (!TRANSICOES[atual].includes(novo)) {
    throw unprocessable(
      `Não é possível mudar de "${ROTULO[atual]}" para "${ROTULO[novo]}".`,
    );
  }
}

export async function alterarStatusAnomalia(id: string, status: WorkflowStatus) {
  const atual = await prisma.anomaly.findUnique({
    where: { id },
    select: { status: true },
  });

  if (!atual) throw notFound('Anomalia', true);
  validarTransicao(atual.status, status);

  return prisma.anomaly.update({
    where: { id },
    data: { status },
    include: { assignedTo: { select: { id: true, name: true } } },
  });
}

export async function atribuirAnomalia(id: string, assignedToId: string | null) {
  // Atribuir a um usuário inexistente geraria erro de chave estrangeira
  // com mensagem de banco. Verificar antes dá mensagem de produto.
  if (assignedToId) {
    const existe = await prisma.user.findUnique({
      where: { id: assignedToId },
      select: { id: true },
    });
    if (!existe) throw notFound('Usuário');
  }

  return prisma.anomaly.update({
    where: { id },
    data: { assignedToId },
    include: { assignedTo: { select: { id: true, name: true } } },
  });
}

/* ------------------------------------------------------------------ */
/* Recomendações                                                       */
/* ------------------------------------------------------------------ */

export type FiltroRecomendacoes = {
  page: number;
  pageSize: number;
  status?: WorkflowStatus;
  priority?: Severity;
  provider?: Provider;
};

export async function listarRecomendacoes(filtros: FiltroRecomendacoes) {
  const where: Prisma.RecommendationWhereInput = {};
  if (filtros.status) where.status = filtros.status;
  if (filtros.priority) where.priority = filtros.priority;
  if (filtros.provider) where.provider = filtros.provider;

  const [registros, total] = await Promise.all([
    prisma.recommendation.findMany({
      where,
      skip: (filtros.page - 1) * filtros.pageSize,
      take: filtros.pageSize,
      // Diferente das anomalias: aqui a ordem é pelo dinheiro, não pela
      // prioridade. Uma recomendação de prioridade média que economiza
      // R$ 4.000 vale mais atenção que uma crítica de R$ 80.
      orderBy: { estimatedMonthlySavings: 'desc' },
      include: { assignedTo: { select: { id: true, name: true } } },
    }),
    prisma.recommendation.count({ where }),
  ]);

  return {
    data: registros,
    meta: { page: filtros.page, pageSize: filtros.pageSize, total },
  };
}

export async function buscarRecomendacao(id: string) {
  const rec = await prisma.recommendation.findUnique({
    where: { id },
    include: { assignedTo: { select: { id: true, name: true } } },
  });

  if (!rec) throw notFound('Recomendação', true);
  return rec;
}

export async function alterarStatusRecomendacao(id: string, status: WorkflowStatus) {
  const atual = await prisma.recommendation.findUnique({
    where: { id },
    select: { status: true },
  });

  if (!atual) throw notFound('Recomendação', true);
  validarTransicao(atual.status, status);

  return prisma.recommendation.update({
    where: { id },
    data: { status },
    include: { assignedTo: { select: { id: true, name: true } } },
  });
}

/**
 * Economia potencial: só o que continua em aberto.
 *
 * Recomendação resolvida deixou de ser oportunidade — somá-la infla o
 * número e some com o sentido da métrica.
 */
export async function resumoEconomia() {
  const [abertas, capturadas] = await Promise.all([
    prisma.recommendation.aggregate({
      where: { status: { in: ['OPEN', 'INVESTIGATING', 'BLOCKED'] } },
      _sum: { estimatedMonthlySavings: true },
      _count: true,
    }),
    prisma.recommendation.aggregate({
      where: { status: 'RESOLVED' },
      _sum: { estimatedMonthlySavings: true },
      _count: true,
    }),
  ]);

  return {
    potentialSavings: Number(abertas._sum.estimatedMonthlySavings ?? 0),
    openCount: abertas._count,
    capturedSavings: Number(capturadas._sum.estimatedMonthlySavings ?? 0),
    resolvedCount: capturadas._count,
  };
}
