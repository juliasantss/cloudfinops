/** Gerenciamento de usuários e permissões. */

import { fetchProfile } from '../api/auth.js';
import { patch } from '../api/client.js';
import { listarUsuarios } from '../api/admin-users.js';

const papeis = {
  VIEWER: 'Visualizador',
  ANALYST: 'Analista',
  ADMIN: 'Administrador',
};

const perfis = {
  EXECUTIVE: 'Executivo',
  FINOPS: 'FinOps',
  ENGINEERING: 'Engenharia',
};

const tabela = document.querySelector('#users-table-area');
const mensagem = document.querySelector('#users-message');
const anterior = document.querySelector('#users-prev');
const proximo = document.querySelector('#users-next');
const paginaInfo = document.querySelector('#users-pagination');
const contexto = document.querySelector('#users-context');

let page = 1;
const pageSize = 20;
let usuarioAtual = null;
let ocupado = false;

function texto(tag, valor, classe = '') {
  const elemento = document.createElement(tag);
  elemento.textContent = String(valor ?? '');

  if (classe) {
    elemento.className = classe;
  }

  return elemento;
}

function informar(conteudo, erro = false) {
  mensagem.textContent = conteudo;
  mensagem.dataset.error = String(erro);
}

function criarBotao(rotulo) {
  const botao = texto('button', rotulo, 'users-save');
  botao.type = 'button';
  return botao;
}

