# Back-end — CloudFinOps

API REST em Express 4 + TypeScript, com Prisma/PostgreSQL, autenticação JWT
e controle de acesso por papel.

---

## 1. Decisão de arquitetura

A regra que organiza o código é uma só:

> **Serviço nenhum conhece `req` ou `res`.**

É a mesma separação do Projeto 1.1, onde `api/` e `core/` nunca tocavam o
DOM. Aqui a tradução é: quem sabe o que é uma requisição HTTP são os
*controllers*; quem sabe a regra de negócio são os *services*. Um serviço
recebe valores e devolve valores — por isso ele pode ser chamado por uma
rota, por um script de linha de comando ou por um teste, sem mudar nada.

O fluxo de cada requisição:

```
requisição
   ↓
middlewares globais        helmet, cors, json, morgan, rate limit
   ↓
rota                       diz QUEM pode e QUAL o formato
   ↓  authenticate         confere o token, carrega req.user
   ↓  authorize('ANALYST') confere o papel
   ↓  validate({ body })   confere e normaliza os dados (Zod)
   ↓
controller                 lê a requisição, chama o serviço, monta a resposta
   ↓
service                    regra de negócio, sem HTTP
   ↓
Prisma                     SQL
   ↓
errorHandler               qualquer erro que suba vira JSON padronizado
```

Nenhum `try/catch` nos controllers: o `asyncHandler` captura a promessa
rejeitada e entrega ao `errorHandler`. Isso existe porque o Express 4 não
captura erros de função `async` sozinho — sem esse embrulho, uma falha no
banco derrubaria o processo em vez de virar um 500 tratado.

---

## 2. Estrutura de pastas

```
cloudfinops/
├── prisma/
│   ├── schema.prisma          12 modelos, enums e relacionamentos
│   └── seed.ts                administrador inicial
├── src/
│   ├── config/
│   │   ├── env.ts             lê e valida as variáveis de ambiente
│   │   ├── prisma.ts          cliente único do Prisma
│   │   └── zod.ts             mensagens de validação em português
│   ├── errors/
│   │   └── AppError.ts        erro de negócio com status e código
│   ├── middlewares/
│   │   ├── asyncHandler.ts    captura erros de rota async
│   │   ├── auth.ts            confere o JWT
│   │   ├── authorize.ts       confere o papel
│   │   ├── errorHandler.ts    transforma qualquer erro em JSON
│   │   ├── notFound.ts        404 de rota inexistente
│   │   └── validate.ts        validação com Zod
│   ├── validators/            esquemas Zod, um por área
│   ├── services/              regra de negócio, sem HTTP
│   ├── controllers/           tradução entre HTTP e serviço
│   ├── routes/                quem pode acessar o quê
│   ├── types/
│   │   └── express.d.ts       campos que adicionamos ao Request
│   ├── app.ts                 monta o Express
│   └── index.ts               sobe o servidor
├── .env.example
├── docker-compose.yml
├── requests.http          todas as rotas prontas para o REST Client
└── testes.ps1             bateria de 59 verificações
```

---

## 3. O que cada arquivo faz

### Configuração

| Arquivo | Responsabilidade |
|---|---|
| `src/config/env.ts` | Lê o `.env` e valida com Zod. Se `JWT_SECRET` tiver menos de 32 caracteres, ou se for igual ao `REFRESH_SECRET`, o processo **encerra na partida** com a lista do que está errado. Vale mais falhar ao subir do que descobrir em produção que a assinatura dos tokens era fraca. |
| `src/config/zod.ts` | Registra as mensagens de validação do Zod em português. Sem isso, o usuário final receberia "Number must be greater than 0" no meio de uma API em português. Traduzir aqui evita escrever mensagem manual em cada campo de cada esquema. |
| `src/config/prisma.ts` | Cria **um** `PrismaClient` para o processo inteiro e o prende ao `globalThis`. Sem isso, cada recarga do `tsx watch` abriria um pool novo de conexões e o Postgres recusaria conexões depois de algumas dezenas de salvamentos. |

### Erros

