
/**
 * Tela de autenticação do CloudFinOps.
 *
 * Realiza login por meio da API Express.
 * Os tokens JWT são gerenciados pela camada api/.
 * As permissões são definidas pelo back-end.
 */

import {
  login,
  isAuthenticated,
  getCurrentUser
} from '../api/auth.js';

import { el, mount } from '../ui/dom.js';

const FORMATO_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function iniciar() {
  const form = mount('#login-form');
  const campoEmail = mount('#login-email');
  const campoSenha = mount('#login-senha');
  const erroEmail = mount('#erro-email');
  const erroSenha = mount('#erro-senha');
  const erroGeral = mount('#login-erro');
  const botao = mount('#login-submit');

  // Verifica se já existe uma sessão autenticada.
  const usuario = getCurrentUser();

  if (isAuthenticated() && usuario) {
    campoEmail.value = usuario.email;

    erroGeral.replaceChildren(
      el('p', { class: 'form__hint' },
        `Sessão ativa como ${usuario.name}. `,
        el('a', {
          href: 'dashboard.html',
          text: 'Ir para o painel'
        })
      )
    );
  }

  // Validação em tempo real.
  campoEmail.addEventListener('input', () => {
    limparErro(campoEmail, erroEmail);
  });

  campoSenha.addEventListener('input', () => {
    limparErro(campoSenha, erroSenha);
  });

  campoEmail.addEventListener('blur', () => {
    const valor = campoEmail.value.trim();

    if (valor && !FORMATO_EMAIL.test(valor)) {
      marcarErro(
        campoEmail,
        erroEmail,
        'Formato de e-mail inválido.'
      );
    }
  });

  // Envio do formulário de login.
  form.addEventListener('submit', async (evento) => {
    evento.preventDefault();

    if (botao.disabled) return;

    erroGeral.replaceChildren();

    limparErro(campoEmail, erroEmail);
    limparErro(campoSenha, erroSenha);

    const email = campoEmail.value.trim().toLowerCase();
    const senha = campoSenha.value;

    let valido = true;

    if (!email) {
      marcarErro(
        campoEmail,
        erroEmail,
        'Informe o e-mail.'
      );

      valido = false;

    } else if (!FORMATO_EMAIL.test(email)) {
      marcarErro(
        campoEmail,
        erroEmail,
        'Formato de e-mail inválido.'
      );

      valido = false;
    }

    if (!senha) {
      marcarErro(
        campoSenha,
        erroSenha,
        'Informe a senha.'
      );

      valido = false;
    }

    if (!valido) {
      form.querySelector('[aria-invalid="true"]')?.focus();
      return;
    }

    // Estado de carregamento.
    botao.disabled = true;
    botao.textContent = 'Entrando…';

    try {
      // Autenticação real com o back-end.
      await login({
        email,
        password: senha
      });

      window.location.replace('dashboard.html');

    } catch (erro) {
      const mensagem =
        erro.userMessage ||
        'Não foi possível realizar o login.';

      erroGeral.replaceChildren(
        el('p', {
          class: 'form__error',
          role: 'alert',
          text: mensagem
        })
      );

      if (erro.code === 'INVALID_CREDENTIALS') {
        campoSenha.value = '';
        campoSenha.focus();
      }

    } finally {
      botao.disabled = false;
      botao.textContent = 'Entrar';
    }
  });
}

// Exibe erros de validação.
function marcarErro(campo, destino, mensagem) {
  campo.setAttribute('aria-invalid', 'true');
  destino.textContent = mensagem;
}

// Remove erros de validação.
function limparErro(campo, destino) {
  campo.removeAttribute('aria-invalid');
  destino.textContent = '';
}

document.addEventListener('DOMContentLoaded', iniciar);
