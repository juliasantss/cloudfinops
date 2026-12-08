
/**
 * Integração de governança e políticas de tags.
 */

import { get, post, put, del } from './client.js';

export async function listResources(filtros = {}) {
  const recursos = [];
  let page = 1;
  const pageSize = 100;

  while (true) {
    const resposta = await get('/resources', {
      ...filtros,
      page,
      pageSize,
    });

    recursos.push(...resposta.data);

    if (
      recursos.length >= resposta.meta.total ||
      resposta.data.length === 0
    ) {
      break;
    }

    page++;
  }

  return recursos;
}

export async function listNonCompliant(limite = 10) {
  const recursos = await listResources({
    compliant: false,
  });

  return recursos
    .sort((a, b) => Number(b.monthlyCost) - Number(a.monthlyCost))
    .slice(0, limite);
}

export function listTagPolicies() {
  return get('/tag-policies');
}

export function createTagPolicy(politica) {
  return post('/tag-policies', politica);
}

export function updateTagPolicy(id, politica) {
  return put(`/tag-policies/${id}`, politica);
}

export function deleteTagPolicy(id) {
  return del(`/tag-policies/${id}`);
}
