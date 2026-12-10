import { getProfile, onProfileChange } from '../ui/profile.js';
/** Painel redesenhado. Consome a MESMA API Express do restante do projeto. */
import { getOverview, listMonthlySeries, listCharges } from '../api/charges.js';
import { listTagPolicies } from '../api/governance.js';
import { isAuthenticated } from '../api/auth.js';
import { listBudgets } from '../api/budgets.js';
import { listAnomalies } from '../api/anomalies.js';
import { listRecommendations } from '../api/recommendations.js';
import { currency, monthLabel, monthFull, shortDate, percent } from '../format.js';
import { sumBy, variationPct } from '../core/metrics.js';
import { CATEGORY_LABELS } from '../config.js';
import { el, svg } from '../ui/dom.js';

const $ = (id) => document.getElementById(id);
const dinheiro = (n) => currency(Number(n) || 0, true);
const icone = (nome) => svg('svg', { class: 'app-icon', 'aria-hidden': 'true' }, svg('use', { href: `#i-${nome}` }));
const span = (classe, valor) => el('span', { class: classe, text: valor });
let payload;

function carregarFalha(erro) {
  const alvo = $('dash-kpis');
  if (!alvo) return;
  alvo.replaceChildren(el('div', { class: 'dashboard-error' },
    el('h2', { text: 'Não foi possível carregar o dashboard' }),
    el('p', { text: `Confirme se o servidor Express está rodando. ${erro?.message || ''}` }),
    el('button', { type: 'button', class: 'action-primary', text: 'Tentar novamente', on: { click: iniciar } })));
  for (const id of ['dash-chart','dash-donut','dash-budgets','dash-alerts','dash-recs','dash-costs','dash-governance']) $(id)?.replaceChildren();
}

async function iniciar() {
  if (!isAuthenticated()) return;
  payload = undefined;
  for (const id of ['dash-kpis','dash-chart','dash-donut','dash-budgets','dash-alerts','dash-recs','dash-costs','dash-governance']) {
    $(id)?.replaceChildren(el('p', {text:'Carregando...'}));
  }
  try {
    const hoje = new Date();
    const mes = (d) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
    const currentMonth = mes(hoje);
    const closedMonth = mes(new Date(hoje.getFullYear(), hoje.getMonth()-1, 1));
    const previousMonth = mes(new Date(hoje.getFullYear(), hoje.getMonth()-2, 1));
    const [overview, serie, cobrancas, orcamentos, anomalias, recomendacoes, politicas] = await Promise.all([
      getOverview({month: closedMonth}),
      listMonthlySeries(),
      listCharges({month: closedMonth}),
      listBudgets({period: currentMonth}),
      listAnomalies(),
      listRecommendations(),
      listTagPolicies(),
    ]);
    const anterior = serie.find(s => s.month === previousMonth);
    const meta = {
      closedMonth, currentMonth, currency: 'USD',
      totals: {potentialSavings: overview.savings.potentialSavings, previousMonthCost: anterior ? Number(anterior.billedCost) : null},
      requiredTagKeys: politicas.filter(p => p.required).map(p => p.key),
    };
    payload = {meta, serie, cobrancas, orcamentos, anomalias, recomendacoes};
    $('dash-context').textContent = `${monthFull(closedMonth)} · último mês calendário encerrado · USD`;
    const periodo = $('top-period')?.querySelector('span');
    if (periodo) periodo.textContent = `Referência: ${closedMonth}`;
    desenharKpis();
    desenharSerie();
    desenharDonut();
    desenharOrcamentos();
    desenharAlertas();
    desenharRecomendacoes();
    desenharCustos();
    desenharGovernanca();
  } catch (erro) {
    console.error('Dashboard:', erro);
    carregarFalha(erro);
  }
}

