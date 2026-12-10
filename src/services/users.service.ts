import type { Prisma, Role } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { forbidden, notFound } from '../errors/AppError.js';

const CAMPOS_PUBLICOS = {
  id: true,
  name: true,
  email: true,
  role: true,
  profile: true,
  jobTitle: true,
  team: true,
  active: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

export async function listarUsuarios(page: number, pageSize: number) {
  const [usuarios, total] = await prisma.$transaction([
    prisma.user.findMany({
      select: CAMPOS_PUBLICOS,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.user.count(),
  ]);
  return { data: usuarios, meta: { page, pageSize, total } };
}

export async function alterarPapel(id: string, role: Role, administradorId: string) {
  if (id === administradorId) {
    throw forbidden('Você não pode alterar seu próprio papel.');
  }
  const usuario = await prisma.user.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!usuario) throw notFound('Usuário');
  return prisma.user.update({
    where: { id },
    data: { role },
    select: CAMPOS_PUBLICOS,
  });
}
