/** Controllers de governança e políticas de tag. */
import type { Request, Response } from 'express';
import * as service from '../services/governance.service.js';

export async function listarResources(req: Request, res: Response) {
  res.json(await service.listarResources(req.validQuery as never));
}

export async function conformidade(_req: Request, res: Response) {
  res.json(await service.conformidade());
}

export async function custoNaoAtribuivel(_req: Request, res: Response) {
  res.json(await service.custoNaoAtribuivel());
}

export async function alocacaoPorTag(req: Request, res: Response) {
  const { key } = req.query as { key?: string };
  res.json(await service.alocacaoPorTag(key));
}

/* --- Políticas de tag: CRUD completo, só para administrador --- */

export async function listarPoliticas(_req: Request, res: Response) {
  res.json(await service.listarPoliticas());
}

export async function criarPolitica(req: Request, res: Response) {
  res.status(201).json(await service.criarPolitica(req.body));
}

export async function atualizarPolitica(req: Request, res: Response) {
  res.json(await service.atualizarPolitica(req.params.id, req.body));
}

export async function excluirPolitica(req: Request, res: Response) {
  await service.excluirPolitica(req.params.id);
  res.status(204).end();
}