function cartaKpi({icon,label,value,detail,tone,progress}) {
  const card = el('article', { class: `summary-card ${tone ? `summary-card--${tone}` : ''}` },
    el('div', { class: 'summary-card-top' },
      el('span', {class:'summary-icon'},icone(icon)),
      el('span',{class:'summary-label',text:label})),
    el('div',{class:'summary-value',text:value}),
    el('p',{class:'summary-detail',text:detail}));
  if (Number.isFinite(progress)) {
    const track = el('div',{class:'summary-progress',role:'progressbar','aria-valuenow':Math.round(Math.min(Math.max(progress,0),100)),'aria-valuemin':'0','aria-valuemax':'100','aria-label':label},
       el('span',{style:{width:`${Math.min(Math.max(progress,0),100)}%`}}));
    card.append(track);
  }
  return card;
}
function desenharKpis() {
  const {meta, anomalias, orcamentos, cobrancas} = payload;
  const total = sumBy(cobrancas);
  const saved = meta.totals.potentialSavings;
  const variacao = meta.totals.previousMonthCost > 0 && cobrancas.length ? variationPct(total, meta.totals.previousMonthCost) : null;
  const ativo = anomalias.filter((a) => !['resolved','dismissed'].includes(a.status)).length;
  const totalLimite = sumBy(orcamentos,'amount');
  const totalUsado = sumBy(orcamentos,'consumed');
  const uso = totalLimite>0?100*totalUsado/totalLimite:0;
  const custoDetalhe = variacao === null ? 'Sem período comparável' : `${variacao>0?'+':''}${percent(variacao)} vs. mês anterior`;
  $('dash-kpis').replaceChildren(
    cartaKpi({icon:'wallet',label:'Custo do mês fechado',value:cobrancas.length ? dinheiro(total) : '—',detail:cobrancas.length ? custoDetalhe : 'Sem cobranças no período',tone:variacao>0?'alert':'positive'}),
    cartaKpi({icon:'leaf',label:'Economia potencial',value:dinheiro(saved),detail:`${payload.recomendacoes.length} oportunidades identificadas`,tone:'positive'}),
    cartaKpi({icon:'pie',label:'Uso dos orçamentos',value:totalLimite>0?percent(uso,0):'—',detail:`${dinheiro(totalUsado)} de ${dinheiro(totalLimite)} no mês atual`,tone:uso>90?'warning':'',progress:totalLimite>0?uso:undefined}),
    cartaKpi({icon:'alert',label:'Anomalias em aberto',value:String(ativo),detail:`${anomalias.length} registros no total`,tone:ativo>0?'alert':''}),
  );
}

// Gráfico SVG sem dependências: escalas, grade e pontos vêm do endpoint mensal/diário.
function pathSeries(points) {
  if (points.length===0)return '';
  if (points.length===1)return `M${points[0][0]} ${points[0][1]}`;
  // Curva quadrática com passagem pelos pontos: deixa a linha suave sem falsear o eixo.
  let d=`M ${points[0][0]} ${points[0][1]}`;
  for(let i=1;i<points.length-1;i++){
    const [x,y]=points[i], [nx,ny]=points[i+1];
    d+=` Q ${x} ${y}, ${(x+nx)/2} ${(y+ny)/2}`;
  }
  const [lx,ly]=points[points.length-1];
  d+=` T ${lx} ${ly}`;
  return d;
}
function eixoValor(v) {
  if(v>=1000)return `US$ ${(v/1000).toLocaleString('pt-BR',{maximumFractionDigits:1})} mil`;
  return `US$ ${Math.round(v)}`;
}
function desenharSerie() {
  const modo=$('dash-chart-mode')?.value || 'monthly';
  const holder=$('dash-chart');
  if (modo === 'daily') {
    holder.replaceChildren(el('p',{text:'Série diária indisponível na API atual. Selecione a visão mensal.'}));
    return;
  }
  const diario = false;
  const serie = payload.serie.map(s => ({label:monthLabel(s.month),date:s.month,value:Number(s.billedCost)||0,kind:s.kind}));
  if(!serie.length){holder.replaceChildren(el('p',{text:'Não existem valores para o período.'}));return;}
  const W=820,H=295,L=85,R=20,T=22,B=43;
  const pw=W-L-R, ph=H-T-B;
  const top=Math.max(...serie.map(i=>i.value),1);
  const step=Math.pow(10,Math.floor(Math.log10(top)));
  const max=Math.ceil(top/step)*step || top;
  const pts=serie.map((d,i)=>[L+(serie.length===1?pw/2:(i/(serie.length-1))*pw),T+ph-(d.value/max)*ph]);
  const line=pathSeries(pts);
  const end=pts[pts.length-1];
  const area=`${line} L ${end[0]} ${T+ph} L ${pts[0][0]} ${T+ph} Z`;
  const defs=svg('defs',{},svg('linearGradient',{id:'dash-trend-fill',x1:'0',y1:'0',x2:'0',y2:'1'},
   svg('stop',{offset:'0%','stop-color':'#3184ff','stop-opacity':'0.33'}),
   svg('stop',{offset:'100%','stop-color':'#3184ff','stop-opacity':'0.015'})));
  const graph=svg('svg',{class:'trend-svg',viewBox:`0 0 ${W} ${H}`,role:'img','aria-label':`Tendência ${diario?'diária':'mensal'} de gastos: ${serie.map(s=>`${s.label} ${currency(s.value)}`).join('; ')}`});
  graph.append(defs);
  for(let i=0;i<=4;i++){
    const v=(max*i)/4,y=T+ph-(v/max)*ph;
    graph.append(svg('line',{x1:L,y1:y,x2:W-R,y2:y,class:'graph-grid'}));
    graph.append(svg('text',{x:L-13,y:y+5,'text-anchor':'end',class:'graph-axis',text:eixoValor(v)}));
  }
  graph.append(svg('path',{d:area,fill:'url(#dash-trend-fill)'}));
  graph.append(svg('path',{d:line,fill:'none',stroke:'#388bff','stroke-width':'3.2','stroke-linejoin':'round','stroke-linecap':'round'}));
  const skip=Math.max(1,Math.ceil(serie.length/7));
  for(let i=0;i<serie.length;i++){
    const [x,y]=pts[i];
    if(i%skip===0 || i===serie.length-1){
      graph.append(svg('text',{x,y:H-10,'text-anchor':'middle',class:'graph-axis',text:serie[i].label}));
      graph.append(svg('circle',{cx:x,cy:y,r:4,class:'graph-point'}));
    }
    const hit=svg('circle',{cx:x,cy:y,r:12,fill:'transparent',class:'graph-hit'});
    hit.append(svg('title',{text:`${serie[i].label}: ${currency(serie[i].value)}${serie[i].kind==='forecast'?' (projeção)':''}`}));
    graph.append(hit);
  }
  holder.replaceChildren(graph);
}

