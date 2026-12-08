
import { get, patch } from './client.js';

function normalizarAnomalia(item) {
  return {
    ...item,
    status: item.status?.toLowerCase(),
    severity: item.severity?.toLowerCase(),
  };
}

export async function listAnomalies(filtros = {}) {
  const params = { ...filtros };

  if (params.status) {
    params.status = params.status.toUpperCase();
  }

  if (params.severity) {
    params.severity = params.severity.toUpperCase();
  }

  const anomalias = [];
  let page = 1;

  while (true) {
    const resposta = await get('/anomalies', {
      ...params,
      page,
      pageSize: 100,
    });

    anomalias.push(...resposta.data);

    if (
      anomalias.length >= resposta.meta.total ||
      resposta.data.length === 0
    ) {
      break;
    }

    page++;
  }

  return anomalias.map(normalizarAnomalia);
}

export async function getAnomaly(id) {
  return normalizarAnomalia(
    await get(`/anomalies/${id}`)
  );
}

export async function updateAnomalyStatus(id, status) {
  const resposta = await patch(`/anomalies/${id}/status`, {
    status: status.toUpperCase(),
  });

  return normalizarAnomalia(resposta);
}

export function assignAnomaly(id, assignedToId) {
  return patch(`/anomalies/${id}/assign`, {
    assignedToId,
  });
}
