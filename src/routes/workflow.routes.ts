/**
 * Rotas de anomalias e recomendações.
 *
 * Ambas só mudam de status — não são criadas nem excluídas pela interface,
 * porque nascem da detecção automática sobre os dados de custo.
 */
import { Router } from 'express';
import * as controller from '../controllers/workflow.controller.js';
import { validate } from '../middlewares/validate.js';
import { asyncHandler } from '../middlewares/asyncHandler.js';
import { authenticate } from '../middlewares/auth.js';
import { authorize } from '../middlewares/authorize.js';
import {
  alterarStatusSchema,
  atribuirSchema,
  listarAnomaliasSchema,
  listarRecomendacoesSchema,
} from '../validators/workflow.validators.js';
import { idParamSchema } from '../validators/common.validators.js';

export const anomaliesRouter = Router();

anomaliesRouter.use(authenticate);

anomaliesRouter.get(
  '/',
  validate({ query: listarAnomaliasSchema }),
  asyncHandler(controller.listarAnomalias),
);

anomaliesRouter.get(
  '/:id',
  validate({ params: idParamSchema }),
  asyncHandler(controller.buscarAnomalia),
);

anomaliesRouter.patch(
  '/:id/status',
  authorize('ANALYST'),
  validate({ params: idParamSchema, body: alterarStatusSchema }),
  asyncHandler(controller.alterarStatusAnomalia),
);

anomaliesRouter.patch(
  '/:id/assign',
  authorize('ANALYST'),
  validate({ params: idParamSchema, body: atribuirSchema }),
  asyncHandler(controller.atribuirAnomalia),
);

export const recommendationsRouter = Router();

recommendationsRouter.use(authenticate);

recommendationsRouter.get(
  '/',
  validate({ query: listarRecomendacoesSchema }),
  asyncHandler(controller.listarRecomendacoes),
);

recommendationsRouter.get('/summary', asyncHandler(controller.resumoEconomia));
recommendationsRouter.get(
  '/:id',
  validate({ params: idParamSchema }),
  asyncHandler(controller.buscarRecomendacao),
);

recommendationsRouter.patch(
  '/:id/status',
  authorize('ANALYST'),
  validate({ params: idParamSchema, body: alterarStatusSchema }),
  asyncHandler(controller.alterarStatusRecomendacao),
);
