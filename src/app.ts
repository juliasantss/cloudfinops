/**
 * Configuração do Express.
 *
 * Separado de `index.ts` de propósito: aqui o app é montado mas não
 * escuta porta nenhuma. Isso permite importá-lo em teste e fazer
 * requisições sem subir servidor de verdade.
 *
 * A ordem dos middlewares é a ordem de execução. Trocar duas linhas pode
 * desligar uma proteção sem erro aparente.
 */
import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Efeito colateral proposital: registra as mensagens de validação em
// português. Precisa vir antes dos validadores serem usados.
import './config/zod.js';

import { env, isProduction } from './config/env.js';
import routes from './routes/index.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { notFoundHandler } from './middlewares/notFound.js';

const raizDoProjeto = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export function criarApp(): Express {
  const app = express();

  /**
   * 1. Cabeçalhos de segurança.
   *
   * Primeiro de todos: precisa valer inclusive para as respostas de erro
   * geradas pelos middlewares seguintes.
   */
  app.use(
    helmet({
      // A política padrão do helmet bloquearia o front servido daqui.
      contentSecurityPolicy: isProduction ? undefined : false,
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );

  /**
   * 2. CORS.
   *
   * A origem vem da configuração, nunca `*`. Com curinga, qualquer site
   * poderia chamar a API usando as credenciais do usuário logado.
   */
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((o) => o.trim()),
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  );

  /**
   * 3. Interpretação do corpo.
   *
   * Limite de 100 KB: as requisições da aplicação são pequenas, e sem
   * limite um corpo gigante consumiria a memória do processo.
   */
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: true, limit: '100kb' }));

  /** 4. Registro de requisições. */
  app.use(morgan(isProduction ? 'combined' : 'dev'));

  /** 5. Limite global de requisições, só na API. */
  app.use(
    '/api',
    rateLimit({
      windowMs: env.RATE_LIMIT_WINDOW_MIN * 60 * 1000,
      max: env.RATE_LIMIT_MAX,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        error: {
          code: 'TOO_MANY_REQUESTS',
          message: 'Limite de requisições excedido. Tente novamente em instantes.',
        },
      },
    }),
  );

  /** 6. A API. */
  app.use('/api/v1', routes);

  /**
   * 7. Front-end estático.
   *
   * Servir o front pelo mesmo servidor elimina CORS entre as duas partes
   * e simplifica o deploy: um processo em vez de dois.
   *
   * Vem depois da API, para que `/api/v1/...` nunca seja confundido com
   * um arquivo no disco.
   */
  app.use(express.static(raizDoProjeto, { index: 'index.html', extensions: ['html'] }));

  /** 8. Rota inexistente. */
  app.use(notFoundHandler);

  /**
   * 9. Tratamento de erros.
   *
   * Sempre por último. Registrado antes das rotas, não receberia os
   * erros delas.
   */
  app.use(errorHandler);

  return app;
}
