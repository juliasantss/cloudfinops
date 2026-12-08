
/** Anomalias persistidas na API. */

import { canWrite } from '../api/auth.js';
import {
  listAnomalies,
  updateAnomalyStatus
} from '../api/anomalies.js';

import { sumBy } from '../core/metrics.js';
import {
  BASELINE_WINDOW_DAYS,
  IMPACT_PROJECTION_DAYS
} from '../config.js';

import { el, mount } from '../ui/dom.js';
import { createStore } from '../ui/state.js';
import {
  mountSessionControls,
  onProfileChange,
  getProfile
} from '../ui/profile.js';

import { initTheme } from '../ui/theme.js';
import { renderKpiStrip } from '../ui/components/kpi.js';
import { filterBar, ALL } from '../ui/components/filterBar.js';

import {
  expander,
  keyValueList,
  badge
} from '../ui/components/expander.js';

import { statusControl } from '../ui/components/statusControl.js';

import {
  loadingState,
  errorState,
  emptyState
} from '../ui/components/emptyState.js';

import {
  buildOptions,
  applyFilters
} from '../ui/filters.js';

import {
  currency,
  delta,
  integer,
  fullDate,
  providerShort,
  categoryLabel
} from '../format.js';

const TONS = {
  'Crítica': 'alert',
  'Alta': 'warn',
  'Média': 'warn',
  'Baixa': null
};

const STATUS_PERMITIDOS = [
  'open',
  'investigating',
  'resolved',
  'dismissed',
  'blocked'
];

const STATUS_LABELS = {
  open: 'Aberta',
  investigating: 'Em análise',
  resolved: 'Resolvida',
  dismissed: 'Ignorada',
  blocked: 'Bloqueada'
};

const store = createStore({
  severity: ALL,
  provider: ALL
});

let dados = null;

async function iniciar() {
  const areas = {
    context: mount('#anom-context'),
    kpis: mount('#anom-kpis'),
    criteria: mount('#anom-criteria'),
    filters: mount('#anom-filters'),
    list: mount('#anom-list')
  };

  areas.kpis.replaceChildren(loadingState());
  areas.list.replaceChildren(loadingState());

  try {
    const salvas = await listAnomalies();

    const severidades = {
      CRITICAL: 'Crítica',
      HIGH: 'Alta',
      MEDIUM: 'Média',
      LOW: 'Baixa'
    };

    const anomalias = salvas.map(a => ({
      ...a,
      status: String(a.status).toLowerCase(),
      severity:
        severidades[String(a.severity).toUpperCase()]
        ?? a.severity
    }));

    dados = { anomalias };

    areas.context.textContent =
      'Anomalias registradas na API · USD';

    areas.criteria.textContent =
      'Recálculo diário indisponível na API atual.';

    desenharTudo(areas);

  } catch (erro) {
    areas.kpis.replaceChildren(
      errorState(erro, () => iniciar())
    );

    areas.list.replaceChildren();
  }
}

function desenharTudo(areas) {
  const filtradas = applyFilters(
    dados.anomalias,
    store.get()
  );

  desenharKpis(areas.kpis);
  desenharFiltros(areas.filters);
  desenharLista(areas.list, filtradas);
}

function desenharKpis(area) {
  const { anomalias } = dados;

  const abertas = anomalias.filter(a =>
    ['open', 'investigating', 'blocked'].includes(a.status)
  );

  const criticas = anomalias.filter(
    a => a.severity === 'Crítica'
  );

  const impacto = sumBy(anomalias, 'monthlyImpact');

  const tratadas = anomalias.length - abertas.length;

  const taxa = anomalias.length
    ? (tratadas / anomalias.length) * 100
    : 0;

  renderKpiStrip(area, [
    {
      label: 'Anomalias registradas',
      value: anomalias.length,
      format: 'integer',
      meta: `${integer(abertas.length)} ainda em aberto`,
      tone: abertas.length > 0 ? 'warn' : 'gain'
    },
    {
      label: 'Impacto projetado',
      value: impacto,
      meta: 'Impacto estimado em 30 dias',
      tone: 'alert'
    },
    {
      label: 'Severidade crítica',
      value: criticas.length,
      format: 'integer',
      meta: criticas[0]
        ? criticas[0].serviceName
        : '—',
      tone: criticas.length ? 'alert' : 'gain'
    },
    {
      label: 'Taxa de tratamento',
      value: taxa,
      format: 'percent',
      meterPct: taxa,
      meta: anomalias.length
        ? 'Anomalias tratadas'
        : 'Sem registros',
      tone: taxa >= 80
        ? 'gain'
        : taxa >= 50
          ? 'warn'
          : null
    }
  ]);
}

