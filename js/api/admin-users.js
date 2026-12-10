/** Operações administrativas sobre usuários. A API exige ADMIN. */
import { get, patch } from './client.js';

export function listarUsuarios({ page = 1, pageSize = 20 } = {}) {
  return get('/users', { page, pageSize });
}

export function alterarPapel(id, role) {
  return patch(`/users/${encodeURIComponent(id)}/role`, { role });
}
