/** Gestão de usuários. O servidor valida a autorização a cada requisição. */
import { fetchProfile } from '../api/auth.js';
import { listarUsuarios, alterarPapel } from '../api/admin-users.js';

const papéis = {
  VIEWER: 'Visualizador',
  ANALYST: 'Analista',
  ADMIN: 'Administrador',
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

function texto(tag, valor, classe = '') {
  const elemento = document.createElement(tag);
  elemento.textContent = String(valor ?? '');
  if (classe) elemento.className = classe;
  return elemento;
}

function informar(conteudo, erro = false) {
  mensagem.textContent = conteudo;
  mensagem.dataset.error = String(erro);
}

function linhaUsuario(usuario) {
  const tr = document.createElement('tr');
  tr.appendChild(texto('td', usuario.name));
  tr.appendChild(texto('td', usuario.email, 'users-email'));
  const perfil = texto('td', usuario.profile);
  tr.appendChild(perfil);
  const situacao = texto('td', usuario.active ? 'Ativo' : 'Inativo');
  tr.appendChild(situacao);

  const tdPapel = document.createElement('td');
  const seletor = document.createElement('select');
  seletor.className = 'users-select';
  seletor.setAttribute('aria-label', `Papel de ${usuario.name}`);
  for (const [role, rotulo] of Object.entries(papéis)) {
    const opcao = document.createElement('option');
    opcao.value = role;
    opcao.textContent = rotulo;
    seletor.appendChild(opcao);
  }
  seletor.value = usuario.role;
  tdPapel.appendChild(seletor);
  tr.appendChild(tdPapel);

  const tdAcao = document.createElement('td');
  const botao = texto('button', 'Salvar', 'users-save');
  botao.type = 'button';
  botao.disabled = true;
  const retorno = texto('small', '', 'users-feedback');
  retorno.setAttribute('role', 'status');
  tdAcao.append(botao, retorno);
  tr.appendChild(tdAcao);

  const eProprioUsuario = usuario.id === usuarioAtual.id;
  if (eProprioUsuario) {
    seletor.disabled = true;
    retorno.textContent = 'Sua conta';
  }

  seletor.addEventListener('change', () => {
    botao.disabled = eProprioUsuario || seletor.value === usuario.role;
    retorno.textContent = '';
  });

  botao.addEventListener('click', async () => {
    if (eProprioUsuario || seletor.value === usuario.role) return;
    const novoPapel = seletor.value;
    const confirmou = window.confirm(
      `Alterar o acesso de ${usuario.name} de ${papéis[usuario.role]} para ${papéis[novoPapel]}?`
    );
    if (!confirmou) return;
    botao.disabled = true;
    seletor.disabled = true;
    retorno.textContent = 'Salvando…';
    try {
      const atualizado = await alterarPapel(usuario.id, novoPapel);
      usuario.role = atualizado.role;
      seletor.value = atualizado.role;
      retorno.textContent = 'Salvo';
      informar(`Permissão de ${usuario.name} atualizada.`);
    } catch (erro) {
      seletor.value = usuario.role;
      retorno.textContent = erro.userMessage || erro.message || 'Erro ao salvar';
      informar('Não foi possível alterar a permissão.', true);
    } finally {
      seletor.disabled = false;
      botao.disabled = true;
    }
  });
  return tr;
}

async function carregar() {
  informar('Carregando usuários…');
  tabela.replaceChildren();
  anterior.disabled = true;
  proximo.disabled = true;
  try {
    const resposta = await listarUsuarios({ page, pageSize });
    const usuarios = resposta.data || [];
    const total = resposta.meta?.total ?? usuarios.length;
    const totalPaginas = Math.max(1, Math.ceil(total / pageSize));
    contexto.textContent = `${total} usuário(s) cadastrado(s)`;
    paginaInfo.textContent = `Página ${page} de ${totalPaginas}`;
    anterior.disabled = page <= 1;
    proximo.disabled = page >= totalPaginas;

    if (!usuarios.length) {
      tabela.replaceChildren(texto('p', 'Nenhum usuário encontrado.'));
    } else {
      const table = document.createElement('table');
      table.className = 'users-table';
      const caption = texto('caption', 'Usuários cadastrados e seus papéis de acesso');
      const thead = document.createElement('thead');
      const cabecalho = document.createElement('tr');
      for (const rotulo of ['Nome', 'E-mail', 'Visualização', 'Situação', 'Acesso', 'Ação']) {
        const th = texto('th', rotulo);
        th.scope = 'col';
        cabecalho.appendChild(th);
      }
      thead.appendChild(cabecalho);
      const tbody = document.createElement('tbody');
      for (const usuario of usuarios) tbody.appendChild(linhaUsuario(usuario));
      table.append(caption, thead, tbody);
      tabela.replaceChildren(table);
    }
    informar('');
  } catch (erro) {
    informar(erro.userMessage || erro.message || 'Erro ao consultar usuários.', true);
    tabela.replaceChildren(texto('p', 'Não foi possível carregar a lista.'));
  }
}

anterior.addEventListener('click', () => {
  if (page > 1) { page -= 1; carregar(); }
});
proximo.addEventListener('click', () => { page += 1; carregar(); });

(async () => {
  try {
    usuarioAtual = await fetchProfile();
    if (usuarioAtual?.role !== 'ADMIN') {
      informar('Acesso restrito a administradores.', true);
      tabela.replaceChildren();
      return;
    }
    await carregar();
  } catch (erro) {
    informar(erro.userMessage || erro.message || 'Não foi possível validar a sessão.', true);
  }
})();
