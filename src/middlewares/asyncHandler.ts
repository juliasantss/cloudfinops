/**
 * Captura de erro em controller assíncrono.
 *
 * O Express não encaminha rejeição de Promise automaticamente: um `throw`
 * dentro de função async escapa do tratamento central e deixa a requisição
 * pendurada até o timeout, sem resposta e sem registro.
 *
 * Envolver o controller resolve. A alternativa seria repetir try/catch em
 * cada um deles, dezenas de vezes.
 *
 *   router.post('/', asyncHandler(controller.criar));
 */
import type { Request, Response, NextFunction, RequestHandler } from 'express';

type Assincrono = (req: Request, res: Response, next: NextFunction) => Promise<unknown>;

export const asyncHandler =
  (fn: Assincrono): RequestHandler =>
  (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
