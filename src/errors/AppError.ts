/**
 * Erro da aplicação.
 *
 * Separa erro esperado de defeito. Um e-mail duplicado é esperado e vira
 * 409 com mensagem útil; um `undefined` em lugar errado é defeito e vira
 * 500 genérico, sem vazar a pilha de execução para o cliente.
 *
 * Substitui o HttpError da primeira versão, acrescentando o código de
 * aplicação que o front-end usa para decidir o que fazer.
 */

export type ErrorDetail = { field: string; message: string };

export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details: ErrorDetail[] | null;
  readonly isOperational = true;

  constructor(
    message: string,
    opcoes: { statusCode?: number; code?: string; details?: ErrorDetail[] | null } = {},
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = opcoes.statusCode ?? 500;
    this.code = opcoes.code ?? 'INTERNAL_ERROR';
    this.details = opcoes.details ?? null;
    Error.captureStackTrace(this, this.constructor);
  }
}

/* --- Construtores por situação --------------------------------------- */

export const badRequest = (message = 'Requisição inválida.', details: ErrorDetail[] | null = null) =>
  new AppError(message, { statusCode: 400, code: 'VALIDATION_ERROR', details });

export const unauthorized = (message = 'Autenticação necessária.') =>
  new AppError(message, { statusCode: 401, code: 'UNAUTHORIZED' });

/**
 * Separado de `unauthorized` de propósito: o cliente reage de formas
 * opostas. Com TOKEN_EXPIRED ele renova em silêncio e refaz a requisição;
 * com UNAUTHORIZED apaga a sessão e manda para o login.
 */
export const tokenExpired = (message = 'Sessão expirada.') =>
  new AppError(message, { statusCode: 401, code: 'TOKEN_EXPIRED' });

/**
 * Mensagem genérica de propósito. Distinguir "e-mail não existe" de
 * "senha incorreta" permitiria descobrir quais e-mails estão cadastrados.
 */
export const invalidCredentials = () =>
  new AppError('E-mail ou senha incorretos.', { statusCode: 401, code: 'INVALID_CREDENTIALS' });

export const forbidden = (message = 'Você não tem permissão para esta ação.') =>
  new AppError(message, { statusCode: 403, code: 'FORBIDDEN' });

export const notFound = (recurso = 'Recurso', feminino = false) =>
  new AppError(`${recurso} não ${feminino ? 'encontrada' : 'encontrado'}.`, {
    statusCode: 404,
    code: 'NOT_FOUND',
  });

export const conflict = (message = 'O registro já existe.') =>
  new AppError(message, { statusCode: 409, code: 'CONFLICT' });

export const unprocessable = (message: string, details: ErrorDetail[] | null = null) =>
  new AppError(message, { statusCode: 422, code: 'UNPROCESSABLE', details });
