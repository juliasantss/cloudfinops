/**
 * Regra de negócio da autenticação.
 *
 * Camada separada dos controllers: aqui não existe `req` nem `res`. O
 * serviço recebe dados e devolve dados ou lança erro — o que o torna
 * testável sem subir servidor e reaproveitável fora de uma rota HTTP.
 *
 * É a mesma separação do Projeto 1.1, onde `core/` não tocava no DOM.
 */
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import type { Prisma, User, ViewProfile } from '@prisma/client';

import { prisma } from '../config/prisma.js';
import { env } from '../config/env.js';
import { conflict, invalidCredentials, unauthorized, notFound, forbidden } from '../errors/AppError.js';
import type { RegisterInput, LoginInput } from '../validators/auth.validators.js';

/** Campos devolvidos ao cliente. `passwordHash` jamais entra nesta lista. */
const CAMPOS_PUBLICOS = {
  id: true,
  name: true,
  email: true,
  role: true,
  profile: true,
  allowedProfiles: true,
  jobTitle: true,
  team: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

export type UsuarioPublico = Prisma.UserGetPayload<{ select: typeof CAMPOS_PUBLICOS }>;

export type ResultadoAutenticacao = {
  user: UsuarioPublico;
  accessToken: string;
  refreshToken: string;
};

/* ------------------------------------------------------------------ */
/* Tokens                                                              */
/* ------------------------------------------------------------------ */

/**
 * Access token: vida curta, enviado em cada requisição.
 *
 * Carrega apenas identificação e papel. Dado volátil como nome ou perfil
 * fica de fora: o token não é atualizável, e um nome alterado continuaria
 * aparecendo desatualizado até expirar.
 */
function gerarAccessToken(usuario: { id: string; role: string }): string {
  return jwt.sign(
    { sub: usuario.id, role: usuario.role, type: 'access' },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN } as jwt.SignOptions,
  );
}

/**
 * Refresh token: vida longa, usado só para renovar o access.
 *
 * Fica registrado no banco porque JWT não pode ser invalidado antes de
 * expirar. Sem o registro, "sair" não encerraria a sessão: o token
 * continuaria aceito por dias.
 */
async function gerarRefreshToken(usuario: { id: string }): Promise<string> {
  const jti = crypto.randomUUID();

  const token = jwt.sign(
    { sub: usuario.id, type: 'refresh', jti },
    env.REFRESH_SECRET,
    { expiresIn: env.REFRESH_EXPIRES_IN } as jwt.SignOptions,
  );

  const { exp } = jwt.decode(token) as { exp: number };

  await prisma.refreshToken.create({
    data: { token, userId: usuario.id, expiresAt: new Date(exp * 1000) },
  });

  return token;
}

async function gerarPar(usuario: { id: string; role: string }) {
  const accessToken = gerarAccessToken(usuario);
  const refreshToken = await gerarRefreshToken(usuario);
  return { accessToken, refreshToken };
}

/* ------------------------------------------------------------------ */
/* Cadastro                                                            */
/* ------------------------------------------------------------------ */

export async function registrar(dados: RegisterInput): Promise<ResultadoAutenticacao> {
  const existente = await prisma.user.findUnique({
    where: { email: dados.email },
    select: { id: true },
  });

  if (existente) throw conflict('Este e-mail já está cadastrado.');

  const passwordHash = await bcrypt.hash(dados.password, env.BCRYPT_ROUNDS);

  // O papel nunca vem do cliente. Se viesse, bastaria enviar
  // `"role": "ADMIN"` no cadastro para virar administrador.
  const usuario = await prisma.user.create({
    data: {
      name: dados.name,
      email: dados.email,
      passwordHash,
      jobTitle: dados.jobTitle,
      team: dados.team,
      role: 'VIEWER',
      profile: 'FINOPS',
    },
    select: CAMPOS_PUBLICOS,
  });

  const tokens = await gerarPar(usuario);
  return { user: usuario, ...tokens };
}

/* ------------------------------------------------------------------ */
/* Login                                                               */
/* ------------------------------------------------------------------ */

/**
 * Hash descartável usado quando o e-mail não existe.
 *
 * A comparação roda mesmo assim. Sem ela, responder antes de qualquer
 * hash tornaria o e-mail inexistente mensuravelmente mais rápido que a
 * senha errada — e cronometrar as respostas revelaria quais e-mails estão
 * cadastrados. É um ataque de temporização.
 */
