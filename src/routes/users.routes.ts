import { Router } from 'express';
import { z } from 'zod';

import { prisma } from '../config/prisma.js';
import * as controller from '../controllers/users.controller.js';

import { authenticate } from '../middlewares/auth.js';
import { authorize } from '../middlewares/authorize.js';
import { validate } from '../middlewares/validate.js';
import { asyncHandler } from '../middlewares/asyncHandler.js';

import {
  badRequest,
  forbidden,
  notFound,
} from '../errors/AppError.js';

import {
  paginacaoSchema,
  idParamSchema,
} from '../validators/common.validators.js';

import {
  alterarPapelSchema,
} from '../validators/users.validators.js';

const router = Router();

// Campos retornados pela API

const fields = {
  id: true,
  name: true,
  email: true,
  role: true,
  active: true,
  profile: true,
  allowedProfiles: true,
} as const;

// Validação dos papéis e perfis autorizados

const schema = z
  .object({
    role: z
      .enum(['ADMIN', 'ANALYST', 'VIEWER'])
      .optional(),

    active: z.boolean().optional(),

    allowedProfiles: z
      .array(
        z.enum([
          'EXECUTIVE',
          'FINOPS',
          'ENGINEERING',
        ])
      )
      .max(3)
      .optional(),
  })
  .strict()
  .refine(
    dados => Object.keys(dados).length > 0
  );

// Autenticação e autorização administrativa

router.use(authenticate);
router.use(authorize('ADMIN'));

// Confirma que o administrador continua ativo

router.use(
  asyncHandler(async (req, _res, next) => {
    const administrador = await prisma.user.findUnique({
      where: {
        id: req.user!.id,
      },
      select: {
        active: true,
        role: true,
      },
    });

    if (
      !administrador?.active ||
      administrador.role !== 'ADMIN'
    ) {
      throw forbidden(
        'Acesso restrito a administradores ativos.'
      );
    }

    next();
  })
);

// Listagem de usuários com paginação

router.get(
  '/',

  validate({
    query: paginacaoSchema,
  }),

  asyncHandler(async (req, res) => {
    const page = Number(req.query.page ?? 1);
    const pageSize = Number(req.query.pageSize ?? 20);

    const [usuarios, total] = await prisma.$transaction([
      prisma.user.findMany({
        select: fields,

        orderBy: [
          { name: 'asc' },
          { id: 'asc' },
        ],

        skip: (page - 1) * pageSize,

        take: pageSize,
      }),

      prisma.user.count(),
    ]);

    res.json({
      data: usuarios,

      meta: {
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize),
      },
    });
  })
);

// Rota original da equipe para alteração de papéis

router.patch(
  '/:id/role',

  validate({
    params: idParamSchema,
    body: alterarPapelSchema,
  }),

  asyncHandler(async (req, _res, next) => {
    if (req.params.id === req.user!.id) {
      throw forbidden(
        'Não é permitido alterar o próprio acesso.'
      );
    }

    next();
  }),

  asyncHandler(controller.alterarPapel)
);

// Gerenciamento completo de usuários e permissões

router.patch(
  '/:id',

  validate({
    params: idParamSchema,
  }),

  asyncHandler(async (req, res) => {
    const parsed = schema.safeParse(req.body);

    if (!parsed.success) {
      throw badRequest(
        'Informe um papel, perfil ou estado válido.'
      );
    }

    // Impede alterações na própria conta

    if (req.params.id === req.user!.id) {
      throw forbidden(
        'Não é permitido alterar o próprio acesso.'
      );
    }

    const result = await prisma.$transaction(
      async tx => {

        // Confirma a autorização do administrador

        const actor = await tx.user.findUnique({
          where: {
            id: req.user!.id,
          },
        });

        if (
          !actor?.active ||
          actor.role !== 'ADMIN'
        ) {
          throw forbidden(
            'Você não possui autorização para esta operação.'
          );
        }

        // Localiza o usuário

        const target = await tx.user.findUnique({
          where: {
            id: req.params.id,
          },
        });

        if (!target) {
          throw notFound('Usuário');
        }

        // Define os perfis autorizados

        const profiles =
          parsed.data.allowedProfiles !== undefined
            ? [...new Set(parsed.data.allowedProfiles)]
            : target.allowedProfiles;

        // Uma conta sem perfis não permanece ativa

        const active =
          profiles.length > 0 &&
          (parsed.data.active ?? target.active);

        // Define o perfil atual

        const profile = profiles.includes(target.profile)
          ? target.profile
          : (profiles[0] ?? target.profile);

        // Define o papel de acesso

        const role =
          parsed.data.role ?? target.role;

        // Atualiza as permissões do usuário

        const updated = await tx.user.update({
          where: {
            id: target.id,
          },

          data: {
            role,
            active,
            profile,
            allowedProfiles: profiles,
          },

          select: fields,
        });

        // Verifica alterações nas permissões

        const papelAlterado =
          role !== target.role;

        const perfilRevogado =
          target.allowedProfiles.some(
            perfil => !profiles.includes(perfil)
          );

        // Revoga tokens de renovação quando necessário

        if (
          !active ||
          papelAlterado ||
          perfilRevogado
        ) {
          await tx.refreshToken.updateMany({
            where: {
              userId: target.id,
              revokedAt: null,
            },

            data: {
              revokedAt: new Date(),
            },
          });
        }

        return updated;
      },

      {
        isolationLevel: 'Serializable',
      }
    );

    res.json(result);
  })
);

export default router;