| Arquivo | Responsabilidade |
|---|---|
| `src/errors/AppError.ts` | Classe de erro que carrega `statusCode`, `code` e `details`. Construtores prontos: `badRequest`, `unauthorized`, `invalidCredentials`, `forbidden`, `notFound`, `conflict`, `unprocessable`. A marca `isOperational` separa "erro previsto" (orçamento não existe) de "defeito" (banco fora do ar) — só o segundo vira log de severidade alta. |

### Middlewares

| Arquivo | Responsabilidade |
|---|---|
| `asyncHandler.ts` | Embrulha a rota e encaminha a promessa rejeitada ao `next`. |
| `auth.ts` | Lê `Authorization: Bearer`, confere a assinatura, exige `type === 'access'` (um refresh token não abre rota protegida) e **consulta o banco** para carregar o usuário. A consulta existe para que um usuário desativado perca acesso na hora, sem esperar o token expirar. |
| `authorize.ts` | `authorize('ANALYST')` compara níveis: VIEWER 1 < ANALYST 2 < ADMIN 3. `ownerOrAdmin()` deixa passar o dono do registro ou um administrador. |
| `validate.ts` | Valida `body`, `query` e `params` com Zod. Os valores já convertidos (número, data, booleano) vão para `req.validQuery` e `req.validParams` — o Express 5 tornou `req.query` somente leitura, então gravar ali quebraria. |
| `errorHandler.ts` | Único lugar que monta resposta de erro. Traduz os códigos do Prisma (`P2002` duplicado → 409, `P2025` ausente → 404, `P2003` chave estrangeira → 409), `ZodError` → 422, token expirado → 401 com código próprio. Em produção, remove o stack e registra os 5xx no servidor. |
| `notFound.ts` | Rota inexistente vira 404 com o método e o caminho na mensagem. |

### Validadores

Um arquivo por área (`auth`, `budgets`, `charges`, `governance`,
`scenarios`, `workflow`) mais `common.validators.ts` com os pedaços
reaproveitados: paginação, `uuidParam`, `mesSchema` (`AAAA-MM`).

Os esquemas também **normalizam**: `email` vira minúsculo e sem espaços,
`page` e `pageSize` chegam como texto e saem como número com teto. O teto
existe porque `?pageSize=1000000` sem limite é um jeito fácil de derrubar o
servidor.

A senha exige 8 caracteres, uma letra e um número, e no máximo 72 bytes —
o bcrypt ignora silenciosamente o que passa disso, e uma senha cortada sem
aviso é pior do que uma senha recusada com aviso.

### Serviços

| Arquivo | O que resolve |
|---|---|
| `auth.service.ts` | Cadastro, login, renovação com rotação, logout. Detalhado na seção 5. |
| `charges.service.ts` | Somas e agrupamentos de custo. Usa `groupBy` e `aggregate` do Prisma: a conta é feita **no banco**, não trazendo linhas para somar em JavaScript. Com 12 meses de dados reais a diferença é de segundos. Campos de ordenação ficam numa lista permitida — assim `?sort=passwordHash` devolve 422, não 500. |
| `budgets.service.ts` | CRUD e, principalmente, o cálculo. `consumed` e `forecast` **não são colunas**: são derivados das cobranças a cada leitura. Guardá-los criaria duas fontes de verdade que divergem no primeiro mês. `filtroDoEscopo()` traduz o escopo do orçamento (provedor, conta, categoria, tag) em filtro de cobrança. `forecastConfidence` sai como `low` antes do sétimo dia do mês, porque projetar o mês inteiro com três dias de dados é chute. |
| `workflow.service.ts` | Anomalias e recomendações no mesmo arquivo: têm o mesmo ciclo de vida. `TRANSICOES` é a máquina de estados — `RESOLVED` não volta para `OPEN`. `ORDEM_SEVERIDADE` é um vetor explícito porque ordenar o enum daria ordem alfabética (CRITICAL, HIGH, LOW, MEDIUM), que não é a ordem de gravidade. `resumoEconomia()` conta como economia potencial só o que está `OPEN`, `INVESTIGATING` ou `BLOCKED`; o que já foi resolvido vira economia capturada. |
| `governance.service.ts` | Conformidade de tags, custo sem responsável, rateio. `chavesObrigatorias()` lê a política **do banco**, então um administrador muda a regra sem precisar de deploy. |
| `scenarios.service.ts` | Cenários da calculadora multicloud. Cada usuário só enxerga os próprios. |
| `metrics.service.ts` | FinOps Score: cinco pilares com peso (governança 25, otimização 25, controle 20, previsibilidade 15, anomalias 15). A resposta devolve cada pilar com seu valor, peso e contribuição — o número não é mágico, é auditável. |

