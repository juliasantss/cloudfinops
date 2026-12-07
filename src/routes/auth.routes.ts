/**
 * Rotas de autenticação.
 *
 * A ordem dos middlewares importa e se lê da esquerda para a direita:
 * limita tentativas, valida a entrada, confirma quem é, executa.
 */
import { Router } from 'express';
import rateLimit from 'express-rate-limit';

import * as controller from '../controllers/auth.controller.js';
import { validate } from '../middlewares/validate.js';
import { asyncHandler } from '../middlewares/asyncHandler.js';
import { authenticate } from '../middlewares/auth.js';
import {
  registerSchema,
  loginSchema,
  refreshSchema,
  updateProfileSchema,
} from '../validators/auth.validators.js';

const router = Router();

/**
 * Limite específico para login e cadastro.
 *
 * Sem ele, nada impede milhares de tentativas de senha por minuto. O
 * limite global da aplicação é alto demais para servir de barreira contra
 * força bruta.
 *
 * `skipSuccessfulRequests` faz o contador subir só em falha: quem acerta
 * a senha não é penalizado.
 */
const limiteDeTentativas = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.',
    },
  },
});

/* --- Públicas --- */

router.post(
  '/register',
  limiteDeTentativas,
  validate({ body: registerSchema }),
  asyncHandler(controller.register),
);

router.post(
  '/login',
  limiteDeTentativas,
  validate({ body: loginSchema }),
  asyncHandler(controller.login),
);

router.post('/refresh', validate({ body: refreshSchema }), asyncHandler(controller.refresh));
router.post('/logout', validate({ body: refreshSchema }), asyncHandler(controller.logout));

/* --- Protegidas --- */

router.get('/me', authenticate, asyncHandler(controller.me));

router.patch(
  '/me/profile',
  authenticate,
  validate({ body: updateProfileSchema }),
  asyncHandler(controller.updateProfile),
);

router.post('/logout-all', authenticate, asyncHandler(controller.logoutAll));

export default router;
