/** Controllers de métricas consolidadas. */
import type { Request, Response } from 'express';
import * as service from '../services/metrics.service.js';

export async function finopsScore(req: Request, res: Response) {
  const { month } = req.query as { month?: string };
  res.json(await service.finopsScore(month));
}

export async function overview(req: Request, res: Response) {
  const { month } = req.query as { month?: string };
  res.json(await service.overview(month));
}
