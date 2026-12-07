/**
 * Autorização por papel.
 *
 * Autenticação responde "quem é você"; autorização responde "você pode".
 * São middlewares separados porque a segunda só faz sentido depois da
 * primeira, e porque a mesma rota exige papéis diferentes por verbo:
 * qualquer um lê orçamentos, só analista cria.
 */
import type { Request, RequestHandler } from 'express';
import type { Role } from '@prisma/client';
import { forbidden, unauthorized } from '../errors/AppError.js';

/**
 * Hierarquia de papéis. Número maior inclui as permissões dos menores,
 * então `authorize('ANALYST')` também aceita ADMIN.
 *
 * Sem hierarquia, cada rota precisaria listar todos os papéis permitidos,
 * e esquecer um na lista viraria uma falha de acesso silenciosa.
 */
const NIVEL: Record<Role, number> = {
  VIEWER: 1,
  ANALYST: 2,
  ADMIN: 3,
};

export function authorize(papelMinimo: Role): RequestHandler {
  const exigido = NIVEL[papelMinimo];

  return (req, _res, next) => {
    // Defesa contra erro de montagem: authorize sem authenticate antes.
    if (!req.user) return next(unauthorized('Autenticação necessária.'));

    if (NIVEL[req.user.role] < exigido) {
      return next(
        forbidden(`Esta ação exige perfil ${papelMinimo.toLowerCase()} ou superior.`),
      );
    }

    next();
  };
}

/**
 * Verifica se o usuário é dono do registro, ou é administrador.
 *
 * Papel sozinho não basta em recurso pessoal: todo analista tem o mesmo
 * papel, e sem esta checagem um deles apagaria o cenário salvo do outro.
 */
export function ownerOrAdmin(
  obterDonoId: (req: Request) => Promise<string | null>,
): RequestHandler {
  return async (req, _res, next) => {
    try {
      if (!req.user) return next(unauthorized());
      if (req.user.role === 'ADMIN') return next();

      const donoId = await obterDonoId(req);
      if (donoId !== req.user.id) {
        return next(forbidden('Você só pode alterar os próprios registros.'));
      }

      next();
    } catch (erro) {
      next(erro);
    }
  };
}