function linhaUsuario(usuario) {
  const tr = document.createElement('tr');

  const eProprioUsuario =
    usuario.id === usuarioAtual.id;

  const perfisAutorizados =
    Array.isArray(usuario.allowedProfiles)
      ? usuario.allowedProfiles
      : null;

  tr.appendChild(texto('td', usuario.name));

  tr.appendChild(
    texto('td', usuario.email, 'users-email')
  );

  tr.appendChild(
    texto(
      'td',
      perfis[usuario.profile] ||
      usuario.profile ||
      'Não informado'
    )
  );

  tr.appendChild(
    texto('td', usuario.active ? 'Ativo' : 'Inativo')
  );

  // Papel de acesso

  const tdPapel = document.createElement('td');
  const seletor = document.createElement('select');

  seletor.className = 'users-select';

  seletor.setAttribute(
    'aria-label',
    `Papel de ${usuario.name}`
  );

  for (const [role, rotulo] of Object.entries(papeis)) {
    const opcao = document.createElement('option');

    opcao.value = role;
    opcao.textContent = rotulo;

    seletor.appendChild(opcao);
  }

  seletor.value = usuario.role;

  tdPapel.appendChild(seletor);
  tr.appendChild(tdPapel);

  // Perfis autorizados

  const tdPerfis = document.createElement('td');
  const fieldset = document.createElement('fieldset');

  fieldset.appendChild(
    texto('legend', 'Perfis autorizados')
  );

  const checks = [];

  for (const [value, rotulo] of Object.entries(perfis)) {
    const label = document.createElement('label');
    const input = document.createElement('input');

    input.type = 'checkbox';
    input.value = value;

    input.checked =
      perfisAutorizados?.includes(value) ?? false;

    checks.push(input);

    label.append(
      input,
      document.createTextNode(` ${rotulo}`)
    );

    fieldset.appendChild(label);

    fieldset.appendChild(
      document.createElement('br')
    );
  }

  tdPerfis.appendChild(fieldset);

  if (perfisAutorizados === null) {
    tdPerfis.appendChild(
      texto('small', 'Perfis não retornados pela API.')
    );
  }

  tr.appendChild(tdPerfis);

  // Ações administrativas

  const tdAcao = document.createElement('td');

  const salvar = criarBotao('Salvar permissões');

  const revogar = criarBotao(
    'Revogar permissões elevadas'
  );

  const alternar = criarBotao(
    usuario.active
      ? 'Revogar todo o acesso'
      : 'Reativar acesso'
  );

  const excluir = criarBotao(
    'Excluir todos os perfis'
  );

  const retorno = texto(
    'small',
    '',
    'users-feedback'
  );

  retorno.setAttribute('role', 'status');

  const botoes = [
    salvar,
    revogar,
    alternar,
    excluir,
  ];

  function obterPerfisSelecionados() {
    return checks
      .filter(check => check.checked)
      .map(check => check.value);
  }

  function possuiAlteracoes() {
    const papelAlterado =
      seletor.value !== usuario.role;

    const perfisAlterados =
      perfisAutorizados !== null &&
      JSON.stringify(
        obterPerfisSelecionados().sort()
      ) !== JSON.stringify(
        [...perfisAutorizados].sort()
      );

    return papelAlterado || perfisAlterados;
  }

  function atualizarControles() {
    seletor.disabled = eProprioUsuario;

    checks.forEach(check => {
      check.disabled =
        eProprioUsuario ||
        perfisAutorizados === null;
    });

    salvar.disabled =
      eProprioUsuario ||
      !possuiAlteracoes();

    revogar.disabled =
      eProprioUsuario ||
      usuario.role === 'VIEWER';

    alternar.disabled =
      eProprioUsuario ||
      (!usuario.active &&
        perfisAutorizados === null);

    excluir.disabled =
      eProprioUsuario ||
      perfisAutorizados === null;
  }

  async function alterarAcesso(dados) {
    if (eProprioUsuario || ocupado) {
      return;
    }

    ocupado = true;

    botoes.forEach(botao => {
      botao.disabled = true;
    });

    checks.forEach(check => {
      check.disabled = true;
    });

    seletor.disabled = true;
    anterior.disabled = true;
    proximo.disabled = true;

    retorno.textContent = 'Salvando…';

    try {
      await patch(
        `/users/${encodeURIComponent(usuario.id)}`,
        dados
      );

      const carregou = await carregar();

      if (carregou) {
        informar(
          `Permissões de ${usuario.name} atualizadas.`
        );
      } else {
        informar(
          'Permissões salvas, mas a lista não foi atualizada.',
          true
        );
      }

    } catch (erro) {
      retorno.textContent =
        erro.userMessage ||
        erro.message ||
        'Erro ao atualizar o acesso.';

      informar(
        'Não foi possível atualizar as permissões.',
        true
      );

      await carregar();

    } finally {
      ocupado = false;
    }
  }

  seletor.addEventListener('change', () => {
    atualizarControles();
    retorno.textContent = '';
  });

  checks.forEach(check => {
    check.addEventListener('change', () => {
      atualizarControles();
      retorno.textContent = '';
    });
  });

  // Atribuir permissões

  salvar.addEventListener('click', async () => {
    if (eProprioUsuario || !possuiAlteracoes()) {
      return;
    }

    if (!window.confirm(
      `Confirma a alteração das permissões de ${usuario.name}?`
    )) {
      return;
    }

    const dados = {
      role: seletor.value,
    };

    if (perfisAutorizados !== null) {
      dados.allowedProfiles =
        obterPerfisSelecionados();
    }

    await alterarAcesso(dados);
  });

  // Revogar permissões elevadas

  revogar.addEventListener('click', async () => {
    if (!window.confirm(
      `Revogar as permissões elevadas de ${usuario.name}?`
    )) {
      return;
    }

    await alterarAcesso({
      role: 'VIEWER',
    });
  });

  // Bloquear ou reativar usuário

  alternar.addEventListener('click', async () => {
    if (usuario.active) {
      if (!window.confirm(
        `Bloquear o acesso de ${usuario.name}?`
      )) {
        return;
      }

      await alterarAcesso({
        active: false,
        role: 'VIEWER',
      });

    } else {
      if (perfisAutorizados === null) {
        return;
      }

      const selecionados =
        obterPerfisSelecionados();

      if (!selecionados.length) {
        informar(
          'Selecione pelo menos um perfil para reativar a conta.',
          true
        );

        return;
      }

      if (!window.confirm(
        `Reativar a conta de ${usuario.name} com os perfis selecionados?`
      )) {
        return;
      }

      await alterarAcesso({
        active: true,
        role: 'VIEWER',
        allowedProfiles: selecionados,
      });
    }
  });

  // Excluir todos os perfis

  excluir.addEventListener('click', async () => {
    if (!window.confirm(
      `Excluir todos os perfis e bloquear a conta de ${usuario.name}?`
    )) {
      return;
    }

    await alterarAcesso({
      allowedProfiles: [],
      active: false,
      role: 'VIEWER',
    });
  });

  for (const botao of botoes) {
    tdAcao.appendChild(botao);

    tdAcao.appendChild(
      document.createElement('br')
    );
  }

  tdAcao.appendChild(retorno);

  tr.appendChild(tdAcao);

  atualizarControles();

  if (eProprioUsuario) {
    retorno.textContent =
      'Sua própria conta não pode ser alterada aqui.';
  }

  return tr;
}

