
/**
 * Gerenciamento da sessão autenticada e dos
 * perfis de visualização do CloudFinOps.
 *
 * As permissões de acesso são definidas pelo back-end.
 * Os perfis de visualização são autorizados pelo administrador;
 * o papel ADMIN/ANALYST/VIEWER continua controlando as operações.
 */

import {
  VIEW_PROFILES,
  DEFAULT_PROFILE,
  PROFILE_STORAGE_KEY
} from '../config.js';

import {
  getCurrentUser,
  isAuthenticated,
  logout, updateViewProfile
} from '../api/auth.js';

import { el } from './dom.js';

// ==========================================
// 1. SESSÃO AUTENTICADA
// ==========================================

export function getSession() {
  if (!isAuthenticated()) {
    return null;
  }

  const usuario = getCurrentUser();

  if (!usuario) {
    return null;
  }

  return {
    userId: usuario.id,
    name: usuario.name,
    email: usuario.email,
    role: usuario.role,
    jobTitle: usuario.jobTitle || usuario.role,
    team: usuario.team || '',
    profile: getProfileId()
  };
}

export async function endSession() {
  try {
    await logout();
  } finally {
    localStorage.removeItem('cloudfinops:session');
    localStorage.removeItem(PROFILE_STORAGE_KEY);
  }
}

// ==========================================
// 2. PERFIS DE VISUALIZAÇÃO
// ==========================================

export function getProfileId() {
  const user = getCurrentUser();
  const allowed = allowedProfileIds();
  const selected = user?.profile?.toLowerCase();
  return allowed.includes(selected) ? selected : (allowed[0] || DEFAULT_PROFILE);
}

function allowedProfileIds() {
  const user = getCurrentUser();
  return (user?.allowedProfiles || []).map(p => p.toLowerCase()).filter(p => VIEW_PROFILES[p]);
}

export function getProfile() {
  return VIEW_PROFILES[getProfileId()];
}

export async function setProfile(id) {
  if (!allowedProfileIds().includes(id)) return;
  await updateViewProfile(id.toUpperCase());
  window.dispatchEvent(new CustomEvent('profile:change', { detail: { profile: id } }));
}

export function onProfileChange(handler) {
  const ouvinte = (evento) => {
    handler(evento.detail.profile);
  };

  window.addEventListener(
    'profile:change',
    ouvinte
  );

  return () => {
    window.removeEventListener(
      'profile:change',
      ouvinte
    );
  };
}

// ==========================================
// 3. CONTROLES DO CABEÇALHO
// ==========================================

export function mountSessionControls(container) {
  const sessao = getSession();

  if (!sessao) {
    container.replaceChildren(
      el('a', {
        class: 'session__link',
        href: 'login.html',
        text: 'Acessar'
      })
    );

    return;
  }

  const papeis = {
    VIEWER: 'Visualizador',
    ANALYST: 'Analista',
    ADMIN: 'Administrador'
  };

  const seletor = el('select', {
    class: 'session__select',
    'aria-label': 'Perfil de visualização',
    on: {
      change: async (evento) => {
        const select = evento.target; select.disabled = true;
        try { await setProfile(select.value); } catch (error) { alert(error.userMessage || error.message); }
        finally { select.value = getProfileId(); select.disabled = false; }
      }
    }
  },
    ...Object.entries(VIEW_PROFILES).filter(([id]) => allowedProfileIds().includes(id)).map(
      ([id, cfg]) => el('option', {
        value: id,
        text: cfg.label,
        selected: id === getProfileId()
      })
    )
  );

  container.replaceChildren(
    el('span', {
      class: 'session__user'
    },
      el('span', {
        class: 'session__name',
        text: sessao.name
      }),
      el('span', {
        class: 'session__role',
        text: papeis[sessao.role] || sessao.role || ''
      })
    ),

    seletor,

    el('button', {
      type: 'button',
      class: 'session__exit',
      text: 'Sair',
      on: {
        click: async (evento) => {
          const botao = evento.currentTarget;

          botao.disabled = true;
          botao.textContent = 'Saindo…';

          try {
            await endSession();
          } catch (erro) {
            console.warn(
              'Não foi possível confirmar o logout no servidor.',
              erro
            );
          } finally {
            window.location.replace('login.html');
          }
        }
      }
    })
  );
}
