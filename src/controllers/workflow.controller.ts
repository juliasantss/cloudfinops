/** Controllers de anomalias e recomendações. */
import type { Request, Response } from 'express';
import * as service from '../services/workflow.service.js';

/* --- Anomalias --- */

export async function listarAnomalias(req: Request, res: Response) {
  res.json(await service.listarAnomalias(req.validQuery as never));
}

export async function buscarAnomalia(req: Request, res: Response) {
  res.json(await service.buscarAnomalia(req.params.id));
}

export async function alterarStatusAnomalia(req: Request, res: Response) {
  res.json(await service.alterarStatusAnomalia(req.params.id, req.body.status));
}

export async function atribuirAnomalia(req: Request, res: Response) {
  res.json(await service.atribuirAnomalia(req.params.id, req.body.assignedToId));
}

/* --- Recomendações --- */

export async function listarRecomendacoes(req: Request, res: Response) {
  res.json(await service.listarRecomendacoes(req.validQuery as never));
}

export async function buscarRecomendacao(req: Request, res: Response) {
  res.json(await service.buscarRecomendacao(req.params.id));
}

export async function alterarStatusRecomendacao(req: Request, res: Response) {
  res.json(await service.alterarStatusRecomendacao(req.params.id, req.body.status));
}

export async function resumoEconomia(_req: Request, res: Response) {
  res.json(await service.resumoEconomia());
}