// Listagem paginada de usuários

async function carregar() {
  informar('Carregando usuários…');

  tabela.replaceChildren();

  anterior.disabled = true;
  proximo.disabled = true;

  try {
    const resposta = await listarUsuarios({
      page,
      pageSize,
    });

    const usuarios = resposta.data || [];

    const total =
      resposta.meta?.total ?? usuarios.length;

    const totalPaginas = Math.max(
      1,
      Math.ceil(total / pageSize)
    );

    contexto.textContent =
      `${total} usuário(s) cadastrado(s)`;

    paginaInfo.textContent =
      `Página ${page} de ${totalPaginas}`;

    anterior.disabled = page <= 1;
    proximo.disabled = page >= totalPaginas;

    if (!usuarios.length) {
      tabela.replaceChildren(
        texto('p', 'Nenhum usuário encontrado.')
      );

      informar('');

      return true;
    }

    const table = document.createElement('table');

    table.className = 'users-table';

    const caption = texto(
      'caption',
      'Usuários cadastrados e suas permissões'
    );

    const thead = document.createElement('thead');

    const cabecalho = document.createElement('tr');

    const colunas = [
      'Nome',
      'E-mail',
      'Visualização',
      'Situação',
      'Papel de acesso',
      'Perfis autorizados',
      'Ações',
    ];

    for (const rotulo of colunas) {
      const th = texto('th', rotulo);

      th.scope = 'col';

      cabecalho.appendChild(th);
    }

    thead.appendChild(cabecalho);

    const tbody = document.createElement('tbody');

    for (const usuario of usuarios) {
      tbody.appendChild(
        linhaUsuario(usuario)
      );
    }

    table.append(
      caption,
      thead,
      tbody
    );

    tabela.replaceChildren(table);

    informar('');

    return true;

  } catch (erro) {
    informar(
      erro.userMessage ||
      erro.message ||
      'Erro ao consultar usuários.',
      true
    );

    tabela.replaceChildren(
      texto('p', 'Não foi possível carregar a lista.')
    );

    return false;
  }
}

// Paginação

anterior.addEventListener('click', () => {
  if (!ocupado && page > 1) {
    page -= 1;
    carregar();
  }
});

proximo.addEventListener('click', () => {
  if (!ocupado) {
    page += 1;
    carregar();
  }
});

// Inicialização e validação da sessão

(async () => {
  anterior.disabled = true;
  proximo.disabled = true;

  try {
    usuarioAtual = await fetchProfile();

    if (usuarioAtual?.role !== 'ADMIN') {
      informar(
        'Acesso restrito a administradores.',
        true
      );

      tabela.replaceChildren();

      contexto.textContent = 'Acesso restrito';

      return;
    }

    await carregar();

  } catch (erro) {
    informar(
      erro.userMessage ||
      erro.message ||
      'Não foi possível validar a sessão.',
      true
    );
  }
})();