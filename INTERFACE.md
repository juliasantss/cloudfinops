# CloudFinOps — interface escura minimalista

## O que mudou

O backend **não foi alterado**: a API continua no Express com TypeScript (`src/`), usando `api/db.json`.

- **Página principal e dashboard** redesenhados no estilo FinOps: menu lateral, indicadores, gráfico de linha SVG, gráfico de rosca, orçamentos, anomalias, recomendações, custos por serviço e governança.
- **Demais telas** reutilizam o novo menu e a barra superior, mantendo seus scripts de dados e as operações CRUD existentes.
- **Busca no cabeçalho** localiza páginas do próprio CloudFinOps (não faz pesquisa de recursos na nuvem).
- **Alternância de tema** claro/escuro. O padrão é escuro.
- **Responsividade:** o menu lateral recolhe em telas menores.
- O índice explicativo original foi preservado como `sobre.html` e atualizado.

## Dados

O layout se inspira no template fornecido, mas os valores vêm dos dados sintéticos da API. O conjunto atualmente usa **USD**. Por isso, a interface mostra **US$**, e não R$, e as cifras não são iguais às da imagem conceitual. As séries mensal e diária permitem alterar a visualização do gráfico.

## Instalar no repositório Git existente

**Recomendado:** use o ZIP `cloudfinops-interface-patch.zip` (somente a interface), e não substitua sua pasta `src/`.

```bash
cd ~/cloudfinops
git checkout -b feat/dashboard-dark
unzip -o ~/Downloads/cloudfinops-interface-patch.zip -d .
npm install
npm run dev
```

> Adapte o caminho do ZIP caso o navegador tenha salvado em outra pasta. Abra `http://localhost:3000`.

Se preferir começar com uma cópia isolada, extraia o ZIP `cloudfinops-dashboard-real.zip` e execute `npm install` e `npm run dev` na pasta extraída, onde fica o `package.json`.

### Conferir antes do commit

```bash
git status
git add .
git diff --cached --stat
git commit -m "style: implementar dashboard dark responsivo"
git push -u origin feat/dashboard-dark
```

Depois é possível abrir um pull request para a `main`. Não envie `node_modules/`.

## Arquivos da interface

- `css/app.css`: layout, paleta e responsividade.
- `css/styles.css`: carrega a camada visual nova.
- `js/pages/dashboard-modern.js`: integra os indicadores e gráficos à API atual.
- `js/ui/app-shell.js`: busca local, menu móvel, controle de sessão.
- `js/ui/theme.js` e `js/ui/theme-controls.js`: tema escuro/claro.
- HTML das telas: nova barra superior e navegação lateral.
- `sobre.html`: material informativo que antes ficava em `index.html`.

## Observações

- A tela de acesso é demonstrativa, sem autenticação no servidor.
- Não foram acrescentados React, Chart.js, frameworks CSS nem bibliotecas novas.
- Para produção, ainda seriam necessários autenticação, armazenamento adequado e outras medidas de segurança.
