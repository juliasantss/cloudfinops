import type { Request, Response } from 'express';
import * as service from '../services/users.service.js';

export async function listar(req: Request, res: Response) {
  const { page, pageSize } = req.validQuery as { page: number; pageSize: number };
  res.json(await service.listarUsuarios(page, pageSize));
}

export async function alterarPapel(req: Request, res: Response) {
  const { id } = req.validParams as { id: string };
  const usuario = await service.alterarPapel(id, req.body.role, req.user!.id);
  res.json(usuario);
}
