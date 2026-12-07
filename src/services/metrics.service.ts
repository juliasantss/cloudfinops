/**
 * FinOps Score e visão consolidada.
 *
 * O índice é o mesmo do Projeto 1.1, agora calculado no servidor a partir
 * do banco. A fórmula continua aberta e é devolvida junto com a nota —
 * um índice sem fórmula visível é decoração, não medida.
 */
import { prisma } from '../config/prisma.js';
import * as governance from './governance.service.js';
import * as workflow from './workflow.service.js';
import * as charges from './charges.service.js';

/** Pesos dos pilares. Somam 100. */
const PILARES = [
  { id: 'governance', label: 'Governança e tagging', weight: 25 },
  { id: 'optimization', label: 'Otimização', weight: 25 },
  { id: 'costControl', label: 'Controle de custos', weight: 20 },
  { id: 'predictability', label: 'Previsibilidade', weight: 15 },
  { id: 'anomalyResponse', label: 'Resposta a anomalias', weight: 15 },
] as const;

const limitar = (v: number) => Math.max(0, Math.min(100, v));

/** Nível de maturidade na nomenclatura do FinOps Framework. */
function nivel(score: number) {
  if (score >= 80) return { id: 'run', label: 'Run', description: 'Prática madura e automatizada.' };
  if (score >= 50) return { id: 'walk', label: 'Walk', description: 'Prática estabelecida, com lacunas conhecidas.' };
  return { id: 'crawl', label: 'Crawl', description: 'Prática inicial, foco em visibilidade.' };
}

export async function finopsScore(month?: string) {
  const [naoAtribuivel, economia, resumoCustos, serie, anomalias, orcamentos] =
    await Promise.all([
      governance.custoNaoAtribuivel(),
      workflow.resumoEconomia(),
      charges.resumo(month),
      charges.serieMensal(),
      prisma.anomaly.groupBy({ by: ['status'], _count: true }),
      prisma.budget.findMany({ select: { id: true, period: true, amount: true, scopeType: true, scopeValue: true } }),
    ]);

  const custoTotal = resumoCustos.totalBilled;

  // Governança: quanto do gasto tem responsável identificado.
  const governanca = custoTotal > 0
    ? ((custoTotal - naoAtribuivel.cost) / custoTotal) * 100
    : 0;

  // Otimização: quanto do gasto NÃO é desperdício identificado.
  const otimizacao = custoTotal > 0
    ? (1 - economia.potentialSavings / custoTotal) * 100
    : 100;

  // Controle de custos: proporção de orçamentos dentro do limite.
  // Usa o consumo real, não valor armazenado.
  const dentroDoLimite = await Promise.all(
    orcamentos.map(async (o) => {
      const agregado = await prisma.charge.aggregate({
        where: { month: o.period },
        _sum: { billedCost: true },
      });
      return Number(agregado._sum.billedCost ?? 0) <= Number(o.amount);
    }),
  );

  const controle = orcamentos.length > 0
    ? (dentroDoLimite.filter(Boolean).length / orcamentos.length) * 100
    : 0;

  /**
   * Previsibilidade: estabilidade mês a mês.
   *
   * Aproximação declarada. A medida ideal compara projeções passadas com
   * o realizado, o que exige histórico de projeções que a plataforma
   * ainda não guarda.
   */
  let previsibilidade = 100;
  if (serie.length >= 3) {
    const variacoes: number[] = [];
    for (let i = 1; i < serie.length; i += 1) {
      const anterior = serie[i - 1].billedCost;
      if (anterior > 0) {
        variacoes.push(Math.abs((serie[i].billedCost - anterior) / anterior) * 100);
      }
    }
    const media = variacoes.reduce((a, b) => a + b, 0) / (variacoes.length || 1);
    previsibilidade = 100 - Math.min(media * 4, 100);
  }

  // Resposta a anomalias: proporção que saiu do estado "aberta".
  const totalAnomalias = anomalias.reduce((t, a) => t + a._count, 0);
  const abertas = anomalias.find((a) => a.status === 'OPEN')?._count ?? 0;
  const resposta = totalAnomalias > 0
    ? ((totalAnomalias - abertas) / totalAnomalias) * 100
    : 100;

  const valores: Record<string, number> = {
    governance: limitar(governanca),
    optimization: limitar(otimizacao),
    costControl: limitar(controle),
    predictability: limitar(previsibilidade),
    anomalyResponse: limitar(resposta),
  };

  const pilares = PILARES.map((p) => ({
    ...p,
    value: Number(valores[p.id].toFixed(2)),
    contribution: Number(((valores[p.id] * p.weight) / 100).toFixed(2)),
  }));

  const score = Math.round(pilares.reduce((t, p) => t + p.contribution, 0));

  return { score, level: nivel(score), pillars: pilares };
}

/** Indicadores do dashboard, numa requisição só. */
export async function overview(month?: string) {
  const [resumoCustos, economia, naoAtribuivel, conformidade, score, anomaliasAbertas] =
    await Promise.all([
      charges.resumo(month),
      workflow.resumoEconomia(),
      governance.custoNaoAtribuivel(),
      governance.conformidade(),
      finopsScore(month),
      prisma.anomaly.count({ where: { status: 'OPEN' } }),
    ]);

  return {
    costs: resumoCustos,
    savings: economia,
    unallocated: naoAtribuivel,
    compliance: conformidade.overall,
    finopsScore: score,
    openAnomalies: anomaliasAbertas,
  };
}
