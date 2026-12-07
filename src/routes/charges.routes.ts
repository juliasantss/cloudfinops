/**
 * Rotas de custo. Somente leitura: cobrança vem do provedor, não da
 * aplicação. Permitir edição aqui falsificaria a fatura.
 */
import { Router } from 'express';
import * as controller from '../controllers/charges.controller.js';
import { validate } from '../middlewares/validate.js';
import { asyncHandler } from '../middlewares/asyncHandler.js';
import { authenticate } from '../middlewares/auth.js';
import { listarChargesSchema, resumoSchema } from '../validators/charges.validators.js';

const router = Router();

// Todas as rotas deste recurso exigem autenticação.
router.use(authenticate);

router.get('/', validate({ query: listarChargesSchema }), asyncHandler(controller.listar));
router.get('/summary', validate({ query: resumoSchema }), asyncHandler(controller.resumo));
router.get('/monthly', asyncHandler(controller.serieMensal));
router.get('/by-account', validate({ query: resumoSchema }), asyncHandler(controller.porConta));

export default router;