function desenharDonut() {
  const holder=$('dash-donut');
  const totais=new Map();
  for(const c of payload.cobrancas){
    const label = CATEGORY_LABELS[c.serviceCategory] || c.serviceCategory || 'Outros';
    totais.set(label,(totais.get(label)||0)+Number(c.billedCost||0));
  }
  const soma=Array.from(totais.values()).reduce((a,b)=>a+b,0);
  const ord=Array.from(totais,([label,value])=>({label,value})).sort((a,b)=>b.value-a.value);
  const top=ord.slice(0,4);
  if(ord.length>4)top.push({label:'Outros',value:ord.slice(4).reduce((a,i)=>a+i.value,0)});
  if(!soma){holder.replaceChildren(el('p',{text:'Sem custos neste período.'}));return;}
  const colors=['#2988ff','#7955ee','#fb8d4d','#25b9a5','#8da0ba'];
  let ate=0;
  const faixas=top.map((t,i)=>{
    const inicio=ate;
    ate+=100*t.value/soma;
    return `${colors[i]} ${inicio.toFixed(4)}% ${ate.toFixed(4)}%`;
  }).join(', ');
  const ring=el('div',{class:'donut-ring',role:'img','aria-label':top.map(t=>`${t.label}: ${percent(100*t.value/soma)}`).join('; '),style:{background:`conic-gradient(${faixas})`}},
    el('div',{class:'donut-middle'},span('donut-number',dinheiro(soma)),span('donut-caption','Custo total')));
  const list=el('ul',{class:'donut-legend'}, ...top.map((t,i)=>el('li',{},
    el('span',{class:'donut-legend-title'},el('i',{style:{backgroundColor:colors[i]}}),t.label),
    span('donut-legend-value',percent(100*t.value/soma,0)) )));
  holder.replaceChildren(ring,list);
}

