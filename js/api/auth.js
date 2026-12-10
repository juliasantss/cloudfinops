// Arquivo: js/api/auth.js (novo arquivo)
import {
  post,
  patch,
  get,
  saveSession,
  clearSession,
  getRefreshToken,
  getStoredUser,
  getAccessToken,
  unwrapItem,
} from './client.js';

export async function login({ email, password }) {
  const response = await post('/auth/login', { email, password }, { auth: false });
  const data = unwrapItem(response);
  saveSession({
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    user: data.user,
  });
  return data.user;
}

export async function register({ name, email, password }) {
  const response = await post('/auth/register', { name, email, password }, { auth: false });
  return unwrapItem(response);
}

export async function logout() {
  const refreshToken = getRefreshToken();
  try {
    if (refreshToken) {
      await post('/auth/logout', { refreshToken }, { auth: false });    }
  } finally {
    clearSession({ notify: false });
  }
}

export async function fetchProfile() {
  const response = await get('/auth/me');
  const user = unwrapItem(response);
  if (user) saveSession({ user });
  return user;
}

export const isAuthenticated = () => Boolean(getAccessToken());
export const getCurrentUser = () => getStoredUser();

/** VIEWER tem acesso somente leitura; ANALYST e ADMIN podem criar/editar. */
export function canWrite(user = getStoredUser()) {
  return user?.role === 'ANALYST' || user?.role === 'ADMIN';
}

export function isAdmin(user = getStoredUser()) {
  return user?.role === 'ADMIN';
}
export async function updateViewProfile(profile) {
  const user = unwrapItem(await patch("/auth/me/profile", { profile }));
  saveSession({ user });
  return user;
}
