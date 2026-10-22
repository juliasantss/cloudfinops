/** Rotas CRUD, seguindo o exemplo do professor (Router + métodos HTTP).
 * Uma rota genérica permite atender as coleções do CloudFinOps sem
 * repetir GET, POST, PUT e DELETE para cada uma das 14 coleções.
 */
import { randomUUID } from 'node:crypto';
import { Router, type Request } from 'express';
import { banco, obterColecao, obterColecaoEditavel, salvarDados, type Registro } from './data/db.js';
import { HttpError } from './HttpError.js';

const router = Router();

function validarBody(body: unknown): asserts body is Registro {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError('Envie um objeto JSON válido.', 400);
  }
}

function procurar(dados: Registro[], id: string): Registro {
  const encontrado = dados.find((item) => String(item.id) === id);
  if (!encontrado) throw new HttpError('Registro não encontrado.', 404);
  return encontrado;
}

// Filtros simples por campos, ordenação e limite — usados no site.
function filtrar(dados: Registro[], query: Request['query']): Registro[] {
  let resultado = dados.filter((item) =>
    Object.entries(query).every(([campo, valor]) => {
      if (campo.startsWith('_') || valor === undefined) return true;
      const valores = Array.isArray(valor) ? valor : [valor];
      return valores.some((v) => String(item[campo]) === String(v));
    }),
  );

  if (typeof query._sort === 'string') {
    const campo = query._sort;
    const sentido = query._order === 'desc' ? -1 : 1;
    resultado = [...resultado].sort((a, b) => {
      const x = a[campo];
      const y = b[campo];
      if (typeof x === 'number' && typeof y === 'number') return (x - y) * sentido;
      return String(x ?? '').localeCompare(String(y ?? ''), 'pt-BR', { numeric: true }) * sentido;
    });
  }

  const inicio = Math.max(0, Number(query._start) || 0);
  const limite = query._limit === undefined ? resultado.length : Math.max(0, Number(query._limit) || 0);
  return resultado.slice(inicio, inicio + limite);
}

router.get('/health', (_req, res) => {
  res.json({ ok: true });
});

router.get('/meta', (_req, res) => {
  res.json(banco.meta);
});

router.get('/:colecao', (req, res) => {
  const dados = obterColecao(req.params.colecao);
  res.json(filtrar(dados, req.query));
});

router.get('/:colecao/:id', (req, res) => {
  const dados = obterColecao(req.params.colecao);
  res.json(procurar(dados, req.params.id));
});

router.post('/:colecao', (req, res) => {
  const dados = obterColecaoEditavel(req.params.colecao);
  validarBody(req.body);

  const id = req.body.id ?? randomUUID();
  if (dados.some((item) => String(item.id) === String(id))) {
    throw new HttpError('Já existe um registro com esse ID.', 409);
  }

  const registro = { ...req.body, id };
  dados.push(registro);
  salvarDados();
  res.status(201).json(registro);
});

router.put('/:colecao/:id', (req, res) => {
  const dados = obterColecaoEditavel(req.params.colecao);
  validarBody(req.body);
  const indice = dados.findIndex((item) => String(item.id) === req.params.id);
  if (indice === -1) throw new HttpError('Registro não encontrado.', 404);

  const registro = { ...req.body, id: dados[indice].id };
  dados[indice] = registro;
  salvarDados();
  res.json(registro);
});

router.patch('/:colecao/:id', (req, res) => {
  const dados = obterColecaoEditavel(req.params.colecao);
  validarBody(req.body);
  const registro = procurar(dados, req.params.id);
  const idOriginal = registro.id;
  Object.assign(registro, req.body);
  registro.id = idOriginal;
  salvarDados();
  res.json(registro);
});

router.delete('/:colecao/:id', (req, res) => {
  const dados = obterColecaoEditavel(req.params.colecao);
  const indice = dados.findIndex((item) => String(item.id) === req.params.id);
  if (indice === -1) throw new HttpError('Registro não encontrado.', 404);
  dados.splice(indice, 1);
  salvarDados();
  res.sendStatus(204);
});

export default router;