### Controllers

Sete arquivos finos. Cada função lê o que precisa da requisição, chama o
serviço e escolhe o status. Nenhuma regra de negócio mora aqui. Se um
controller crescer, é sinal de que algo deveria ter ido para o serviço.

### Rotas

| Arquivo | Proteção |
|---|---|
| `auth.routes.ts` | Públicas: `register`, `login`, `refresh`. Com limite de 10 tentativas por 15 min, e `skipSuccessfulRequests` ligado — quem acerta a senha não gasta cota. |
| `charges.routes.ts` | Leitura, qualquer autenticado. |
| `budgets.routes.ts` | `GET` qualquer autenticado; `POST`, `PUT`, `PATCH`, `DELETE` exigem ANALYST. |
| `workflow.routes.ts` | Leitura livre; mudar status ou atribuir exige ANALYST. |
| `governance.routes.ts` | Leitura livre; mexer na política de tags exige ADMIN. |
| `scenarios.routes.ts` | Tudo autenticado, com dono. |
| `metrics.routes.ts` | Leitura, qualquer autenticado. |
| `index.ts` | Junta tudo sob `/api/v1` e expõe `/health`. |

### Aplicação

`app.ts` monta a pilha nesta ordem, que importa:

1. `helmet` — cabeçalhos de segurança
2. `cors` — lista de origens vinda do `.env`, nunca `*`
3. `express.json({ limit: '100kb' })` — corpo maior é recusado antes de ser lido
4. `morgan` — log de acesso
5. limite de requisições
6. rotas em `/api/v1`
7. front-end estático
8. `notFound`
9. `errorHandler` — **sempre por último**, é o que o Express exige para
   reconhecer um middleware de erro

`index.ts` conecta o banco **antes** de abrir a porta: sem isso o servidor
aceitaria requisições que falhariam todas. No `SIGTERM`/`SIGINT`, para de
aceitar conexões novas, termina as em andamento, fecha o Prisma e só então
sai — com um limite de 10 s para não ficar preso.

---

## 4. Banco de dados

12 modelos: `User`, `RefreshToken`, `CloudAccount`, `Charge`, `Resource`,
`ResourceTag`, `TagPolicy`, `Budget`, `Anomaly`, `Recommendation`,
`PriceCatalogItem`, `Scenario`.

Três decisões que valem explicar na defesa:

**`ResourceTag` é tabela, não coluna JSON.** A pergunta que a governança
precisa responder é "quanto custa o que não tem `OwnerTeam`?". Com tabela,
isso é um `JOIN` com índice. Com JSON, seria varredura da tabela inteira.

**`consumed` e `forecast` não são colunas de `Budget`.** São calculados a
partir de `Charge`. Guardar significaria atualizar toda vez que uma cobrança
entrasse — e no primeiro erro de sincronismo o painel mostraria um número
que o banco não confirma.

**`RefreshToken` é tabela.** JWT não se revoga por natureza. Guardar o
refresh permite encerrar sessão de verdade: o logout apaga a linha, e o
token vira inútil mesmo dentro da validade.

Regras de exclusão: `Restrict` em `Budget.createdBy` (não se apaga quem tem
orçamento no nome), `SetNull` em `Anomaly.assignedTo` (a anomalia continua,
só fica sem responsável), `Cascade` em `Scenario.savedBy` (cenário é
rascunho pessoal).

---

## 5. Autenticação

**Cadastro** — a senha passa pelo bcrypt com 10 rodadas antes de chegar ao
banco; o `passwordHash` nunca sai em resposta nenhuma. Todo cadastro começa
como `VIEWER`: papel se concede, não se escolhe.

**Login** — e-mail errado e senha errada devolvem a mesma mensagem e o mesmo
status. Quando o e-mail não existe, o código ainda assim compara a senha
contra um hash descartável, para que a resposta demore o mesmo tanto. Sem
isso, medir o tempo de resposta revelaria quais e-mails estão cadastrados.

