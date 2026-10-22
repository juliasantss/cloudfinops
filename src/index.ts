/** Servidor principal — estrutura semelhante à aula de Express do professor. */
import express, { type ErrorRequestHandler } from 'express';
import morgan from 'morgan';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import router from './routes.js';
import { HttpError } from './HttpError.js';

const app = express();
const PORT = 3000;
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

app.use(morgan('tiny'));
app.use(express.json());
app.use('/api', router);

// O mesmo Express entrega as páginas HTML, CSS e JavaScript já existentes.
app.use(express.static(root, { extensions: ['html'] }));

app.use((_req, res) => {
  res.status(404).json({ message: 'Página ou rota não encontrada.' });
});

// Handler de erro como no exemplo do professor.
const errorHandler: ErrorRequestHandler = (err: unknown, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.code).json({ message: err.message });
    return;
  }
  console.error(err);
  res.status(500).json({ message: 'Erro interno do servidor.' });
};
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`CloudFinOps: http://localhost:${PORT}`);
  console.log(`API: http://localhost:${PORT}/api`);
});
