/**
 * Cliente HTTP do CloudFinOps.
 * Centraliza requisições, autenticação, sessão e erros.
 * Este módulo não manipula o DOM.
 */

import {
  API_BASE,
  REQUEST_TIMEOUT,
  RETRY_ATTEMPTS
} from '../config.js';

// ==========================================
// 1. GERENCIAMENTO DA SESSÃO
// ==========================================

const SESSION_KEY = 'cloudfinops.auth';

function readSession() {
  try {
    return JSON.parse(
      sessionStorage.getItem(SESSION_KEY) || '{}'
    );
  } catch {
    return {};
  }
}

export function saveSession(data) {
  const session = {
    ...readSession(),
    ...data
  };

  sessionStorage.setItem(
    SESSION_KEY,
    JSON.stringify(session)
  );
}

export function getAccessToken() {
  return readSession().accessToken || null;
}

export function getRefreshToken() {
  return readSession().refreshToken || null;
}

export function getStoredUser() {
  return readSession().user || null;
}

export function clearSession({ notify = true } = {}) {
  sessionStorage.removeItem(SESSION_KEY);

  if (notify && typeof window !== 'undefined') {
    window.dispatchEvent(
      new Event('cloudfinops:session-expired')
    );
  }
}

// ==========================================
// 2. FORMATO DAS RESPOSTAS
// ==========================================

export function unwrapItem(response) {
  return response?.data ?? response;
}

export function unwrapList(response) {
  if (Array.isArray(response)) {
    return response;
  }

  if (Array.isArray(response?.data)) {
    return response.data;
  }

  throw new ApiError('Formato de lista inválido.', {
    kind: 'http'
  });
}

// ==========================================
// 3. TRATAMENTO DE ERROS
// ==========================================

export class ApiError extends Error {
  constructor(message, {
    kind,
    status = null,
    url = null,
    cause = null,
    code = null,
    details = []
  } = {}) {
    super(message);

    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
    this.url = url;
    this.cause = cause;
    this.code = code;
    this.details = details;
  }

  get userMessage() {
    if (this.kind === 'network') {
      return 'Não foi possível conectar ao servidor.';
    }

    if (this.kind === 'timeout') {
      return 'A API demorou demais para responder.';
    }

    const mensagens = {
      VALIDATION_ERROR: 'Verifique os campos informados.',
      INVALID_CREDENTIALS: 'E-mail ou senha incorretos.',
      UNAUTHORIZED: 'Faça login para continuar.',
      TOKEN_EXPIRED: 'Sua sessão expirou.',
      FORBIDDEN: 'Você não possui permissão para esta ação.',
      NOT_FOUND: 'O recurso solicitado não existe.',
      CONFLICT: 'Já existe um registro com esses dados.',
      UNPROCESSABLE: 'A operação não pôde ser realizada.',
      TOO_MANY_REQUESTS: 'Muitas tentativas. Aguarde alguns minutos.'
    };

    if (mensagens[this.code]) {
      return mensagens[this.code];
    }

    if (this.status === 404) {
      return 'O recurso solicitado não existe.';
    }

    if (this.status >= 500) {
      return 'A API respondeu com erro interno.';
    }

    return this.message;
  }

  get isRetryable() {
    return (
      this.kind === 'network' ||
      this.kind === 'timeout' ||
      this.status >= 500
    );
  }
}

// ==========================================
// 4. PARÂMETROS DE CONSULTA
// ==========================================

export function buildQuery(params = {}) {
  const search = new URLSearchParams();

  const aliases = {
    _sort: 'sort',
    _order: 'order',
    _page: 'page',
    _limit: 'pageSize'
  };

  for (const [chave, valor] of Object.entries(params)) {
    if (
      valor === null ||
      valor === undefined ||
      valor === ''
    ) continue;

    const nome = aliases[chave] || chave;

    if (Array.isArray(valor)) {
      valor.forEach((v) => search.append(nome, v));
    } else {
      search.append(nome, valor);
    }
  }

  const texto = search.toString();

  return texto ? `?${texto}` : '';
}

// ==========================================
// 5. TIMEOUT
// ==========================================

async function fetchComTimeout(url, options) {
  const controlador = new AbortController();

  const relogio = setTimeout(
    () => controlador.abort(),
    REQUEST_TIMEOUT
  );

  try {
    return await fetch(url, {
      ...options,
      signal: controlador.signal
    });
  } catch (erro) {
    if (erro.name === 'AbortError') {
      throw new ApiError('Tempo limite excedido.', {
        kind: 'timeout',
        url,
        cause: erro
      });
    }

    throw new ApiError('Falha de rede.', {
      kind: 'network',
      url,
      cause: erro
    });
  } finally {
    clearTimeout(relogio);
  }
}

// ==========================================
// 6. INTERPRETAÇÃO DA RESPOSTA
// ==========================================

