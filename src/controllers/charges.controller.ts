/** Controllers de custo. */
import type { Request, Response } from 'express';
import * as service from '../services/charges.service.js';

export async function listar(req: Request, res: Response) {
  // `validQuery` traz os valores já convertidos pelo Zod: "2" vira 2.
  const resultado = await service.listar(req.validQuery as never);
  res.json(resultado);
}

export async function resumo(req: Request, res: Response) {
  const { month } = (req.validQuery ?? {}) as { month?: string };
  res.json(await service.resumo(month));
}

export async function serieMensal(_req: Request, res: Response) {
  res.json(await service.serieMensal());
}

export async function porConta(req: Request, res: Response) {
  const { month } = (req.validQuery ?? {}) as { month?: string };
  res.json(await service.porConta(month));
}
