/**
 * Agregador de rotas.
 *
 * Um só lugar onde se vê o mapa da API. Montar cada router no `app.ts`
 * espalharia o prefixo `/api/v1` por vários arquivos.
 */
import { Router } from 'express';

import authRoutes from './auth.routes.js';
import usersRoutes from './users.routes.js';
import chargesRoutes from './charges.routes.js';
import budgetsRoutes from './budgets.routes.js';
import metricsRoutes from './metrics.routes.js';
import { anomaliesRouter, recommendationsRouter } from './workflow.routes.js';
import { resourcesRouter, governanceRouter, tagPoliciesRouter } from './governance.routes.js';
import { scenariosRouter, priceCatalogRouter } from './scenarios.routes.js';

const router = Router();

/** Verificação de saúde. Pública: monitoramento não autentica. */
router.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()),
  });
});

router.use('/auth', authRoutes);
router.use('/users', usersRoutes);
router.use('/charges', chargesRoutes);
router.use('/budgets', budgetsRoutes);
router.use('/anomalies', anomaliesRouter);
router.use('/recommendations', recommendationsRouter);
router.use('/resources', resourcesRouter);
router.use('/governance', governanceRouter);
router.use('/tag-policies', tagPoliciesRouter);
router.use('/scenarios', scenariosRouter);
router.use('/price-catalog', priceCatalogRouter);
router.use('/metrics', metricsRoutes);

export default router;