async function readResponse(resposta, url) {
  if (resposta.status === 204) {
    return null;
  }

  const texto = await resposta.text();

  let resultado = null;

  if (texto) {
    try {
      resultado = JSON.parse(texto);
    } catch (erro) {
      throw new ApiError('Resposta inválida da API.', {
        kind: 'http',
        status: resposta.status,
        url,
        cause: erro
      });
    }
  }

  if (!resposta.ok) {
    const error = resultado?.error;

    throw new ApiError(
      error?.message || `HTTP ${resposta.status}`,
      {
        kind: 'http',
        status: resposta.status,
        url,
        code: error?.code,
        details: error?.details || []
      }
    );
  }

  return resultado;
}

// ==========================================
// 7. RENOVAÇÃO AUTOMÁTICA DO TOKEN
// ==========================================

let refreshPromise = null;

async function refreshSession() {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    const refreshToken = getRefreshToken();

    if (!refreshToken) {
      throw new ApiError('Sessão expirada.', {
        kind: 'http',
        status: 401,
        code: 'UNAUTHORIZED'
      });
    }

    const url = `${API_BASE}/auth/refresh`;

    const resposta = await fetchComTimeout(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ refreshToken })
    });

    const resultado = await readResponse(resposta, url);
    const data = unwrapItem(resultado);

    if (!data?.accessToken || !data?.refreshToken) {
      throw new ApiError('Falha ao renovar a sessão.', {
        kind: 'http'
      });
    }

    // Evita restaurar uma sessão encerrada durante o refresh.
    if (getRefreshToken() !== refreshToken) {
      throw new ApiError('A sessão foi alterada.', {
        kind: 'http',
        status: 401
      });
    }

    saveSession({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      ...(data.user ? { user: data.user } : {})
    });

    return data.accessToken;
  })();

  try {
    return await refreshPromise;
  } finally {
    refreshPromise = null;
  }
}

// ==========================================
// 8. NÚCLEO DAS REQUISIÇÕES
// ==========================================

async function request(caminho, {
  method = 'GET',
  body = null,
  params = null,
  retry = true,
  auth = true,
  refreshed = false
} = {}) {

  const url =
    `${API_BASE}${caminho}${params ? buildQuery(params) : ''}`;

  const options = {
    method,
    headers: {}
  };

  if (body !== null) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  const token = auth ? getAccessToken() : null;

  if (token) {
    options.headers.Authorization = `Bearer ${token}`;
  }

  const tentativas =
    retry && method === 'GET'
      ? Math.max(1, RETRY_ATTEMPTS)
      : 1;

  let ultimoErro = null;

  for (
    let tentativa = 1;
    tentativa <= tentativas;
    tentativa += 1
  ) {
    try {
      const resposta = await fetchComTimeout(url, options);

      return await readResponse(resposta, url);

    } catch (erro) {
      ultimoErro = erro instanceof ApiError
        ? erro
        : new ApiError(erro.message, {
            kind: 'network',
            url,
            cause: erro
          });

      if (
        auth &&
        ultimoErro.status === 401 &&
        ultimoErro.code === 'TOKEN_EXPIRED' &&
        !refreshed
      ) {
        try {
          const tokenAtual = getAccessToken();

          // Outra requisição pode já ter renovado o token.
          if (!tokenAtual || tokenAtual === token) {
            await refreshSession();
          }
        } catch (refreshError) {
          clearSession();
          throw refreshError;
        }

        return request(caminho, {
          method,
          body,
          params,
          retry,
          auth,
          refreshed: true
        });
      }

      if (
        auth &&
        ultimoErro.status === 401
      ) {
        clearSession();
        throw ultimoErro;
      }

      const ultimaChance = tentativa === tentativas;

      if (
        ultimaChance ||
        !ultimoErro.isRetryable
      ) {
        throw ultimoErro;
      }

      await new Promise(
        (resolve) => setTimeout(resolve, 300 * tentativa)
      );
    }
  }

  throw ultimoErro;
}

// ==========================================
// 9. MÉTODOS HTTP
// ==========================================

export function get(caminho, params = null, options = {}) {
  return request(caminho, {
    ...options,
    method: 'GET',
    params
  });
}

export function post(caminho, body, options = {}) {
  return request(caminho, {
    ...options,
    method: 'POST',
    body,
    retry: false
  });
}

export function put(caminho, body, options = {}) {
  return request(caminho, {
    ...options,
    method: 'PUT',
    body,
    retry: false
  });
}

export function patch(caminho, body, options = {}) {
  return request(caminho, {
    ...options,
    method: 'PATCH',
    body,
    retry: false
  });
}

export function del(caminho, options = {}) {
  return request(caminho, {
    ...options,
    method: 'DELETE',
    retry: false
  });
}

// ==========================================
// 10. VERIFICAÇÃO DA CONEXÃO
// ==========================================

export async function healthCheck() {
  try {
    await get('/health', null, {
      auth: false
    });

    return {
      online: true,
      error: null
    };
  } catch (erro) {
    return {
      online: false,
      error: erro
    };
  }
}