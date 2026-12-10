import { get, patch, unwrapList } from '../api/client.js';
import { fetchProfile } from '../api/auth.js';
const status = document.querySelector('#users-status');
const list = document.querySelector('#users-list');
const el = (tag, text) => { const node = document.createElement(tag); if (text) node.textContent = text; return node; };
let me;
async function load() {
  const users = unwrapList(await get('/users'));
  list.replaceChildren();
  for (const user of users) {
    const row = el('section'); row.className = 'section';
    row.append(el('h3', user.name), el('p', `${user.email} — ${user.active ? 'Ativo' : 'Sem acesso'}`));
    const label = el('label', 'Permissão: ');
    const select = el('select');
    for (const [value, title] of [['VIEWER','Visualizador (leitura)'], ['ANALYST','Analista (edição)'], ['ADMIN','Administrador']]) {
      const option = el('option', title); option.value = value; select.append(option);
    }
    select.value = user.role; label.append(select); row.append(label);
    const profiles = el("fieldset"); profiles.append(el("legend", "Perfis autorizados"));
    const checks = [];
    for (const [value,title] of [["EXECUTIVE","Executivo"],["FINOPS","FinOps"],["ENGINEERING","Engenharia"]]) {
      const label = el("label"); const input = el("input"); input.type = "checkbox"; input.value = value; input.checked = user.allowedProfiles.includes(value); input.disabled = user.id === me.id; checks.push(input); label.append(input, document.createTextNode(" " + title + " ")); profiles.append(label);
    }
    row.append(profiles);
    const save = el('button', 'Atribuir permissão');
    const revoke = el('button', 'Revogar permissões elevadas');
    const toggle = el('button', user.active ? 'Revogar todo o acesso' : 'Reativar acesso');
    const remove = el('button', 'Excluir todos os perfis');
    const buttons = [save, revoke, toggle, remove];
    remove.onclick = () => { if (confirm('Excluir todos os perfis e bloquear a conta?')) change({ allowedProfiles: [], active: false }); };
    async function change(data) {
      buttons.forEach(b => b.disabled = true);
      try { await patch(`/users/${encodeURIComponent(user.id)}`, data); await load(); status.textContent = 'Acesso atualizado.'; }
      catch (error) { status.textContent = error.userMessage || 'Não foi possível atualizar o acesso.'; buttons.forEach(b => b.disabled = false); }
    }
    save.onclick = () => change({ role: select.value, allowedProfiles: checks.filter(c => c.checked).map(c => c.value) });
    revoke.onclick = () => change({ role: 'VIEWER' });
    toggle.onclick = () => { if (confirm('Confirma a alteração de acesso?')) change(user.active ? { active: false, role: 'VIEWER' } : { active: true, role: 'VIEWER', allowedProfiles: user.allowedProfiles.length ? user.allowedProfiles : ["FINOPS"] }); };
    for (const b of buttons) { b.type = 'button'; b.className = 'btn'; b.disabled = user.id === me.id; row.append(b); }
    select.disabled = user.id === me.id;
    if (select.disabled) row.append(el('p', 'Sua própria conta não pode ser alterada aqui.'));
    list.append(row);
  }
}
try {
  me = await fetchProfile();
  if (me?.role !== 'ADMIN') status.textContent = 'Acesso restrito a administradores.';
  else await load();
} catch (error) { status.textContent = error.userMessage || 'Não foi possível carregar os usuários.'; }
