import { register } from '../api/auth.js';

const form = document.querySelector('#cadastro-form');
const nome = document.querySelector('#cadastro-nome');
const email = document.querySelector('#cadastro-email');
const senha = document.querySelector('#cadastro-senha');
const confirmarSenha = document.querySelector('#cadastro-confirmar-senha');
const erro = document.querySelector('#cadastro-erro');
const sucesso = document.querySelector('#cadastro-sucesso');
const botao = document.querySelector('#cadastro-submit');

function mostrarErro(mensagem) {
  erro.textContent = mensagem;
  erro.hidden = false;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();

  erro.hidden = true;
  sucesso.hidden = true;

  const name = nome.value.trim();
  const emailValue = email.value.trim();
  const password = senha.value;

  if (!name || !emailValue || !password || !confirmarSenha.value) {
    mostrarErro('Preencha todos os campos.');
    return;
  }

  if (!email.validity.valid) {
    mostrarErro('Informe um e-mail válido.');
    return;
  }

  if (
    password.length < 8 ||
    !/[a-zA-Z]/.test(password) ||
    !/[0-9]/.test(password)
  ) {
    mostrarErro(
      'A senha deve conter pelo menos 8 caracteres, uma letra e um número.'
    );
    return;
  }

  if (new TextEncoder().encode(password).length > 72) {
    mostrarErro('A senha não pode ultrapassar 72 bytes.');
    return;
  }

  if (password !== confirmarSenha.value) {
    mostrarErro('As senhas não coincidem.');
    return;
  }

  botao.disabled = true;
  botao.textContent = 'Cadastrando...';

  try {
    await register({
      name,
      email: emailValue,
      password
    });

    form.reset();

    sucesso.textContent =
      'Conta criada com sucesso! Você já pode entrar.';

    sucesso.hidden = false;
    botao.textContent = 'Conta criada';

  } catch (error) {
    mostrarErro(
      error.userMessage ||
      'Não foi possível realizar o cadastro. Tente novamente.'
    );

    botao.disabled = false;
    botao.textContent = 'Criar conta';
  }
});