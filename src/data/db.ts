/** Dados do CloudFinOps.
 * Assim como o array "hosts" da aula, usamos objetos em memória.
 * Diferentemente do exemplo, salvamos alterações em api/db.json para
 * os orçamentos e cenários não sumirem ao reiniciar o servidor.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HttpError } from '../HttpError.js';

export type Registro = { id?: string | number; [campo: string]: unknown };
type Banco = Record<string, Registro[] | Record<string, unknown>>;

const arquivo = resolve(dirname(fileURLToPath(import.meta.url)), '../../api/db.json');
export const banco = JSON.parse(readFileSync(arquivo, 'utf8')) as Banco;

// Coleções disponíveis para consulta pelo frontend.
const colecoes = [
  'dataSources', 'monthlySeries', 'charges', 'dailyTotals', 'dailyCharges',
  'resources', 'tagCoverage', 'tagPolicies', 'anomalies', 'recommendations',
  'budgets', 'priceCatalog', 'scenarios', 'users',
];

// Nem toda coleção deve ser alterada: custos e preços são demonstrativos.
const editaveis = [
  'resources', 'tagPolicies', 'anomalies', 'recommendations',
  'budgets', 'scenarios',
];

export function obterColecao(nome: string): Registro[] {
  if (!colecoes.includes(nome)) throw new HttpError('Recurso não encontrado.', 404);
  const dados = banco[nome];
  if (!Array.isArray(dados)) throw new HttpError('Recurso inválido.', 500);
  return dados;
}

export function obterColecaoEditavel(nome: string): Registro[] {
  const dados = obterColecao(nome);
  if (!editaveis.includes(nome)) throw new HttpError('Recurso somente leitura.', 405);
  return dados;
}

export function salvarDados(): void {
  writeFileSync(arquivo, JSON.stringify(banco, null, 2), 'utf8');
}
