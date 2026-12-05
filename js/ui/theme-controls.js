import { initTheme, toggleTheme, getTheme } from './theme.js';
initTheme();
function atualizar(){
  const escuro = getTheme() === 'dark';
  for (const botao of document.querySelectorAll('[data-theme-toggle]')) {
    botao.setAttribute('aria-label', escuro ? 'Ativar tema claro' : 'Ativar tema escuro');
    botao.setAttribute('title', escuro ? 'Tema claro' : 'Tema escuro');
    botao.setAttribute('aria-pressed', String(escuro));
    if (botao.classList.contains('theme-icon')){
      const use = botao.querySelector('use'); if(use)use.setAttribute('href', escuro?'#i-sun':'#i-moon');
    } else botao.textContent = escuro ? '☀ Tema claro' : '◐ Tema escuro';
  }
}
for (const botao of document.querySelectorAll('[data-theme-toggle]')) botao.addEventListener('click', ()=>{toggleTheme();atualizar();});
atualizar();
