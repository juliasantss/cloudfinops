import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { authenticate } from '../middlewares/auth.js';
import { authorize } from '../middlewares/authorize.js';
import { asyncHandler } from '../middlewares/asyncHandler.js';
import { badRequest, forbidden, notFound } from '../errors/AppError.js';

const router = Router();
const fields = { id: true, name: true, email: true, role: true, active: true, profile: true, allowedProfiles: true } as const;
const schema = z.object({ role: z.enum(['ADMIN', 'ANALYST', 'VIEWER']).optional(), active: z.boolean().optional(), allowedProfiles: z.array(z.enum(["EXECUTIVE", "FINOPS", "ENGINEERING"])).max(3).optional() }).strict().refine(v => Object.keys(v).length > 0);
router.use(authenticate, authorize('ADMIN'));
router.get('/', asyncHandler(async (_req, res) => {
  res.json(await prisma.user.findMany({ select: fields, orderBy: { name: 'asc' } }));
}));
router.patch('/:id', asyncHandler(async (req, res) => {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Informe um papel ou estado válido.');
  if (req.params.id === req.user!.id) throw forbidden('Não é permitido alterar o próprio acesso.');
  const result = await prisma.$transaction(async tx => {
    const actor = await tx.user.findUnique({ where: { id: req.user!.id } });
    if (!actor?.active || actor.role !== 'ADMIN') throw forbidden();
    const target = await tx.user.findUnique({ where: { id: req.params.id } });
    if (!target) throw notFound('Usuário');
    const profiles = parsed.data.allowedProfiles ? [...new Set(parsed.data.allowedProfiles)] : target.allowedProfiles;
    const active = profiles.length > 0 && (parsed.data.active ?? target.active);
    const profile = profiles.includes(target.profile) ? target.profile : (profiles[0] ?? target.profile);
    const updated = await tx.user.update({ where: { id: target.id }, data: { ...parsed.data, allowedProfiles: profiles, active, profile }, select: fields });
    if (!active) await tx.refreshToken.updateMany({ where: { userId: target.id, revokedAt: null }, data: { revokedAt: new Date() } });
    return updated;
  }, { isolationLevel: 'Serializable' });
  res.json(result);
}));
export default router;
