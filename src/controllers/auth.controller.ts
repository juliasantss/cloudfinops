/**
 * Controllers de autenticação.
 *
 * Papel do controller: ler a requisição, chamar o serviço, montar a
 * resposta. Nenhuma regra de negócio mora aqui.
 *
 * Nenhum try/catch: o `asyncHandler` nas rotas encaminha qualquer erro
 * para o tratamento central.
 */
import type { Request, Response } from 'express';
import * as authService from '../services/auth.service.js';

export async function register(req: Request, res: Response) {
  const resultado = await authService.registrar(req.body);
  res.status(201).json(resultado);
}

export async function login(req: Request, res: Response) {
  const resultado = await authService.autenticar(req.body);
  res.status(200).json(resultado);
}

export async function refresh(req: Request, res: Response) {
  const resultado = await authService.renovar(req.body.refreshToken);
  res.status(200).json(resultado);
}

export async function logout(req: Request, res: Response) {
  await authService.encerrarSessao(req.body.refreshToken);
  // 204 sem corpo: não há o que devolver, e o cliente só precisa saber
  // que a operação foi aceita.
  res.status(204).end();
}

export async function logoutAll(req: Request, res: Response) {
  const encerradas = await authService.encerrarTodasAsSessoes(req.user!.id);
  res.status(200).json({ sessionsEnded: encerradas });
}

/**
 * O middleware já carregou o usuário do banco, então não há nova consulta.
 * É como o cliente restaura a sessão ao recarregar a página.
 */
export async function me(req: Request, res: Response) {
  res.status(200).json(req.user);
}

export async function updateProfile(req: Request, res: Response) {
  const usuario = await authService.atualizarPerfilDeVisualizacao(
    req.user!.id,
    req.body.profile,
  );
  res.status(200).json(usuario);
}
