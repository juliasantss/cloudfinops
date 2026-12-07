/**
 * Validação de entrada com Zod.
 *
 * Roda antes do controller. Se a entrada não bate com o esquema, a
 * requisição para aqui e o controller nunca recebe dado malformado — o que
 * elimina verificação defensiva espalhada pela regra de negócio.
 *
 *   router.post('/', validate({ body: criarBudgetSchema }), controller.criar)
 */
import type { RequestHandler } from 'express';
import type { ZodSchema } from 'zod';
import { badRequest, type ErrorDetail } from '../errors/AppError.js';

type Esquemas = {
  body?: ZodSchema;
  query?: ZodSchema;
  params?: ZodSchema;
};

export function validate(esquemas: Esquemas): RequestHandler {
  return (req, _res, next) => {
    const problemas: ErrorDetail[] = [];

    for (const parte of ['body', 'query', 'params'] as const) {
      const esquema = esquemas[parte];
      if (!esquema) continue;

      const resultado = esquema.safeParse(req[parte]);

      if (resultado.success) {
        // Guarda o dado já convertido: "10" vira 10, "2026-09-01" vira Date.
        // No Express 5, `query` e `params` são somente leitura, então o
        // valor normalizado vai para uma propriedade própria.
        if (parte === 'body') req.body = resultado.data;
        else if (parte === 'query') req.validQuery = resultado.data;
        else req.validParams = resultado.data;
      } else {
        problemas.push(
          ...resultado.error.issues.map((i) => ({
            // Uma regra que vale para o objeto inteiro (um `.refine`) não
            // tem caminho. Sem este rótulo, o campo chegaria vazio ao
            // cliente e ele não saberia a que se refere a mensagem.
            field:
              [parte === 'body' ? null : parte, ...i.path].filter(Boolean).join('.') ||
              '(corpo)',
            message: i.message,
          })),
        );
      }
    }

    if (problemas.length > 0) return next(badRequest('Dados inválidos.', problemas));
    next();
  };
}
