
/**
 * Integração dos recursos de custo com a API Express.
 * Nenhuma função desta camada manipula o DOM.
 */

import { get } from './client.js';

/** Indicadores consolidados do período. */
export function getOverview(filtros = {}) {
  return get('/metrics/overview', filtros);
}

/** Resumo de custos. */
export function getCostSummary(filtros = {}) {
  return get('/charges/summary', filtros);
}

/** Série mensal de custos. */
export function listMonthlySeries() {
  return get('/charges/monthly');
}

/** Custos por conta. */
export function listChargesByAccount(filtros = {}) {
  return get('/charges/by-account', filtros);
}

/** Listagem paginada de cobranças. */
export async function listCharges(filtros = {}) {
  const cobrancas = [];
  let page = 1;
  const pageSize = 100;

  while (true) {
    const resposta = await get('/charges', {
      ...filtros,
      page,
      pageSize,
    });

    cobrancas.push(...resposta.data);

    if (
      cobrancas.length >= resposta.meta.total ||
      resposta.data.length === 0
    ) {
      break;
    }

    page++;
  }

  return cobrancas;
}

/** Compatibilidade temporária com as páginas antigas. */
export async function getMeta() {
  throw new Error(
    'A rota de metadados não está disponível na API atual.'
  );
}

export async function listDataSources() {
  throw new Error(
    'A consulta de fontes de dados não está disponível na API atual.'
  );
}

export async function listDailyCharges() {
  throw new Error(
    'A série diária de cobranças não está disponível na API atual.'
  );
}

export async function listDailyTotals() {
  throw new Error(
    'A série diária consolidada não está disponível na API atual.'
  );
}
