/**
 * Tratamento centralizado de erros.
 *
 * Único lugar do servidor que monta uma resposta de erro. Nenhum controller
 * precisa saber o formato — todos apenas lançam, e este middleware traduz.
 *
 * O Express reconhece um middleware de erro pela aridade: quatro parâmetros.
 * Remover o `next` o transforma num middleware comum e desliga o tratamento
 * sem nenhum aviso.
 */
import type { ErrorRequestHandler } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import jwt from 'jsonwebtoken';
import { AppError, type ErrorDetail } from '../errors/AppError.js';
import { isProduction } from '../config/env.js';

type Traduzido = {
  statusCode: number;
  code: string;
  message: string;
  details?: ErrorDetail[] | null;
};

/**
 * Traduz erros do Prisma para a linguagem da API.
 *
 * Sem isto, uma violação de chave única vazaria "Unique constraint failed
 * on the fields: (`email`)" para o cliente — mensagem de banco, não de
 * produto, e que revela a estrutura interna das tabelas.
 *
 * Códigos: prisma.io/docs/reference/api-reference/error-reference
 */
function traduzirPrisma(erro: unknown): Traduzido | null {
  if (erro instanceof Prisma.PrismaClientKnownRequestError) {
    switch (erro.code) {
      case 'P2002': {
        const alvo = erro.meta?.target;
        const campos = Array.isArray(alvo) ? alvo.join(', ') : String(alvo ?? '');
        return {
          statusCode: 409,
          code: 'CONFLICT',
          message: campos
            ? `Já existe um registro com este valor em: ${campos}.`
            : 'Este registro já existe.',
        };
      }
      case 'P2025':
        return { statusCode: 404, code: 'NOT_FOUND', message: 'Registro não encontrado.' };
      case 'P2003':
        return {
          statusCode: 409,
          code: 'CONFLICT',
          message: 'Operação recusada: existem registros vinculados a este.',
        };
      case 'P2014':
        return {
          statusCode: 409,
          code: 'CONFLICT',
          message: 'A alteração violaria um vínculo obrigatório entre registros.',
        };
      case 'P2023':
        // Valor com tipo errado para a coluna — na prática, um `:id` que
        // não é UUID. As rotas já barram isso com `idParamSchema`; este
        // caso é a segunda linha de defesa, para o dia em que alguém
        // acrescentar uma rota e esquecer o validador.
        return {
          statusCode: 400,
          code: 'VALIDATION_ERROR',
          message: 'Identificador em formato inválido.',
        };
      default:
        return {
          statusCode: 400,
          code: 'DATABASE_ERROR',
          message: 'A operação no banco de dados não pôde ser concluída.',
        };
    }
  }

  if (erro instanceof Prisma.PrismaClientValidationError) {
    return {
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Dados incompatíveis com o modelo de dados.',
    };
  }

  if (erro instanceof Prisma.PrismaClientInitializationError) {
    return {
      statusCode: 503,
      code: 'DATABASE_UNAVAILABLE',
      message: 'Banco de dados indisponível no momento.',
    };
  }

  return null;
}

/** Converte os problemas do Zod na lista `details` do contrato. */
function traduzirZod(erro: ZodError): Traduzido {
  return {
    statusCode: 400,
    code: 'VALIDATION_ERROR',
    message: 'Dados inválidos.',
    details: erro.issues.map((i) => ({
      field: i.path.join('.') || '(corpo)',
      message: i.message,
    })),
  };
}

function traduzirJwt(erro: unknown): Traduzido | null {
  if (erro instanceof jwt.TokenExpiredError) {
    return { statusCode: 401, code: 'TOKEN_EXPIRED', message: 'Sessão expirada.' };
  }
  if (erro instanceof jwt.JsonWebTokenError) {
    return { statusCode: 401, code: 'UNAUTHORIZED', message: 'Token inválido.' };
  }
  return null;
}

export const errorHandler: ErrorRequestHandler = (erro, req, res, _next) => {
  let statusCode = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'Erro interno no servidor.';
  let details: ErrorDetail[] | null = null;

  if (erro instanceof AppError) {
    ({ statusCode, code, message, details } = erro);
  } else if (erro instanceof ZodError) {
    const t = traduzirZod(erro);
    ({ statusCode, code, message } = t);
    details = t.details ?? null;
  } else {
    const traduzido = traduzirPrisma(erro) ?? traduzirJwt(erro);

    if (traduzido) {
      ({ statusCode, code, message } = traduzido);
    } else if ((erro as { type?: string })?.type === 'entity.parse.failed') {
      statusCode = 400;
      code = 'VALIDATION_ERROR';
      message = 'O corpo da requisição não é um JSON válido.';
    }
  }

  // Defeito inesperado: registra a pilha no servidor, mas não a devolve.
  // Mensagem de erro interno costuma conter caminho de arquivo, nome de
  // tabela ou trecho de consulta.
  if (statusCode >= 500) {
    console.error(`\n[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`);
    console.error((erro as Error)?.stack ?? erro);
  }

  const corpo: Record<string, unknown> = { error: { code, message } };
  if (details) (corpo.error as Record<string, unknown>).details = details;

  // Em desenvolvimento a pilha ajuda a depurar. Em produção, nunca.
  if (!isProduction && statusCode >= 500) {
    (corpo.error as Record<string, unknown>).stack =
      (erro as Error)?.stack?.split('\n').slice(0, 5);
  }

  res.status(statusCode).json(corpo);
};
