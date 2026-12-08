
/**
 * Integração de orçamentos com a API Express.
 */

import { get, post, put, patch, del } from './client.js';

export async function listBudgets(filtros = {}) {
  const orcamentos = [];
  let page = 1;
  const pageSize = 100;

  while (true) {
    const resposta = await get('/budgets', {
      ...filtros,
      page,
      pageSize,
    });

    orcamentos.push(...resposta.data);

    if (
      orcamentos.length >= resposta.meta.total ||
      resposta.data.length === 0
    ) {
      break;
    }

    page++;
  }

  return orcamentos;
}

export function getBudget(id) {
  return get(`/budgets/${id}`);
}

export function createBudget(orcamento) {
  return post('/budgets', orcamento);
}

export function updateBudget(id, orcamento) {
  return put(`/budgets/${id}`, orcamento);
}

export function updateAlertThreshold(id, alertThresholdPct) {
  return patch(`/budgets/${id}`, { alertThresholdPct });
}

export function deleteBudget(id) {
  return del(`/budgets/${id}`);
}