function desenharFiltros(area) {
  const criterios = store.get();

  area.replaceChildren(
    el('div', { class: 'filtergroup' },

      el('div', { class: 'filtergroup__row' },

        el('span', {
          class: 'filtergroup__label',
          text: 'Severidade'
        }),

        filterBar({
          options: buildOptions(
            dados.anomalias,
            'severity',
            criterios,
            { allLabel: 'Todas' }
          ),
          active: criterios.severity,
          ariaLabel: 'Filtrar por severidade',
          onChange: v => store.set({ severity: v })
        })
      ),

      el('div', { class: 'filtergroup__row' },

        el('span', {
          class: 'filtergroup__label',
          text: 'Nuvem'
        }),

        filterBar({
          options: buildOptions(
            dados.anomalias,
            'provider',
            criterios,
            {
              allLabel: 'Todas',
              labelFn: providerShort
            }
          ),
          active: criterios.provider,
          ariaLabel: 'Filtrar por provedor',
          onChange: v => store.set({ provider: v })
        })
      )
    )
  );
}

function desenharLista(area, anomalias) {
  if (anomalias.length === 0) {
    area.replaceChildren(
      emptyState({
        title: 'Nenhuma anomalia neste recorte',
        message: 'Nenhuma anomalia disponível para consulta.',
        action: {
          label: 'Limpar filtros',
          onClick: () => store.set({
            severity: ALL,
            provider: ALL
          })
        }
      })
    );

    return;
  }

  const perfil = getProfile();

  const itens = anomalias.map(a => expander({
    title: `${a.serviceName} acima da linha de base`,

    subtitle:
      `${providerShort(a.provider)} · ` +
      `${categoryLabel(a.serviceCategory)} · ` +
      `detectada em ${fullDate(a.date)}`,

    value: el('span', {
      class: `num delta--${
        a.severity === 'Crítica' ? 'alert' : 'up'
      }`,
      text: delta(a.deviationPct)
    }),

    badges: [
      badge(a.severity, TONS[a.severity]),

      a.id && canWrite()
        ? statusControl({
            value: a.status,
            options: STATUS_PERMITIDOS,
            label: `Status da anomalia em ${a.serviceName}`,

            onChange: async novo => {
              await updateAnomalyStatus(a.id, novo);

              a.status = novo;

              desenharKpis(mount('#anom-kpis'));
            }
          })

        : badge(STATUS_LABELS[a.status] ?? a.status)
    ],

    body: () => keyValueList([
      [
        'Linha de base',
        el('span', {},
          `Média de ${BASELINE_WINDOW_DAYS} dias: `,
          el('span', {
            class: 'num',
            text: currency(a.baselineCost)
          }),
          ' por dia'
        )
      ],
      [
        'Custo observado',
        el('span', {
          class: 'num',
          text: `${currency(a.observedCost)} por dia`
        })
      ],
      [
        'Desvio',
        el('span', {
          class: 'num',
          text: delta(a.deviationPct)
        })
      ],
      [
        'Impacto projetado',
        el('span', {
          class: 'num',
          style: { color: 'var(--alert)' },
          text:
            `${currency(a.monthlyImpact)} ` +
            `em ${IMPACT_PROJECTION_DAYS} dias`
        })
      ],
      [
        'Causa provável',
        a.probableCause ?? 'Não informada.'
      ],

      ...(perfil.showTechnicalDetail
        ? [[
            'Identificador',
            el('span', {
              class: 'num',
              text: a.id ?? '—'
            })
          ]]
        : [])
    ])
  }));

  area.replaceChildren(
    el('ul', { class: 'filterlist' },
      ...itens.map(item => el('li', {}, item))
    ),

    el('p', { class: 'costtotal' },

      el('span', {
        text:
          `${anomalias.length} de ` +
          `${dados.anomalias.length} anomalias`
      }),

      el('span', {
        class: 'costtotal__value num',
        text:
          `${currency(sumBy(anomalias, 'monthlyImpact'))} ` +
          'de impacto'
      })
    )
  );
}

document.addEventListener('DOMContentLoaded', () => {
  initTheme();

  const controles = document.querySelector('#session-controls');

  if (controles) {
    mountSessionControls(controles);
  }

  store.subscribe(() => {
    if (!dados) return;

    desenharTudo({
      kpis: mount('#anom-kpis'),
      filters: mount('#anom-filters'),
      list: mount('#anom-list')
    });
  });

  iniciar();

  onProfileChange(() => iniciar());
});
