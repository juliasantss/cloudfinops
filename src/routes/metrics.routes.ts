/** Rotas de métricas consolidadas. */
import { Router } from 'express';
import * as controller from '../controllers/metrics.controller.js';
import { asyncHandler } from '../middlewares/asyncHandler.js';
import { authenticate } from '../middlewares/auth.js';

const router = Router();

router.use(authenticate);

router.get('/finops-score', asyncHandler(controller.finopsScore));
router.get('/overview', asyncHandler(controller.overview));

export default router;
