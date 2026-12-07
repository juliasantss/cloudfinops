/**
 * Controllers de orçamento — o recurso com CRUD completo.
 *
 * Os códigos de status seguem o contrato: 201 ao criar, 200 ao atualizar,
 * 204 ao excluir.
 */
import type { Request, Response } from 'express';
import * as service from '../services/budgets.service.js';

export async function listar(req: Request, res: Response) {
  res.json(await service.listar(req.validQuery as never));
}

export async function buscar(req: Request, res: Response) {
  res.json(await service.buscar(req.params.id));
}

export async function criar(req: Request, res: Response) {
  // O autor vem do token, nunca do corpo: senão qualquer um criaria
  // orçamento em nome de outra pessoa.
  const criado = await service.criar(req.body, req.user!.id);
  res.status(201).json(criado);
}

/** PUT: substitui o registro inteiro. */
export async function substituir(req: Request, res: Response) {
  res.json(await service.substituir(req.params.id, req.body));
}

/** PATCH: altera apenas os campos enviados. */
export async function atualizar(req: Request, res: Response) {
  res.json(await service.atualizar(req.params.id, req.body));
}

export async function excluir(req: Request, res: Response) {
  await service.excluir(req.params.id);
  res.status(204).end();
}
