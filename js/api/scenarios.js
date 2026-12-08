
/**
 * Cenários salvos do simulador.
 */

import { get, post, del } from './client.js';

export function listScenarios() {
  return get('/scenarios');
}

export function createScenario(cenario) {
  return post('/scenarios', cenario);
}

export function deleteScenario(id) {
  return del(`/scenarios/${id}`);
}
