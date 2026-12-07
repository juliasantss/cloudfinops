/**
 * Rota inexistente.
 *
 * Registrado depois de todas as rotas: se a requisição chegou aqui,
 * nenhuma correspondeu. Sem ele, o Express devolveria uma página HTML
 * de erro, quebrando o contrato de resposta JSON da API.
 */
import type { RequestHandler } from 'express';
import { notFound } from '../errors/AppError.js';

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(notFound(`Rota ${req.method} ${req.originalUrl}`, true));
};
