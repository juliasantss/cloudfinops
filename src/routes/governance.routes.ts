/**
 * Rotas de governança.
 *
 * Consulta é liberada; mudar a política de tags exige ADMIN, porque
 * alterar as chaves obrigatórias muda o cálculo de conformidade de
 * toda a organização.
 */
import { Router } from 'express';
import * as controller from '../controllers/governance.controller.js';
import { validate } from '../middlewares/validate.js';
import { asyncHandler } from '../middlewares/asyncHandler.js';
import { authenticate } from '../middlewares/auth.js';
import { authorize } from '../middlewares/authorize.js';
import {
  listarResourcesSchema,
  criarTagPolicySchema,
  atualizarTagPolicySchema,
} from '../validators/governance.validators.js';
import { idParamSchema } from '../validators/common.validators.js';

export const resourcesRouter = Router();

resourcesRouter.use(authenticate);

resourcesRouter.get(
  '/',
  validate({ query: listarResourcesSchema }),
  asyncHandler(controller.listarResources),
);

export const governanceRouter = Router();

governanceRouter.use(authenticate);

governanceRouter.get('/compliance', asyncHandler(controller.conformidade));
governanceRouter.get('/unallocated', asyncHandler(controller.custoNaoAtribuivel));
governanceRouter.get('/allocation', asyncHandler(controller.alocacaoPorTag));

export const tagPoliciesRouter = Router();

tagPoliciesRouter.use(authenticate);

tagPoliciesRouter.get('/', asyncHandler(controller.listarPoliticas));

tagPoliciesRouter.post(
  '/',
  authorize('ADMIN'),
  validate({ body: criarTagPolicySchema }),
  asyncHandler(controller.criarPolitica),
);

tagPoliciesRouter.put(
  '/:id',
  authorize('ADMIN'),
  validate({ params: idParamSchema, body: atualizarTagPolicySchema }),
  asyncHandler(controller.atualizarPolitica),
);

tagPoliciesRouter.delete(
  '/:id',
  authorize('ADMIN'),
  validate({ params: idParamSchema }),
  asyncHandler(controller.excluirPolitica),
);
