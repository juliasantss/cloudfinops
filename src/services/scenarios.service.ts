/**
 * Cenários salvos do simulador.
 *
 * Recurso pessoal: cada usuário só vê e só apaga os próprios. A regra
 * está aqui, no serviço, e não só no middleware — assim ela vale mesmo
 * se alguém montar a rota sem o `ownerOrAdmin`.
 */
import type { Provider } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { notFound } from '../errors/AppError.js';

export type ScenarioInput = {
  name: string;
  family: string;
  description: string;
  quantity: number;
  hours: number;
  unit: string;
  cheapestProvider: Provider;
  cheapestRegion: string;
  monthlyCost: number;
  spread: number;
};

export async function listar(userId: string) {
  const cenarios = await prisma.scenario.findMany({
    where: { savedById: userId },
    orderBy: { savedAt: 'desc' },
  });

  return cenarios.map((c) => ({
    ...c,
    monthlyCost: Number(c.monthlyCost),
    spread: Number(c.spread),
  }));
}

export async function criar(dados: ScenarioInput, userId: string) {
  const criado = await prisma.scenario.create({
    data: { ...dados, savedById: userId },
  });

  return {
    ...criado,
    monthlyCost: Number(criado.monthlyCost),
    spread: Number(criado.spread),
  };
}

export async function excluir(id: string): Promise<void> {
  const existe = await prisma.scenario.findUnique({ where: { id }, select: { id: true } });
  if (!existe) throw notFound('Cenário');

  await prisma.scenario.delete({ where: { id } });
}

/** Dono do cenário, usado pelo middleware `ownerOrAdmin`. */
export async function donoDoCenario(id: string): Promise<string | null> {
  const cenario = await prisma.scenario.findUnique({
    where: { id },
    select: { savedById: true },
  });
  return cenario?.savedById ?? null;
}

/* ------------------------------------------------------------------ */
/* Catálogo de preços                                                  */
/* ------------------------------------------------------------------ */

export async function listarCatalogo(family?: string) {
  const itens = await prisma.priceCatalogItem.findMany({
    where: family ? { family } : {},
    orderBy: [{ family: 'asc' }, { unitPrice: 'asc' }],
  });

  return itens.map((i) => ({ ...i, unitPrice: Number(i.unitPrice) }));
}

/**
 * Famílias disponíveis para comparação.
 *
 * `distinct` evita trazer os 27 registros só para descobrir as 8 famílias.
 */
export async function listarFamilias() {
  const itens = await prisma.priceCatalogItem.findMany({
    distinct: ['family'],
    select: { family: true, description: true, unit: true },
    orderBy: { family: 'asc' },
  });

  return itens;
}
