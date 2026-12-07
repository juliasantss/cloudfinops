/**
 * Governança de tags.
 *
 * É aqui que a decisão de modelar tag como tabela própria se paga: a
 * pergunta "quanto custa o que não tem OwnerTeam?" vira um JOIN com
 * índice. Com tag em coluna JSON, seria varredura em todas as linhas.
 */
import type { Prisma, Provider } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { notFound, conflict } from '../errors/AppError.js';

/** Chave que define atribuição de custo. As outras medem inventário. */
const CHAVE_DE_ATRIBUICAO = 'OwnerTeam';

export type FiltroResources = {
  page: number;
  pageSize: number;
  provider?: Provider;
  compliant?: boolean;
  search?: string;
  missingTag?: string;
};

export async function listarResources(filtros: FiltroResources) {
  const obrigatorias = await chavesObrigatorias();

  const where: Prisma.ResourceWhereInput = {};
  if (filtros.provider) where.provider = filtros.provider;

  // As condições OR se acumulam numa lista própria: busca textual e
  // filtro de conformidade podem coexistir, e reler `where.OR` para
  // concatenar perderia a tipagem.
  const condicoesOr: Record<string, unknown>[] = [];

  // Busca em três campos ao mesmo tempo, sem diferenciar maiúsculas.
  if (filtros.search) {
    condicoesOr.push(
      { resourceId: { contains: filtros.search, mode: 'insensitive' } },
      { resourceName: { contains: filtros.search, mode: 'insensitive' } },
      { serviceName: { contains: filtros.search, mode: 'insensitive' } },
    );
  }

  // Recursos SEM determinada tag: `none` é a negação da relação.
  if (filtros.missingTag) {
    where.tags = { none: { key: filtros.missingTag } };
  }

  // Conformidade não é coluna: um recurso é conforme quando possui todas
  // as chaves obrigatórias. `every` em relação não serve aqui — ele seria
  // verdadeiro para quem não tem tag nenhuma. Daí o AND de `some`.
  if (filtros.compliant === true) {
    where.AND = obrigatorias.map((key) => ({ tags: { some: { key } } }));
  } else if (filtros.compliant === false) {
    condicoesOr.push(...obrigatorias.map((key) => ({ tags: { none: { key } } })));
  }

  if (condicoesOr.length > 0) where.OR = condicoesOr;

  const [registros, total] = await Promise.all([
    prisma.resource.findMany({
      where,
      skip: (filtros.page - 1) * filtros.pageSize,
      take: filtros.pageSize,
      orderBy: { monthlyCost: 'desc' },
      include: {
        tags: { select: { key: true, value: true } },
        cloudAccount: { select: { accountId: true, name: true, environment: true } },
      },
    }),
    prisma.resource.count({ where }),
  ]);

  // A lista de tags ausentes é derivada: calcular na consulta evitaria
  // uma coluna que precisaria ser mantida a cada mudança de política.
  type RecursoComTags = { tags: { key: string; value: string }[]; monthlyCost: unknown };

  const comFaltantes = (registros as RecursoComTags[]).map((r) => {
    const presentes = new Set(r.tags.map((t) => t.key));
    return {
      ...r,
      monthlyCost: Number(r.monthlyCost),
      missingTags: obrigatorias.filter((k) => !presentes.has(k)),
      compliant: obrigatorias.every((k) => presentes.has(k)),
    };
  });

  return {
    data: comFaltantes,
    meta: { page: filtros.page, pageSize: filtros.pageSize, total },
  };
}

/** Conformidade de cada chave obrigatória, com o custo não coberto. */
export async function conformidade() {
  const obrigatorias = await chavesObrigatorias();
  const totalRecursos = await prisma.resource.count();

  const porChave = await Promise.all(
    obrigatorias.map(async (key) => {
      const [comTag, semTag] = await Promise.all([
        prisma.resource.count({ where: { tags: { some: { key } } } }),
        prisma.resource.aggregate({
          where: { tags: { none: { key } } },
          _sum: { monthlyCost: true },
          _count: true,
        }),
      ]);

      return {
        key,
        resourcesWithTag: comTag,
        resourcesTotal: totalRecursos,
        compliancePct:
          totalRecursos > 0 ? Number(((comTag / totalRecursos) * 100).toFixed(1)) : 0,
        untaggedCost: Number(semTag._sum.monthlyCost ?? 0),
        untaggedCount: semTag._count,
      };
    }),
  );

  // Conformidade geral: possui TODAS as chaves obrigatórias.
  const conformes = await prisma.resource.count({
    where: { AND: obrigatorias.map((key) => ({ tags: { some: { key } } })) },
  });

  return {
    overall: {
      compliant: conformes,
      total: totalRecursos,
      pct: totalRecursos > 0 ? Number(((conformes / totalRecursos) * 100).toFixed(1)) : 0,
    },
    byKey: porChave,
  };
}