**Dois tokens** — o de acesso vale 15 minutos e vai em toda requisição; o de
renovação vale 7 dias, fica guardado no banco e só serve para pedir um par
novo. Se o de acesso vazar, a janela de uso é curta.

**Rotação** — cada renovação apaga o refresh usado e emite outro. Um token
de renovação só funciona uma vez: se alguém tentar reusar o antigo, recebe
401, e isso é sinal de que o token foi copiado.

---

## 6. Como executar

### Primeira vez

```bash
# 1. dependências
npm install

# 2. variáveis de ambiente
cp .env.example .env
```

Gere os dois segredos (rode duas vezes, use valores diferentes):

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Cole um em `JWT_SECRET`, outro em `REFRESH_SECRET`, e defina
`SEED_ADMIN_PASSWORD`.

```bash
# 3. banco
npm run db:up        # sobe o PostgreSQL no Docker
npm run db:migrate   # cria as tabelas
npm run db:seed      # cria o administrador

# 4. servidor
npm run dev
```

A API responde em `http://localhost:3000/api/v1`.

### No dia a dia

```bash
npm run dev          # servidor com recarga automática
npm run typecheck    # confere os tipos sem gerar arquivos
npm run db:studio    # abre o Prisma Studio no navegador
npm run db:reset     # apaga tudo, recria e semeia
```

### Se o Docker não estiver disponível

Instale o PostgreSQL direto e ajuste a `DATABASE_URL` no `.env` com o
usuário, a senha e o banco que você criou.

---

## 7. Variáveis de ambiente

| Variável | Para quê | Obrigatória |
|---|---|---|
| `NODE_ENV` | `development` ou `production` | não (padrão `development`) |
| `PORT` | porta do servidor | não (padrão 3000) |
| `DATABASE_URL` | conexão do PostgreSQL | **sim** |
| `JWT_SECRET` | assina o token de acesso, mín. 32 caracteres | **sim** |
| `JWT_EXPIRES_IN` | validade do token de acesso | não (padrão `15m`) |
| `REFRESH_SECRET` | assina o token de renovação, diferente do anterior | **sim** |
| `REFRESH_EXPIRES_IN` | validade do refresh | não (padrão `7d`) |
| `BCRYPT_ROUNDS` | custo do hash | não (padrão 10) |
| `CORS_ORIGIN` | origens permitidas, separadas por vírgula | não |
| `RATE_LIMIT_MAX` | requisições por janela | não (padrão 100) |
| `SEED_ADMIN_EMAIL` | conta criada pela semente | não |
| `SEED_ADMIN_PASSWORD` | senha dessa conta | só para rodar a semente |

O `.env` está no `.gitignore`. O que vai para o Git é o `.env.example`, com
os nomes das variáveis e nenhum valor real.

---

## 8. Formato das respostas

Lista paginada:

```json
{
  "data": [ ... ],
  "meta": { "page": 1, "pageSize": 20, "total": 143, "totalPages": 8 }
}
```

