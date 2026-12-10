/**
 * Extensão do tipo Request do Express.
 *
 * O middleware de autenticação anexa o usuário a `req.user`. Sem esta
 * declaração, o TypeScript acusaria "Property 'user' does not exist" em
 * todo controller protegido.
 */
import type { Role, ViewProfile } from '@prisma/client';

export type UsuarioAutenticado = {
  id: string;
  name: string;
  email: string;
  role: Role;
  profile: ViewProfile;
  allowedProfiles: ViewProfile[];
  team: string | null;
  active: boolean;
};

declare global {
  namespace Express {
    interface Request {
      user?: UsuarioAutenticado;
      validQuery?: Record<string, unknown>;
      validParams?: Record<string, unknown>;
    }
  }
}
