/**
 * Autenticação por JWT.
 *
 * Verifica o token, confirma que o usuário ainda existe e está ativo, e
 * anexa os dados a `req.user` para os controllers usarem.
 *
 * A consulta ao banco em cada requisição é deliberada. O token carrega o
 * estado de quando foi emitido: um usuário desativado há cinco minutos
 * continuaria entrando até o token expirar. Conferir no banco fecha essa
 * janela, ao custo de uma leitura indexada por chave primária.
 */
import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { unauthorized, tokenExpired } from '../errors/AppError.js';

type PayloadAcesso = { sub: string; role: string; type: string };

/** Extrai o token do cabeçalho `Authorization: Bearer <token>`. */
function extrairToken(cabecalho: string | undefined): string | null {
  if (!cabecalho) return null;
  const [esquema, token] = cabecalho.split(' ');
  if (esquema !== 'Bearer' || !token) return null;
  return token;
}

const CAMPOS = {
  id: true,
  name: true,
  email: true,
  role: true,
  profile: true,
  allowedProfiles: true,
  team: true,
  active: true,
} as const;

/**
 * Exige autenticação. Registre nas rotas protegidas.
 *
 *   router.get('/budgets', authenticate, controller.listar);
 */
export const authenticate: RequestHandler = async (req, _res, next) => {
  try {
    const token = extrairToken(req.headers.authorization);
    if (!token) return next(unauthorized('Token de acesso não informado.'));

    let payload: PayloadAcesso;
    try {
      payload = jwt.verify(token, env.JWT_SECRET) as PayloadAcesso;
    } catch (erro) {
      if (erro instanceof jwt.TokenExpiredError) return next(tokenExpired());
      return next(unauthorized('Token inválido.'));
    }

    // `type` impede que um refresh token seja usado como access token.
    // Sem essa marca, o refresh — de vida longa — abriria rotas protegidas.
    if (payload.type !== 'access') return next(unauthorized('Token de tipo incorreto.'));

    const usuario = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: CAMPOS,
    });

    if (!usuario) return next(unauthorized('Usuário não encontrado.'));
    if (!usuario.active) return next(unauthorized('Conta desativada.'));

    req.user = usuario;
    next();
  } catch (erro) {
    next(erro);
  }
};

/**
 * Autenticação opcional: preenche `req.user` quando há token válido, segue
 * adiante quando não há. Útil em rota pública que muda de comportamento
 * para usuário conhecido.
 */
export const authenticateOptional: RequestHandler = async (req, _res, next) => {
  const token = extrairToken(req.headers.authorization);
  if (!token) return next();

  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as PayloadAcesso;
    if (payload.type !== 'access') return next();

    const usuario = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: CAMPOS,
    });

    if (usuario?.active) req.user = usuario;
  } catch {
    // Token inválido em rota opcional não é erro: segue sem usuário.
  }

  next();
};
