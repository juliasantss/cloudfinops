
/**
 * Catálogo de preços multicloud.
 */

import { get } from './client.js';

export function listPriceCatalog(filtros = {}) {
  return get('/price-catalog', filtros);
}

export function listPricesByFamily(family) {
  return get('/price-catalog', { family });
}

export function listPriceFamilies() {
  return get('/price-catalog/families');
}