Erro:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Dados inválidos.",
    "details": [ { "field": "amount", "message": "Informe um valor positivo." } ]
  }
}
```

| Código | Status | Quando |
|---|---|---|
| `VALIDATION_ERROR` | 400 / 422 | dados fora do formato |
| `UNAUTHORIZED` | 401 | sem token ou token inválido |
| `TOKEN_EXPIRED` | 401 | token de acesso vencido — o cliente deve renovar |
| `INVALID_CREDENTIALS` | 401 | e-mail ou senha errados |
| `FORBIDDEN` | 403 | autenticado, mas sem permissão |
| `NOT_FOUND` | 404 | registro ou rota inexistente |
| `CONFLICT` | 409 | duplicidade ou vínculo que impede a operação |
| `UNPROCESSABLE` | 422 | regra de negócio violada |
| `RATE_LIMITED` | 429 | tentativas demais |
| `INTERNAL_ERROR` | 500 | falha não prevista |

`TOKEN_EXPIRED` é separado de `UNAUTHORIZED` de propósito: o front precisa
distinguir "renove o token em silêncio" de "mande o usuário para o login".



---

## Integração do frontend com o backend

**Responsável: Júlia Evelim**

### Comunicação com a API

O frontend foi adaptado para consumir a API REST
do backend Express, substituindo o json-server.

URL base:

    http://localhost:3000/api/v1

O módulo `js/api/client.js` centraliza:

- Requisições HTTP.
- Envio do token de autenticação.
- Renovação automática de tokens.
- Tratamento de erros.
- Controle de sessão.
- Adaptação dos parâmetros de consulta.

### Autenticação

O sistema utiliza autenticação real por JWT.

Foram integradas as seguintes funcionalidades:

- Cadastro de novos usuários.
- Login com e-mail e senha.
- Armazenamento da sessão no sessionStorage.
- Renovação automática do access token.
- Logout.
- Proteção das páginas privadas.
- Identificação do usuário autenticado.
- Controle de acesso conforme a função do usuário.

### Permissões

O frontend considera as funções:

- VIEWER: consulta de informações.
- ANALYST: consulta e operações de escrita autorizadas.
- ADMIN: acesso administrativo.

Usuários VIEWER não podem gerenciar orçamentos
nem alterar o status de anomalias e recomendações.

A validação definitiva das permissões permanece
sob responsabilidade do backend.

### Páginas integradas

| Página | Recurso principal |
|---|---|
| Dashboard | Indicadores consolidados |
| Custos | Cobranças e evolução mensal |
| Orçamentos | Consulta e gerenciamento |
| Anomalias | Consulta e alteração de status |
| Recomendações | Oportunidades de economia |
| Governança | Recursos e políticas de tags |
| Simulador | Catálogo de preços e cenários |
| Login | Autenticação |
| Cadastro | Registro de usuários |

### Tratamento dos estados da interface

A integração contempla os seguintes estados:

- Carregamento.
- Dados disponíveis.
- Ausência de registros.
- Erro de comunicação.

Quando a API retorna uma lista vazia, a interface
apresenta mensagens informativas, sem utilizar
dados fictícios como substituição.

### Testes realizados

- [x] Cadastro de usuário.
- [x] Login com usuário ADMIN.
- [x] Login com usuário VIEWER.
- [x] Tratamento de credenciais inválidas.
- [x] Consulta do usuário autenticado.
- [x] Armazenamento dos tokens.
- [x] Renovação automática do access token.
- [x] Logout.
- [x] Redirecionamento de páginas privadas.
- [x] Consulta dos módulos de API.
- [x] Restrição do formulário de orçamento para VIEWER.
- [x] Liberação do formulário de orçamento para ADMIN.
- [x] Carregamento das sete páginas principais.
- [x] Exibição de estados sem registros.
- [x] Verificação de sintaxe JavaScript.
- [x] Verificação TypeScript com npm run typecheck.
- [x] Criação de orçamento como ADMIN.
- [x] Consulta de orçamento cadastrado.
- [x] Edição de orçamento como ADMIN.
- [x] Exclusão de orçamento como ADMIN.
- [x] Atualização dos indicadores após as operações.

### Resultado do teste de CRUD

Foi criado um orçamento de teste para o provedor AWS,
com limite mensal de US$ 5.500,00.

O orçamento foi editado para US$ 6.000,00,
com atualização dos indicadores da interface.

Após a exclusão, a lista voltou ao estado vazio
e os indicadores retornaram a zero.

### Testes pendentes

- [ ] Validação das demais operações de escrita.
- [ ] Validação dos gráficos com dados populados.
- [ ] Validação do simulador com catálogo preenchido.
- [ ] Confirmação do comportamento após falha na renovação.
- [ ] Validação completa das permissões no backend.

### Limitações da integração

As rotas de metadados e séries diárias utilizadas
anteriormente pelo json-server não possuem
equivalentes diretos identificados na API atual.

O frontend utiliza os indicadores consolidados
de `/metrics/overview` e a evolução mensal
de `/charges/monthly`.

O recálculo diário de anomalias permanece
indisponível até que exista suporte no backend.

Durante os testes, as consultas retornaram listas
vazias para os principais recursos financeiros.
Por esse motivo, a validação com dados preenchidos
permanece pendente.

### Contrato da API

A documentação detalhada dos endpoints, parâmetros,
permissões, respostas e códigos de erro está disponível
em:

[Contrato da API — CloudFinOps](./api-contract.md)

Os exemplos de requisições HTTP estão disponíveis
no arquivo [requests.http](../requests.http).
