/**
 * Rotas do simulador.
 *
 * Cenário é recurso pessoal: `ownerOrAdmin` garante que ninguém apague o
 * cenário de outra pessoa. Papel sozinho não bastaria — todo analista tem
 * o mesmo papel.
 */
import { Router } from 'express';
import * as controller from '../controllers/scenarios.controller.js';
import { validate } from '../middlewares/validate.js';
import { asyncHandler } from '../middlewares/asyncHandler.js';
import { authenticate } from '../middlewares/auth.js';
import { ownerOrAdmin } from '../middlewares/authorize.js';
import { donoDoCenario } from '../services/scenarios.service.js';
import { criarScenarioSchema } from '../validators/scenarios.validators.js';
import { idParamSchema } from '../validators/common.validators.js';

export const scenariosRouter = Router();

scenariosRouter.use(authenticate);

scenariosRouter.get('/', asyncHandler(controller.listar));

scenariosRouter.post(
  '/',
  validate({ body: criarScenarioSchema }),
  asyncHandler(controller.criar),
);

scenariosRouter.delete(
  '/:id',
  // A validação vem ANTES do ownerOrAdmin de propósito: aquele middleware
  // consulta o banco com o id, e um valor que não é UUID faria o Postgres
  // devolver erro de conversão em vez de 400.
  validate({ params: idParamSchema }),
  ownerOrAdmin((req) => donoDoCenario(req.params.id)),
  asyncHandler(controller.excluir),
);

export const priceCatalogRouter = Router();

priceCatalogRouter.use(authenticate);

priceCatalogRouter.get('/', asyncHandler(controller.listarCatalogo));
priceCatalogRouter.get('/families', asyncHandler(controller.listarFamilias));
