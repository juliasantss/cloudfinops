/** Navegação e busca local entre telas — sem bibliotecas extras. */
import { mountSessionControls, getSession } from './profile.js';
import { isAuthenticated, isAdmin, fetchProfile } from '../api/auth.js';

// Proteção das páginas privadas.
const paginaAtual = window.location.pathname.split('/').pop();
const paginasPublicas = ['login.html', 'sobre.html', 'cadastro.html'];

function protegerPagina() {
  if (!paginasPublicas.includes(paginaAtual) && !isAuthenticated()) {
    window.location.replace('login.html');
  }
}

protegerPagina();
if (isAuthenticated()) { try { await fetchProfile(); window.dispatchEvent(new CustomEvent("profile:change", { detail: { profile: getSession()?.profile } })); } catch (error) { console.warn("Não foi possível atualizar a sessão", error); } }

window.addEventListener('pageshow', protegerPagina);
window.addEventListener('cloudfinops:session-expired', protegerPagina);
const paginas = [
  { titulo: 'Visão geral', url: 'dashboard.html', palavras: 'dashboard inicio indicadores resumo' },
  { titulo: 'Custos', url: 'costs.html', palavras: 'servicos despesas historico consumo' },
  { titulo: 'Orçamentos', url: 'budgets.html', palavras: 'metas limite orçamento budget' },
  { titulo: 'Anomalias', url: 'anomalies.html', palavras: 'alertas desvio eventos' },
  { titulo: 'Recomendações', url: 'recommendations.html', palavras: 'economia oportunidade otimizar' },
  { titulo: 'Governança', url: 'governance.html', palavras: 'tags recursos inventario conformidade' },
  { titulo: 'Simulador', url: 'calculator.html', palavras: 'comparacao cloud precos cenarios' },
  { titulo: 'Sobre o projeto', url: 'sobre.html', palavras: 'documentacao curso' },
];

if (isAdmin()) {
  paginas.push({ titulo: 'Usuários e permissões', url: 'users.html', palavras: 'admin acesso perfis gerenciamento' });
  const nav = document.querySelector('.side-links');
  if (nav) {
    const link = document.createElement('a');
    link.className = 'side-link'; link.href = 'users.html';
    link.textContent = 'Usuários e permissões';
    if (paginaAtual === 'users.html') link.setAttribute('aria-current', 'page');
    nav.append(link);
  }
}

function normalize(valor) {
  return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}
const campo = document.querySelector('#quick-search');
const resultados = document.querySelector('#quick-results');
const formulario = document.querySelector('#quick-search-form');

function mostrarResultados() {
  if (!campo || !resultados) return;
  const busca = normalize(campo.value.trim());
  if (!busca) {
    resultados.hidden = true;
    campo.setAttribute('aria-expanded', 'false');
    resultados.replaceChildren();
    return;
  }
  const matches = paginas.filter((p) => normalize(`${p.titulo} ${p.palavras}`).includes(busca));
  resultados.replaceChildren();
  if (!matches.length) {
    const vazio = document.createElement('p');
    vazio.className = 'quick-empty';
    vazio.textContent = 'Nenhuma página encontrada.';
    resultados.append(vazio);
  } else {
    for (const pagina of matches) {
      const a = document.createElement('a');
      a.href = pagina.url;
      a.textContent = pagina.titulo;
      resultados.append(a);
    }
  }
  resultados.hidden = false;
  campo.setAttribute('aria-expanded', 'true');
}
campo?.addEventListener('input', mostrarResultados);
formulario?.addEventListener('submit', (ev) => {
  ev.preventDefault();
  const primeiro = resultados?.querySelector('a');
  if (primeiro) window.location.assign(primeiro.href);
});
document.addEventListener('click', (ev) => {
  if (formulario && !formulario.contains(ev.target)) {
    if (resultados) resultados.hidden = true;
    campo?.setAttribute('aria-expanded', 'false');
  }
});
campo?.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') {
    resultados.hidden = true;
    campo.setAttribute('aria-expanded', 'false');
    campo.blur();
  }
});

const abrir = document.querySelector('[data-open-sidebar]');
const fechar = document.querySelector('[data-close-sidebar]');
const ajustarMenu = (aberto) => {
  document.body.classList.toggle('sidebar-open', aberto);
  abrir?.setAttribute('aria-expanded', String(aberto));
};
abrir?.addEventListener('click', () => ajustarMenu(!document.body.classList.contains('sidebar-open')));
fechar?.addEventListener('click', () => ajustarMenu(false));
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') ajustarMenu(false);
});

const controls = document.querySelector('#session-controls');
if (controls) mountSessionControls(controls);
const session = getSession();
if (session) {
  const title = document.querySelector('#welcome-title');
  const firstName = session.name?.trim().split(/\s+/)[0];
  if (title && firstName) title.textContent = `Olá, ${firstName}!`;
}


// Gestão de usuários: link visível apenas para ADMIN; a API também valida o papel.
if (session?.role === 'ADMIN') {
  const navAdmin = document.querySelector('nav.side-links');
  if (navAdmin && !navAdmin.querySelector('a[href="users.html"]')) {
    const link = document.createElement('a');
    link.href = 'users.html';
    link.className = 'side-link';
    if (paginaAtual === 'users.html') link.setAttribute('aria-current', 'page');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('app-icon');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#i-users');
    svg.appendChild(use);
    const rotulo = document.createElement('span');
    rotulo.textContent = 'Usuários';
    link.append(svg, rotulo);
    const sobre = navAdmin.querySelector('a[href="sobre.html"]');
    navAdmin.insertBefore(link, sobre);
  }
}
