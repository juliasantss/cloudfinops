/**
 * Rotas de orçamento — CRUD completo.
 *
 * Leitura é liberada a qualquer usuário autenticado; escrita exige
 * ANALYST. É a diferença entre ver o orçamento e mexer nele.
 */
import { Router } from 'express';
import * as controller from '../controllers/budgets.controller.js';
import { validate } from '../middlewares/validate.js';
import { asyncHandler } from '../middlewares/asyncHandler.js';
import { authenticate } from '../middlewares/auth.js';
import { authorize } from '../middlewares/authorize.js';
import {
  criarBudgetSchema,
  substituirBudgetSchema,
  atualizarBudgetSchema,
  listarBudgetsSchema,
} from '../validators/budgets.validators.js';
import { idParamSchema } from '../validators/common.validators.js';

const router = Router();

router.use(authenticate);

router.get('/', validate({ query: listarBudgetsSchema }), asyncHandler(controller.listar));
router.get('/:id', validate({ params: idParamSchema }), asyncHandler(controller.buscar));

router.post(
  '/',
  authorize('ANALYST'),
  validate({ body: criarBudgetSchema }),
  asyncHandler(controller.criar),
);

router.put(
  '/:id',
  authorize('ANALYST'),
  validate({ params: idParamSchema, body: substituirBudgetSchema }),
  asyncHandler(controller.substituir),
);

router.patch(
  '/:id',
  authorize('ANALYST'),
  validate({ params: idParamSchema, body: atualizarBudgetSchema }),
  asyncHandler(controller.atualizar),
);

router.delete(
  '/:id',
  authorize('ANALYST'),
  validate({ params: idParamSchema }),
  asyncHandler(controller.excluir),
);

export default router;