const HASH_DESCARTAVEL = '$2b$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinv';

export async function autenticar(dados: LoginInput): Promise<ResultadoAutenticacao> {
  const usuario = await prisma.user.findUnique({
    where: { email: dados.email },
    select: { ...CAMPOS_PUBLICOS, passwordHash: true, active: true },
  });

  const confere = await bcrypt.compare(
    dados.password,
    usuario?.passwordHash ?? HASH_DESCARTAVEL,
  );

  if (!usuario || !confere) throw invalidCredentials();
  if (!usuario.active) throw unauthorized('Esta conta está desativada.');

  const { passwordHash: _h, active: _a, ...publico } = usuario;
  const tokens = await gerarPar(publico);

  return { user: publico, ...tokens };
}

/* ------------------------------------------------------------------ */
/* Renovação                                                           */
/* ------------------------------------------------------------------ */

export async function renovar(refreshToken: string): Promise<ResultadoAutenticacao> {
  let payload: { sub: string; type: string };
  try {
    payload = jwt.verify(refreshToken, env.REFRESH_SECRET) as typeof payload;
  } catch {
    throw unauthorized('Refresh token inválido ou expirado.');
  }

  if (payload.type !== 'refresh') throw unauthorized('Token de tipo incorreto.');

  // A assinatura ser válida não basta: o token pode ter sido revogado num
  // logout. Daí a verificação no banco.
  const registro = await prisma.refreshToken.findUnique({
    where: { token: refreshToken },
    select: { id: true, revokedAt: true, expiresAt: true, userId: true },
  });

  if (!registro) throw unauthorized('Refresh token não reconhecido.');
  if (registro.revokedAt) throw unauthorized('Esta sessão foi encerrada.');
  if (registro.expiresAt < new Date()) throw unauthorized('Refresh token expirado.');

  const usuario = await prisma.user.findUnique({
    where: { id: registro.userId },
    select: { ...CAMPOS_PUBLICOS, active: true },
  });

  if (!usuario) throw unauthorized('Usuário não encontrado.');
  if (!usuario.active) throw unauthorized('Esta conta está desativada.');

  /**
   * Rotação: o refresh usado é revogado e um novo é emitido.
   *
   * Cada refresh token serve uma vez só. Se um vazar e o atacante usá-lo,
   * o token legítimo do usuário deixa de funcionar — o que torna o
   * vazamento perceptível em vez de silencioso.
   */
  await prisma.refreshToken.update({
    where: { id: registro.id },
    data: { revokedAt: new Date() },
  });

  const { active: _a, ...publico } = usuario;
  const tokens = await gerarPar(publico);

  return { user: publico, ...tokens };
}

/* ------------------------------------------------------------------ */
/* Sessões                                                             */
/* ------------------------------------------------------------------ */

export async function encerrarSessao(refreshToken: string): Promise<void> {
  // updateMany em vez de update: não lança quando o token não existe.
  // Pedir logout de uma sessão já encerrada não é erro.
  await prisma.refreshToken.updateMany({
    where: { token: refreshToken, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

/** Encerra todas as sessões — troca de senha, conta comprometida. */
export async function encerrarTodasAsSessoes(userId: string): Promise<number> {
  const { count } = await prisma.refreshToken.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return count;
}

export async function buscarPorId(id: string): Promise<UsuarioPublico> {
  const usuario = await prisma.user.findUnique({ where: { id }, select: CAMPOS_PUBLICOS });
  if (!usuario) throw notFound('Usuário');
  return usuario;
}

export async function atualizarPerfilDeVisualizacao(
  id: string,
  profile: ViewProfile,
): Promise<UsuarioPublico> {
  const result = await prisma.user.updateMany({ where: { id, active: true, allowedProfiles: { has: profile } }, data: { profile } });
  if (!result.count) throw forbidden("Perfil não autorizado.");
  return buscarPorId(id);
}

/**
 * Remove tokens expirados ou revogados há mais de 30 dias.
 *
 * Sem limpeza, a tabela cresce indefinidamente: um registro por login,
 * para sempre.
 */
export async function limparTokensAntigos(): Promise<number> {
  const limite = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const { count } = await prisma.refreshToken.deleteMany({
    where: {
      OR: [{ expiresAt: { lt: new Date() } }, { revokedAt: { lt: limite } }],
    },
  });

  return count;
}