function itemLinha({icon,title,description,end,href,tone}) {
  return el('a',{class:`dash-list-row ${tone?`dash-list-row--${tone}`:''}`,href},
    el('span',{class:'dash-row-symbol'},icone(icon)),
    el('span',{class:'dash-row-content'},span('dash-row-title',title),span('dash-row-sub',description)),
    ...(end?[span('dash-row-end',end)]:[]),icone('chevron'));
}
function desenharOrcamentos(){
  const area=$('dash-budgets');
  const items=payload.orcamentos.slice(0, getProfile().maxTableRows === 5 ? 2 : getProfile().showTechnicalDetail ? 5 : 3);
  if(!items.length){area.textContent='Nenhum orçamento cadastrado.';return;}
  area.replaceChildren(...items.map((b)=>{
    const usage=Number(b.consumedPct)|| (b.amount?100*Number(b.consumed||0)/Number(b.amount):0);
    const progress=Math.min(100,Math.max(0,usage));
    return el('a',{class:'budget-item',href:'budgets.html'},
      el('div',{class:'budget-first'},span('budget-name',b.name),span('budget-percent',percent(usage,0))),
      el('div',{class:'budget-track',role:'progressbar','aria-label':b.name,'aria-valuemin':0,'aria-valuemax':100,'aria-valuenow':Math.round(progress)},
        el('span',{class:usage>=90?'budget-over':usage>=75?'budget-mid':'',style:{width:`${progress}%`}})),
      span('budget-detail',`${dinheiro(b.consumed)} de ${dinheiro(b.amount)} · projeção ${dinheiro(b.forecast)}`));
  }));
}
function desenharAlertas(){
  const area=$('dash-alerts');
  const list=[...payload.anomalias].sort((a,b)=>String(b.detectedAt||b.date).localeCompare(String(a.detectedAt||a.date)));
  if(!list.length){area.textContent='Nenhuma anomalia detectada.';return;}
  area.replaceChildren(...list.slice(0, getProfile().maxTableRows === 5 ? 2 : getProfile().showTechnicalDetail ? 5 : 3).map(a=>itemLinha({icon:'alert',title:`${a.serviceName} · ${a.severity}`,description:`${shortDate(a.detectedAt||a.date)} · ${a.provider}`,end:a.monthlyImpact?`+ ${dinheiro(a.monthlyImpact)}/mês`:'',href:'anomalies.html',tone:'alert'})));
}
function desenharRecomendacoes(){
  const area=$('dash-recs');
  const list=[...payload.recomendacoes].sort((a,b)=>(b.estimatedMonthlySavings||0)-(a.estimatedMonthlySavings||0));
  if(!list.length){area.textContent='Nenhuma recomendação no período.';return;}
  area.replaceChildren(...list.slice(0, getProfile().maxTableRows === 5 ? 2 : getProfile().showTechnicalDetail ? 5 : 3).map(r=>itemLinha({icon:'bulb',title:r.title,description:`${r.provider} · economia estimada de ${dinheiro(r.estimatedMonthlySavings)}/mês`,href:'recommendations.html',tone:'positive'})));
}
function desenharCustos(){
  const area=$('dash-costs'),filter=$('dash-costs-filter');
  const options=['Todas','AWS','AZURE','GCP'];
  const select=el('select',{'aria-label':'Filtrar custos por provedor'},...options.map((o)=>el('option',{value:o,text:({'Todas':'Todos os provedores','AZURE':'Microsoft Azure','GCP':'Google Cloud'})[o] || o})));
  filter.replaceChildren(select);
  function render(){
    const linhas=select.value==='Todas'?payload.cobrancas:payload.cobrancas.filter(c=>c.provider===select.value);
    const mapa=new Map();
    for(const r of linhas){const chave=`${r.provider}|${r.serviceName}`;mapa.set(chave,(mapa.get(chave)||0)+Number(r.billedCost||0));}
    const arr=Array.from(mapa,([key,value])=>({key,value})).sort((a,b)=>b.value-a.value).slice(0,6);
    if(!arr.length){area.textContent='Sem custos para este filtro.';return;}
    const max=arr[0].value;
    area.replaceChildren(...arr.map(r=>{
      const [provider,service]=r.key.split('|');
      return el('div',{class:'service-line'},
        el('div',{class:'service-line-head'},span('service-title',service),span('service-value',dinheiro(r.value))),
        el('div',{class:'service-meter'},el('span',{style:{width:`${(max>0?100*r.value/max:0).toFixed(2)}%`}})),
        span('service-sub',provider));
    }));
  }
  select.addEventListener('change',render);
  render();
}
function desenharGovernanca(){
 const area=$('dash-governance');
 const required=payload.meta.requiredTagKeys || [];
 area.replaceChildren(el('p',{class:'governance-intro',text:'As tags obrigatórias ajudam a identificar responsáveis, ambientes e custos não alocados.'}),
  el('div',{class:'tags-required'},...required.map(tag=>span('required-tag',tag)), ...(!required.length?[el('p',{text:'Nenhuma tag obrigatória cadastrada.'})]:[])),
  el('a',{href:'governance.html',class:'governance-cta'},'Abrir análise completa de conformidade ',icone('arrow')));
}
$('dash-chart-mode')?.addEventListener('change',()=>{if(payload)desenharSerie();});
iniciar();

onProfileChange(() => { if (payload) { desenharOrcamentos(); desenharAlertas(); desenharRecomendacoes(); desenharCustos(); } });