/**
 * Custo que não pode ser cobrado de nenhuma equipe.
 *
 * Depende apenas de OwnerTeam. Environment e ManagedBy medem qualidade
 * de inventário, não atribuição — por isso os três recortes se sobrepõem
 * e não somam o total.
 */
export async function custoNaoAtribuivel() {
  const [semDono, total] = await Promise.all([
    prisma.resource.aggregate({
      where: { tags: { none: { key: CHAVE_DE_ATRIBUICAO } } },
      _sum: { monthlyCost: true },
      _count: true,
    }),
    prisma.resource.aggregate({ _sum: { monthlyCost: true } }),
  ]);

  const custoSemDono = Number(semDono._sum.monthlyCost ?? 0);
  const custoTotal = Number(total._sum.monthlyCost ?? 0);

  return {
    cost: Number(custoSemDono.toFixed(2)),
    pct: custoTotal > 0 ? Number(((custoSemDono / custoTotal) * 100).toFixed(1)) : 0,
    resourceCount: semDono._count,
    totalCost: Number(custoTotal.toFixed(2)),
  };
}

/** Custo agrupado por valor de uma tag — por exemplo, por equipe. */
export async function alocacaoPorTag(key = CHAVE_DE_ATRIBUICAO) {
  const tags = await prisma.resourceTag.findMany({
    where: { key },
    select: { value: true, resource: { select: { monthlyCost: true } } },
  });

  const porValor = new Map<string, { total: number; count: number }>();

  for (const t of tags) {
    const atual = porValor.get(t.value) ?? { total: 0, count: 0 };
    atual.total += Number(t.resource.monthlyCost);
    atual.count += 1;
    porValor.set(t.value, atual);
  }

  const semTag = await custoNaoAtribuivel();

  const grupos = [...porValor.entries()].map(([value, v]) => ({
    key: value,
    total: Number(v.total.toFixed(2)),
    count: v.count,
    isUnassigned: false,
  }));

  if (semTag.cost > 0) {
    grupos.push({
      key: `Sem ${key}`,
      total: semTag.cost,
      count: semTag.resourceCount,
      isUnassigned: true,
    });
  }

  return grupos.sort((a, b) => b.total - a.total);
}

/* ------------------------------------------------------------------ */
/* Políticas de tag — CRUD                                             */
/* ------------------------------------------------------------------ */

export async function listarPoliticas() {
  return prisma.tagPolicy.findMany({ orderBy: { key: 'asc' } });
}

export async function criarPolitica(dados: {
  key: string;
  purpose: string;
  required?: boolean;
  allowedValues: string[];
}) {
  const existente = await prisma.tagPolicy.findUnique({
    where: { key: dados.key },
    select: { id: true },
  });

  if (existente) throw conflict(`Já existe uma política para a chave "${dados.key}".`);

  return prisma.tagPolicy.create({ data: dados });
}

export async function atualizarPolitica(
  id: string,
  dados: Partial<{ key: string; purpose: string; required: boolean; allowedValues: string[] }>,
) {
  const existe = await prisma.tagPolicy.findUnique({ where: { id }, select: { id: true } });
  if (!existe) throw notFound('Política de tag', true);

  return prisma.tagPolicy.update({ where: { id }, data: dados });
}

export async function excluirPolitica(id: string): Promise<void> {
  const existe = await prisma.tagPolicy.findUnique({ where: { id }, select: { id: true } });
  if (!existe) throw notFound('Política de tag', true);

  await prisma.tagPolicy.delete({ where: { id } });
}

/**
 * Chaves obrigatórias, lidas do banco.
 *
 * Vir da tabela e não de constante no código é o que permite ao
 * administrador mudar a política sem novo deploy.
 */
async function chavesObrigatorias(): Promise<string[]> {
  const politicas = await prisma.tagPolicy.findMany({
    where: { required: true },
    select: { key: true },
    orderBy: { key: 'asc' },
  });

  return politicas.map((p) => p.key);
}
