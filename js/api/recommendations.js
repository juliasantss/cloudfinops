
import { get, patch } from './client.js';

function normalizarRecomendacao(item) {
  return {
    ...item,
    status: item.status?.toLowerCase(),
    priority: item.priority?.toLowerCase(),
  };
}

export async function listRecommendations(filtros = {}) {
  const params = { ...filtros };

  if (params.status) {
    params.status = params.status.toUpperCase();
  }

  if (params.priority) {
    params.priority = params.priority.toUpperCase();
  }

  const recomendacoes = [];
  let page = 1;

  while (true) {
    const resposta = await get('/recommendations', {
      ...params,
      page,
      pageSize: 100,
    });

    recomendacoes.push(...resposta.data);

    if (
      recomendacoes.length >= resposta.meta.total ||
      resposta.data.length === 0
    ) {
      break;
    }

    page++;
  }

  return recomendacoes.map(normalizarRecomendacao);
}

export async function getRecommendation(id) {
  return normalizarRecomendacao(
    await get(`/recommendations/${id}`)
  );
}

export function getRecommendationSummary() {
  return get('/recommendations/summary');
}

export async function updateRecommendationStatus(id, status) {
  const resposta = await patch(
    `/recommendations/${id}/status`,
    { status: status.toUpperCase() }
  );

  return normalizarRecomendacao(resposta);
}
