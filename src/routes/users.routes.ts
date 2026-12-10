import { Router } from 'express';
import * as controller from '../controllers/users.controller.js';
import { authenticate } from '../middlewares/auth.js';
import { authorize } from '../middlewares/authorize.js';
import { validate } from '../middlewares/validate.js';
import { asyncHandler } from '../middlewares/asyncHandler.js';
import { paginacaoSchema, idParamSchema } from '../validators/common.validators.js';
import { alterarPapelSchema } from '../validators/users.validators.js';

const router = Router();
router.use(authenticate);
router.use(authorize('ADMIN'));
router.get('/', validate({ query: paginacaoSchema }), asyncHandler(controller.listar));
router.patch('/:id/role', validate({ params: idParamSchema, body: alterarPapelSchema }), asyncHandler(controller.alterarPapel));
export default router;
