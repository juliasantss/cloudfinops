/** Controllers do simulador. */
import type { Request, Response } from 'express';
import * as service from '../services/scenarios.service.js';

export async function listar(req: Request, res: Response) {
  // Só os cenários do próprio usuário: o id vem do token.
  res.json(await service.listar(req.user!.id));
}

export async function criar(req: Request, res: Response) {
  res.status(201).json(await service.criar(req.body, req.user!.id));
}

export async function excluir(req: Request, res: Response) {
  await service.excluir(req.params.id);
  res.status(204).end();
}

export async function listarCatalogo(req: Request, res: Response) {
  const { family } = req.query as { family?: string };
  res.json(await service.listarCatalogo(family));
}

export async function listarFamilias(_req: Request, res: Response) {
  res.json(await service.listarFamilias());
}
