
# Contrato da API REST — CloudFinOps

## 1. Objetivo

Este documento descreve o contrato da API REST do CloudFinOps, estabelecendo os padrões de comunicação entre frontend, backend e banco de dados.

A integração substitui o consumo da API simulada (json-server) pelo consumo da API REST, utilizando autenticação JWT e persistência em PostgreSQL.

A documentação contempla os módulos de autenticação, custos, orçamentos, anomalias, recomendações, governança, simulação multicloud e indicadores FinOps.

## 2. Tecnologias utilizadas

| Tecnologia | Finalidade |
|---|---|
| HTML, CSS e JavaScript | Desenvolvimento frontend |
| Node.js | Ambiente de execução |
| Express | Framework da API REST |
| TypeScript | Desenvolvimento backend |
| PostgreSQL | Banco de dados relacional |
| Prisma | ORM e persistência |
| Zod | Validação de dados |
| JWT | Autenticação |
| Docker | Ambiente de banco de dados |
| Helmet | Cabeçalhos de segurança |

## 3. URL base

Ambiente de desenvolvimento:

```http
http://localhost:3000/api/v1
```

Formato de comunicação:

```http
Content-Type: application/json
```

Nas rotas protegidas, o cliente deve enviar:

```http
Authorization: Bearer <accessToken>
```

Todos os endpoints apresentados neste documento são relativos ao prefixo `/api/v1`.

Os identificadores `:id` das rotas de recursos devem possuir formato UUID.

## 4. Autenticação

A API utiliza autenticação JWT com access token e refresh token.

### 4.1 Endpoints

| Método | Endpoint | Finalidade |
|---|---|---|
| POST | `/auth/register` | Cadastrar usuário |
| POST | `/auth/login` | Autenticar usuário |
| POST | `/auth/refresh` | Renovar tokens |
| POST | `/auth/logout` | Encerrar sessão |
| GET | `/auth/me` | Consultar usuário autenticado |
| PATCH | `/auth/me/profile` | Atualizar perfil de visualização |
| POST | `/auth/logout-all` | Encerrar todas as sessões |

### 4.2 Cadastro de usuário

**Requisição**

```http
POST /auth/register
```

**Corpo da requisição**

```json
{
  "name": "Usuario Teste",
  "email": "teste@exemplo.com",
  "password": "SenhaTeste123"
}
```

**Regras de validação**

- Nome entre 3 e 120 caracteres.
- Senha entre 8 e 72 caracteres.
- Senha contendo pelo menos uma letra e um número.
- O campo `jobTitle` é opcional e aceita até 120 caracteres.
- O campo `team` é opcional e aceita até 60 caracteres.
- Novos usuários recebem a função `VIEWER`.

**Resposta:** `201 Created`.

### 4.3 Login

**Requisição**

```http
POST /auth/login
```

**Corpo da requisição**

```json
{
  "email": "teste@exemplo.com",
  "password": "SenhaTeste123"
}
```

**Exemplo dos principais campos da resposta**

```json
{
  "accessToken": "<token>",
  "refreshToken": "<token>",
  "user": {
    "id": "<uuid>",
    "name": "Usuario Teste",
    "email": "teste@exemplo.com",
    "role": "VIEWER"
  }
}
```

**Resposta:** `200 OK`.

Cadastro, login e refresh retornam `user`, `accessToken` e `refreshToken`.

O objeto público do usuário contém:

| Campo | Descrição |
|---|---|
| `id` | Identificador do usuário |
| `name` | Nome |
| `email` | Endereço de e-mail |
| `role` | Função de autorização |
| `profile` | Perfil de visualização |
| `jobTitle` | Cargo |
| `team` | Equipe |
| `createdAt` | Data de criação |

### 4.4 Renovação de tokens

```http
POST /auth/refresh
```

**Corpo da requisição**

```json
{
  "refreshToken": "<refreshToken>"
}
```

| Token | Duração padrão |
|---|---|
| Access token | 15 minutos |
| Refresh token | 7 dias |

Ao receber HTTP 401 com o código `TOKEN_EXPIRED`, o cliente tenta renovar os tokens automaticamente.

Após a renovação:

1. Os novos tokens são armazenados na sessão.
2. A requisição original é repetida.
3. Solicitações simultâneas de renovação são centralizadas.
4. Caso a renovação falhe, a sessão é encerrada.

**Resposta:** `200 OK`.

### 4.5 Logout

```http
POST /auth/logout
```

```json
{
  "refreshToken": "<refreshToken>"
}
```

O backend invalida o refresh token e o frontend remove os dados armazenados no `sessionStorage`.

**Resposta:** `204 No Content`.

### 4.6 Consulta do usuário autenticado

```http
GET /auth/me
```

Requer Bearer token válido.

**Resposta:** `200 OK`.

### 4.7 Atualização do perfil

```http
PATCH /auth/me/profile
```

```json
{
  "profile": "FINOPS"
}
```

Perfis de visualização disponíveis:

- `EXECUTIVE`
- `FINOPS`
- `ENGINEERING`

Retorna o usuário atualizado.

**Resposta:** `200 OK`.

### 4.8 Encerramento de todas as sessões

```http
POST /auth/logout-all
```

Exemplo de resposta:

```json
{
  "sessionsEnded": 1
}
```

O valor apresentado é ilustrativo.

**Resposta:** `200 OK`.

As rotas de consulta do usuário, atualização de perfil e encerramento de todas as sessões exigem autenticação.

Cadastro, login, refresh e logout não exigem Bearer token.

## 5. Controle de acesso — RBAC

O sistema utiliza controle de acesso baseado em funções (Role-Based Access Control).

Funções disponíveis:

- `ADMIN`
- `ANALYST`
- `VIEWER`

### 5.1 Matriz de permissões

| Operação | VIEWER | ANALYST | ADMIN |
|---|:---:|:---:|:---:|
| Consultar indicadores | Sim | Sim | Sim |
| Consultar custos | Sim | Sim | Sim |
| Consultar orçamentos | Sim | Sim | Sim |
| Criar orçamentos | Não | Sim | Sim |
| Editar orçamentos | Não | Sim | Sim |
| Excluir orçamentos | Não | Sim | Sim |
| Consultar anomalias | Sim | Sim | Sim |
| Alterar status de anomalias | Não | Sim | Sim |
| Atribuir responsável por anomalias | Não | Sim | Sim |
| Consultar recomendações | Sim | Sim | Sim |
| Alterar status de recomendações | Não | Sim | Sim |
| Consultar governança | Sim | Sim | Sim |
| Gerenciar políticas de tags | Não | Não | Sim |
| Consultar catálogo de preços | Sim | Sim | Sim |
| Salvar cenários próprios | Sim | Sim | Sim |

A autorização definitiva é responsabilidade do backend.

Os perfis EXECUTIVE, FINOPS e ENGINEERING são perfis de visualização e não substituem as funções de autorização.

As funções auxiliares do frontend estão centralizadas em `js/api/auth.js`:

- `canWrite()`: identifica usuários ANALYST e ADMIN nas funcionalidades correspondentes.
- `isAdmin()`: identifica usuários ADMIN.

Nem todas as operações administrativas possuem controles disponíveis na interface atual.

## 6. Paginação, filtros e ordenação

A API REST utiliza os seguintes parâmetros:

| API simulada | API REST |
|---|---|
| `_page` | `page` |
| `_limit` | `pageSize` |
| `_sort` | `sort` |
| `_order` | `order` |

### 6.1 Parâmetros padrão

| Parâmetro | Valor |
|---|---|
| `page` | 1 |
| `pageSize` | 20 |
| Máximo de registros por página | 100 |
| `order` | desc |

### 6.2 Exemplo de requisição

```http
GET /charges?page=1&pageSize=20&sort=month&order=desc
```

### 6.3 Estrutura da resposta paginada

```json
{
  "data": [],
  "meta": {
    "page": 1,
    "pageSize": 20,
    "total": 0
  }
}
```

As listagens paginadas não retornam `totalPages`.

Os módulos paginados são:

- Cobranças.
- Orçamentos.
- Anomalias.
- Recomendações.
- Recursos.

O frontend utiliza `data` e `meta.total` para recuperar os registros disponíveis.

Endpoints que retornam listas diretamente são tratados conforme seu contrato específico.

## 7. Custos — Charges

### 7.1 Endpoints

| Método | Endpoint | Finalidade |
|---|---|---|
| GET | `/charges` | Listar cobranças |
| GET | `/charges/summary` | Consultar resumo de custos |
| GET | `/charges/monthly` | Consultar evolução mensal |
| GET | `/charges/by-account` | Consultar custos por conta |

### 7.2 Filtros disponíveis

| Parâmetro | Descrição |
|---|---|
| `month` | Mês de referência |
| `provider` | Provedor de nuvem |
| `serviceCategory` | Categoria do serviço |
| `environment` | Ambiente |
| `page` | Página |
| `pageSize` | Registros por página |
| `sort` | Campo de ordenação |
| `order` | Ordem dos registros |

Provedores aceitos:

- `AWS`
- `AZURE`
- `GCP`

Ambientes aceitos:

- `PROD`
- `STAGING`
- `DEV`

Formato do mês: `AAAA-MM`.

### 7.3 Exemplos de requisições

```http
GET /charges?provider=AWS&month=2026-11
```

```http
GET /charges/summary?month=2026-11
```

```http
GET /charges/monthly
```

```http
GET /charges/by-account?month=2026-11
```

### 7.4 Ordenação

Campos aceitos:

- `month`
- `provider`
- `serviceName`
- `serviceCategory`
- `billedCost`
- `effectiveCost`

As rotas de resumo e custos por conta aceitam o parâmetro `month` opcional.

A evolução mensal utiliza `/charges/monthly`.

Arquivo de referência: `src/routes/charges.routes.ts`.

## 8. Orçamentos — Budgets

### 8.1 Endpoints

| Método | Endpoint | Finalidade |
|---|---|---|
| GET | `/budgets` | Listar orçamentos |
| GET | `/budgets/:id` | Consultar orçamento |
| POST | `/budgets` | Criar orçamento |
| PUT | `/budgets/:id` | Substituir orçamento |
| PATCH | `/budgets/:id` | Atualizar parcialmente |
| DELETE | `/budgets/:id` | Excluir orçamento |

### 8.2 Criação de orçamento

```http
POST /budgets
```

```json
{
  "name": "Orcamento AWS",
  "scopeType": "PROVIDER",
  "scopeValue": "AWS",
  "period": "2026-12",
  "amount": 1000,
  "alertThresholdPct": 80
}
```

### 8.3 Escopos disponíveis

- `PROVIDER`
- `ENVIRONMENT`
- `SUB_ACCOUNT`
- `SERVICE_CATEGORY`

### 8.4 Regras de negócio

- O valor de `amount` deve ser maior que zero e menor ou igual a 100.000.000.
- `alertThresholdPct` deve ser um inteiro entre 1 e 200.
- O limite de alerta padrão é 80.
- O consumo e a projeção são calculados pelo backend.
- A listagem aceita `period`, `scopeType`, paginação e ordenação.
- PUT exige os campos de criação.
- PATCH exige pelo menos um campo.
- VIEWER possui acesso somente para consulta.
- ANALYST e ADMIN podem criar, editar e excluir.

### 8.5 Atualização parcial

```http
PATCH /budgets/:id
```

```json
{
  "amount": 1500
}
```

### 8.6 Códigos de resposta

| Operação | HTTP |
|---|---|
| Consulta | 200 OK |
| Criação | 201 Created |
| Atualização | 200 OK |
| Exclusão | 204 No Content |

## 9. Anomalias — Anomalies

### 9.1 Endpoints

| Método | Endpoint | Finalidade |
|---|---|---|
| GET | `/anomalies` | Listar anomalias |
| GET | `/anomalies/:id` | Consultar anomalia |
| PATCH | `/anomalies/:id/status` | Alterar status |
| PATCH | `/anomalies/:id/assign` | Atribuir responsável |

### 9.2 Status disponíveis

- `OPEN`
- `INVESTIGATING`
- `RESOLVED`
- `DISMISSED`
- `BLOCKED`

### 9.3 Severidades

- `CRITICAL`
- `HIGH`
- `MEDIUM`
- `LOW`

### 9.4 Atualização de status

```http
PATCH /anomalies/:id/status
```

```json
{
  "status": "INVESTIGATING"
}
```

### 9.5 Atribuição de responsável

```http
PATCH /anomalies/:id/assign
```

```json
{
  "assignedToId": "<uuid>"
}
```

Para remover a atribuição:

```json
{
  "assignedToId": null
}
```

### 9.6 Filtros

- `status`
- `severity`
- `provider`
- Paginação e ordenação.

As operações de alteração são restritas a ANALYST e ADMIN.

O frontend adapta os valores para apresentação em português.

### 9.7 Transições de status

As seguintes transições são utilizadas nas anomalias e recomendações:

| Estado atual | Próximos estados permitidos |
|---|---|
| OPEN | INVESTIGATING, RESOLVED, DISMISSED |
| INVESTIGATING | RESOLVED, DISMISSED, OPEN |
| RESOLVED | Nenhum |
| DISMISSED | OPEN |
| BLOCKED | OPEN, INVESTIGATING, DISMISSED |

Repetir o estado atual é permitido.

Transições inválidas retornam HTTP 422.

## 10. Recomendações — Recommendations

### 10.1 Endpoints

| Método | Endpoint | Finalidade |
|---|---|---|
| GET | `/recommendations` | Listar recomendações |
| GET | `/recommendations/summary` | Consultar resumo |
| GET | `/recommendations/:id` | Consultar recomendação |
| PATCH | `/recommendations/:id/status` | Alterar status |

### 10.2 Prioridades

- `CRITICAL`
- `HIGH`
- `MEDIUM`
- `LOW`

As recomendações utilizam os mesmos status e regras de transição das anomalias.

### 10.3 Atualização de status

```http
PATCH /recommendations/:id/status
```

```json
{
  "status": "RESOLVED"
}
```

### 10.4 Filtros

- `status`
- `priority`
- `provider`
- Paginação e ordenação.

As operações de alteração são restritas a ANALYST e ADMIN.

## 11. Governança — Governance

### 11.1 Endpoints

| Método | Endpoint | Finalidade |
|---|---|---|
| GET | `/resources` | Listar recursos |
| GET | `/governance/compliance` | Consultar conformidade |
| GET | `/governance/unallocated` | Consultar custos sem alocação |
| GET | `/governance/allocation` | Consultar alocação |
| GET | `/tag-policies` | Listar políticas |
| POST | `/tag-policies` | Criar política |
| PUT | `/tag-policies/:id` | Atualizar política |
| DELETE | `/tag-policies/:id` | Excluir política |

### 11.2 Consulta de recursos

```http
GET /resources?compliant=false
```

Filtros disponíveis:

- `provider`
- `search`
- `missingTag`
- `compliant`
- Paginação e ordenação.

O parâmetro `compliant` aceita `true` ou `false`.

### 11.3 Conformidade

```http
GET /governance/compliance
```

### 11.4 Custos sem alocação

```http
GET /governance/unallocated
```

### 11.5 Alocação de custos

```http
GET /governance/allocation?key=OwnerTeam
```

### 11.6 Criação de política de tags

```http
POST /tag-policies
```

```json
{
  "key": "Environment",
  "purpose": "Identificar o ambiente do recurso",
  "required": true,
  "allowedValues": [
    "prod",
    "staging",
    "dev"
  ]
}
```

### 11.7 Regras de validação

- `key`: entre 2 e 60 caracteres alfanuméricos, começando com uma letra.
- `purpose`: entre 10 e 300 caracteres.
- `allowedValues`: entre 1 e 50 valores.
- PUT aceita atualização parcial não vazia.
- O gerenciamento de políticas é restrito a ADMIN.

A interface atual está voltada à consulta de recursos, indicadores de conformidade e políticas de tags.

As operações administrativas estão disponíveis na API, mas não possuem controles de edição na interface atual.

## 12. Simulador Multicloud

### 12.1 Endpoints

| Método | Endpoint | Finalidade |
|---|---|---|
| GET | `/price-catalog` | Consultar catálogo de preços |
| GET | `/price-catalog/families` | Consultar famílias |
| GET | `/scenarios` | Listar cenários próprios |
| POST | `/scenarios` | Salvar cenário |
| DELETE | `/scenarios/:id` | Excluir cenário |

### 12.2 Consulta do catálogo

```http
GET /price-catalog?family=compute
```

O catálogo aceita o filtro `family`.

### 12.3 Consulta de famílias

```http
GET /price-catalog/families
```

### 12.4 Criação de cenário

```http
POST /scenarios
```

```json
{
  "name": "Simulacao de computacao",
  "family": "compute",
  "description": "Instancia de teste",
  "quantity": 4,
  "hours": 730,
  "unit": "Hours",
  "cheapestProvider": "AWS",
  "cheapestRegion": "us-east-1",
  "monthlyCost": 120,
  "spread": 40
}
```

Os valores apresentados são ilustrativos.

### 12.5 Regras de negócio

- Quantidade inteira entre 1 e 100.000.
- Horas entre 1 e 744.
- Custos não negativos.
- Cada usuário lista seus próprios cenários.
- A exclusão é permitida ao proprietário ou ADMIN.
- Catálogo, famílias e cenários retornam listas sem paginação.
- A criação retorna HTTP 201.
- A exclusão retorna HTTP 204.

O simulador utiliza o catálogo fornecido pelo backend para comparar preços.

Quando não existem registros no catálogo, a interface apresenta uma mensagem informativa, sem gerar preços fictícios.

## 13. Dashboard e indicadores FinOps

### 13.1 Endpoints

| Método | Endpoint | Finalidade |
|---|---|---|
| GET | `/metrics/overview` | Consultar indicadores consolidados |
| GET | `/metrics/finops-score` | Consultar pontuação de maturidade FinOps |

### 13.2 Indicadores consolidados

```http
GET /metrics/overview?month=2026-11
```

Principais grupos de indicadores:

| Campo | Descrição |
|---|---|
| `costs` | Custos |
| `savings` | Economia |
| `unallocated` | Custos sem alocação |
| `compliance` | Conformidade |
| `finopsScore` | Maturidade FinOps |
| `openAnomalies` | Anomalias abertas |

### 13.3 FinOps Score

```http
GET /metrics/finops-score?month=2026-11
```

A resposta contém:

- `score`
- `level`
- `pillars`

O objeto `level` contém:

- `id`
- `label`
- `description`

Cada pilar contém:

- `id`
- `label`
- `weight`
- `value`
- `contribution`

### 13.4 Pesos dos pilares

| Pilar | Peso |
|---|---:|
| Governança | 25% |
| Otimização | 25% |
| Controle de custos | 20% |
| Previsibilidade | 15% |
| Resposta a anomalias | 15% |
| **Total** | **100%** |

### 13.5 Classificação de maturidade

| Pontuação | Nível |
|---|---|
| Abaixo de 50 | Crawl |
| De 50 a 79 | Walk |
| 80 ou mais | Run |

### 13.6 Particularidades do cálculo

- A previsibilidade utiliza uma aproximação baseada na variação mensal.
- O controle de custos agrega cobranças pelo mês do orçamento, sem aplicar seu escopo específico.
- O filtro `month` não é aplicado uniformemente a todos os indicadores.
- O dashboard utiliza o último mês calendário encerrado como referência.
- Os orçamentos apresentados no dashboard utilizam o mês atual.

Ambas as rotas de métricas exigem autenticação.

## 14. Health Check

### 14.1 Endpoint

```http
GET /health
```

Endpoint público utilizado para verificar a disponibilidade da API.

### 14.2 Campos da resposta

| Campo | Descrição |
|---|---|
| `status` | Estado da API (`ok`) |
| `timestamp` | Data e hora no formato ISO |
| `uptime` | Tempo de execução em segundos |

A rota não exige autenticação e não realiza consulta ao banco de dados.

O cliente HTTP possui a função `healthCheck()` para verificar a disponibilidade da API.

## 15. Tratamento de erros

A API utiliza uma estrutura padronizada de erros.

### 15.1 Exemplo de resposta

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Dados invalidos",
    "details": []
  }
}
```

### 15.2 Códigos HTTP

| HTTP | Código | Descrição |
|---|---|---|
| 200 | OK | Operação bem-sucedida |
| 201 | Created | Recurso criado |
| 204 | No Content | Operação sem corpo de resposta |
| 400 | VALIDATION_ERROR | Dados inválidos |
| 400 | DATABASE_ERROR | Operação no banco não concluída |
| 401 | UNAUTHORIZED | Autenticação necessária |
| 401 | TOKEN_EXPIRED | Token expirado |
| 401 | INVALID_CREDENTIALS | Credenciais inválidas |
| 403 | FORBIDDEN | Permissão insuficiente |
| 404 | NOT_FOUND | Recurso não encontrado |
| 409 | CONFLICT | Conflito de dados |
| 422 | UNPROCESSABLE | Operação não processável |
| 429 | TOO_MANY_REQUESTS | Limite de requisições |
| 500 | INTERNAL_ERROR | Erro interno |
| 503 | DATABASE_UNAVAILABLE | Banco indisponível |

O cliente HTTP centraliza:

- Tratamento de erros.
- Autenticação.
- Renovação de tokens.
- Falhas de comunicação.
- Adaptação das mensagens para apresentação ao usuário.

## 16. Organização do frontend

### 16.1 Camada de API

Diretório: `js/api/`

| Arquivo | Responsabilidade |
|---|---|
| `client.js` | Cliente HTTP |
| `auth.js` | Autenticação e autorização |
| `charges.js` | Custos |
| `budgets.js` | Orçamentos |
| `anomalies.js` | Anomalias |
| `recommendations.js` | Recomendações |
| `governance.js` | Governança |
| `pricing.js` | Catálogo de preços |
| `scenarios.js` | Cenários |

O antigo módulo `users.js` foi removido, pois a autenticação simulada foi substituída pelo módulo `auth.js`.

### 16.2 Camada de processamento

Diretório: `js/core/`

Responsável pelas funções de cálculo e regras de processamento de dados.

### 16.3 Camada de interface

Diretório: `js/ui/`

Responsável pelos componentes visuais e apresentação das informações.

### 16.4 Camada de páginas

Diretório: `js/pages/`

Responsável pela organização e integração das funcionalidades de cada página.

As camadas de API e core não manipulam o DOM.

A comunicação HTTP está centralizada em `js/api/client.js`.

A revisão do código não identificou chamadas diretas de `fetch` nas camadas pages, ui e core.

## 17. Estados da interface

As páginas principais devem tratar quatro estados:

| Estado | Descrição |
|---|---|
| Loading | Carregamento dos dados |
| Success | Dados disponíveis |
| Empty | Ausência de registros |
| Error | Falha de comunicação ou processamento |

A ausência de registros não deve ser confundida com falha de comunicação.

O dashboard moderno utiliza componentes próprios para apresentar carregamento, informações, ausência de dados e falhas.

As demais páginas principais utilizam componentes compartilhados de estado da interface.

Os estados sem registros foram observados durante os testes históricos no navegador.

A validação funcional completa dos estados com dados preenchidos e falhas de comunicação permanece pendente.

## 18. Segurança

A API e sua integração utilizam os seguintes mecanismos:

- Autenticação JWT.
- Controle de acesso baseado em funções (RBAC).
- Validação de dados com Zod.
- Cabeçalhos de segurança com Helmet.
- CORS com origens configuradas.
- Limitação de requisições.
- Renovação automática de tokens expirados.
- Invalidação de refresh tokens.
- Encerramento de sessão em caso de falha na renovação.
- Proteção das páginas privadas.
- Restrições de interface conforme a função do usuário.
- Proteção das variáveis de ambiente.

Os tokens são armazenados no `sessionStorage`.

O arquivo `.env` não deve ser versionado.

Senhas, tokens e credenciais reais não devem ser incluídos na documentação.

O controle de acesso no frontend não substitui a autorização realizada pelo backend.

## 19. Limitações identificadas

As seguintes rotas da API simulada não possuem equivalentes identificados na versão atual:

- `/meta`
- `/dataSources`
- `/dailyCharges`
- `/dailyTotals`

Os indicadores consolidados passaram a utilizar `/metrics/overview`.

A evolução mensal utiliza `/charges/monthly`.

A série diária e o recálculo diário de anomalias permanecem indisponíveis até que exista suporte correspondente no backend.

O frontend não utiliza dados fictícios para substituir informações indisponíveis.

A moeda USD foi mantida conforme o contrato de dados do projeto.

A ausência de registros financeiros e de preços no banco durante os testes históricos limitou a validação de gráficos, indicadores e simulações.

Foi identificado um problema de carregamento do arquivo `css/refresh.css`, relacionado ao tipo de conteúdo retornado pelo servidor.

Esse problema permanece registrado como pendência.

A integração foi realizada sem alterações nos arquivos de implementação do backend, nas migrações ou na configuração do banco de dados.

## 20. Estratégia de documentação

### 20.1 Markdown

A documentação em Markdown permite registrar endpoints, exemplos, regras e decisões de integração.

Vantagens:

- Facilidade de leitura.
- Facilidade de manutenção.
- Visualização diretamente no GitHub.
- Versionamento junto ao código.

Limitações:

- Não garante sincronização automática com o código.
- Não permite executar requisições diretamente na documentação.

### 20.2 OpenAPI e Swagger

OpenAPI permite representar formalmente o contrato da API e disponibilizar documentação interativa.

Vantagens:

- Padronização dos contratos.
- Visualização organizada dos endpoints.
- Possibilidade de testar requisições.
- Representação de parâmetros e respostas.

Limitações:

- Manutenção adicional quando o contrato é escrito manualmente.
- Possibilidade de divergência entre documentação e implementação.

### 20.3 Geração a partir de Zod

Os esquemas Zod podem ser utilizados para gerar partes de uma especificação OpenAPI.

Vantagens:

- Redução da duplicação de regras.
- Reaproveitamento dos esquemas de validação.
- Maior alinhamento entre validação e documentação.

Limitações:

- Necessidade de integração com ferramentas de geração.
- Necessidade de complementar informações sobre rotas, respostas e segurança.

### 20.4 Estratégia adotada

Nesta etapa, foi utilizada documentação Markdown, complementada por exemplos de requisições HTTP.

Arquivos de referência:

- `docs/api-contract.md`
- `docs/backend.md`
- `requests.http`

O arquivo `requests.http` apresenta exemplos de requisições para consulta e testes da API.

A geração automática de OpenAPI e a disponibilização de Swagger UI constituem possibilidades de evolução futura.

## 21. Validação da integração

> Esta seção preserva o histórico de testes registrado na documentação original do projeto. Os testes não foram repetidos durante a revisão documental.

### 21.1 Testes realizados anteriormente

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
- [x] Verificação TypeScript.
- [x] Criação de orçamento como ADMIN.
- [x] Consulta de orçamento cadastrado.
- [x] Edição de orçamento como ADMIN.
- [x] Exclusão de orçamento como ADMIN.
- [x] Atualização dos indicadores após as operações.

### 21.2 Verificações estruturais registradas

- [x] URL base configurada para `/api/v1`.
- [x] Tratamento de `data` e `meta` nas listagens paginadas.
- [x] Implementação do cabeçalho Authorization.
- [x] Renovação automática de tokens.
- [x] Identificação dos scripts ativos nas páginas.
- [x] Implementação dos quatro estados nas páginas principais.
- [x] Restrições de escrita nas funcionalidades integradas.
- [x] Ausência de chamadas diretas de fetch nas páginas.
- [x] Confirmação das rotas de custos no backend.
- [x] Identificação do módulo obsoleto de usuários.
- [x] Proteção do arquivo `.env` pelo Git.
- [x] Criação da documentação do contrato da API.
- [x] Atualização da documentação do backend.
- [x] Inclusão de exemplos de requisições HTTP.

### 21.3 Páginas verificadas anteriormente

| Página | Resultado registrado |
|---|---|
| Dashboard | Carregamento e estado sem registros |
| Custos | Carregamento e estado sem registros |
| Orçamentos | Consulta, criação, edição e exclusão |
| Anomalias | Carregamento e estado sem registros |
| Recomendações | Carregamento e estado sem registros |
| Governança | Carregamento e estado sem registros |
| Simulador | Carregamento e ausência de catálogo |
| Login | Autenticação e tratamento de erros |
| Cadastro | Registro de usuário |

### 21.4 Resultado histórico do CRUD de orçamentos

Foi criado um orçamento de teste para o provedor AWS, com limite mensal de US$ 5.500,00.

O orçamento foi editado para US$ 6.000,00, com atualização dos indicadores da interface.

Após a exclusão, a lista voltou ao estado vazio e os indicadores retornaram a zero.

### 21.5 Verificações técnicas registradas

Verificação de sintaxe JavaScript:

```bash
node --check
```

Verificação TypeScript:

```bash
npm run typecheck
```

As verificações foram registradas como concluídas sem erros na documentação original.

Também foi verificado que o arquivo `.env` não estava sendo versionado pelo Git.

Essas verificações não substituem testes funcionais.

### 21.6 Testes pendentes

- [ ] Validação das demais operações de escrita.
- [ ] Validação dos gráficos com dados populados.
- [ ] Validação do simulador com catálogo preenchido.
- [ ] Confirmação do comportamento após falha na renovação.
- [ ] Validação completa das permissões no backend.
- [ ] Validação funcional com usuário ANALYST.
- [ ] Validação dos quatro estados em todas as páginas.
- [ ] Verificação da paginação com múltiplas páginas de registros.
- [ ] Publicação da documentação atualizada no GitHub.

## 22. Responsabilidade pela integração

Esta documentação contempla a API do projeto CloudFinOps como um todo.

A contribuição individual relacionada à integração frontend/backend é registrada separadamente.

**Responsável pela integração:** Júlia Evelim.

**Branch de desenvolvimento:**

```text
feat/integracao-front
```

Escopo da contribuição:

- Integração frontend e backend.
- Migração da API simulada para a API REST.
- Adaptação dos módulos de comunicação HTTP.
- Atualização da URL base para `/api/v1`.
- Adaptação das respostas paginadas.
- Integração da autenticação JWT.
- Implementação do cadastro de usuários.
- Implementação do login e logout.
- Armazenamento e renovação automática de tokens.
- Proteção das páginas privadas.
- Controle de acesso na interface.
- Tratamento de erros.
- Implementação dos estados da interface.
- Integração das páginas principais.
- Remoção do módulo obsoleto de usuários.
- Documentação do contrato da API.
- Atualização da documentação do backend.
- Inclusão de exemplos de requisições HTTP.
- Validação da integração.

A contribuição mantém a separação de responsabilidades entre frontend, backend e banco de dados.

As alterações foram realizadas no escopo da integração e da documentação, preservando os arquivos de implementação do backend e do banco de dados.

## 23. Instalação e execução local

### 23.1 Pré-requisitos

- Node.js 18 ou superior.
- npm.
- Docker.
- Docker Compose.
- PostgreSQL.

### 23.2 Clonagem do repositório

```bash
git clone https://github.com/juliasantss/cloudfinops.git
```

### 23.3 Instalação das dependências

No diretório que contém o `package.json` do backend:

```bash
npm ci
```

### 23.4 Configuração do ambiente

```bash
cp .env.example .env
```

Configure as variáveis:

| Variável | Finalidade |
|---|---|
| `DATABASE_URL` | Conexão com PostgreSQL |
| `JWT_SECRET` | Assinatura do access token |
| `REFRESH_SECRET` | Assinatura do refresh token |
| `SEED_ADMIN_EMAIL` | E-mail do administrador inicial |
| `SEED_ADMIN_PASSWORD` | Senha do administrador inicial |

Os segredos JWT e refresh devem ser diferentes entre si e possuir pelo menos 32 caracteres.

Nunca publique o arquivo `.env`.

### 23.5 Inicialização do banco de dados

```bash
npm run db:up
```

### 23.6 Configuração do Prisma

```bash
npm run prisma:generate
npm run db:deploy
npm run db:seed
```

### 23.7 Inicialização da API

```bash
npm run dev
```

### 23.8 Verificação da disponibilidade

```bash
curl http://localhost:3000/api/v1/health
```

### 23.9 Requisição autenticada

Substitua `TOKEN` pelo access token retornado no login.

```bash
curl -H "Authorization: Bearer TOKEN" \
"http://localhost:3000/api/v1/charges?page=1&pageSize=20"
```

## 24. Arquitetura e segurança do backend

### 24.1 Fluxo de comunicação

```mermaid
flowchart TD
    A[Frontend] --> B[Cliente HTTP]
    B --> C[API REST - Express]
    C --> D[Middlewares]
    D --> E[Controllers]
    E --> F[Services]
    F --> G[Prisma ORM]
    G --> H[(PostgreSQL)]
```

### 24.2 Responsabilidades das camadas

| Camada | Responsabilidade |
|---|---|
| Frontend | Interface e interação com o usuário |
| Cliente HTTP | Requisições e gerenciamento da sessão |
| Routes | Definição dos endpoints |
| Middlewares | Autenticação, autorização e validação |
| Controllers | Processamento das requisições |
| Services | Regras de negócio |
| Validators | Esquemas de validação |
| Prisma | Comunicação com o banco |
| PostgreSQL | Persistência dos dados |

### 24.3 Configurações de segurança

| Controle | Configuração padrão |
|---|---|
| Corpo JSON | 100 KB |
| Limite global de requisições | 100 a cada 15 minutos |
| Tentativas malsucedidas de login e cadastro | 10 a cada 15 minutos |
| Access token | 15 minutos |
| Refresh token | 7 dias |
| CORS | Origens configuradas |
| Cabeçalhos HTTP | Helmet |

O Express monta as rotas sob o prefixo `/api/v1`.

Os controllers delegam as regras de negócio aos serviços, que acessam PostgreSQL por meio do Prisma.

Zod valida os parâmetros das rotas que utilizam o middleware de validação.

## 25. Manutenção da documentação

A documentação deve ser atualizada sempre que houver alterações em:

- Endpoints.
- Métodos HTTP.
- Regras de negócio.
- Permissões de acesso.
- Estruturas de requisição e resposta.
- Modelos do banco de dados.
- Variáveis de ambiente.
- Configurações de segurança.

### 25.1 Arquivos de referência

| Arquivo ou diretório | Finalidade |
|---|---|
| `src/app.ts` | Configuração da aplicação |
| `src/routes/` | Rotas da API |
| `src/controllers/` | Controllers |
| `src/services/` | Regras de negócio |
| `src/validators/` | Validação de dados |
| `src/middlewares/` | Middlewares |
| `prisma/schema.prisma` | Modelagem do banco |
| `.env.example` | Variáveis de ambiente |
| `package.json` | Dependências e scripts |
| `requests.http` | Exemplos de requisições |
| `docs/backend.md` | Documentação do backend |
| `docs/api-contract.md` | Contrato da API |

### 25.2 Histórico e verificação

A documentação foi elaborada com base na análise do código-fonte do projeto CloudFinOps, considerando os endpoints, contratos de comunicação, regras de negócio, mecanismos de autenticação e validação de dados implementados.

Os exemplos de requisições e respostas possuem caráter ilustrativo e têm como objetivo facilitar a compreensão e a utilização da API.

Os resultados dos testes realizados anteriormente foram preservados como registro do processo de integração entre frontend e backend.

A revisão documental não incluiu a execução de novos testes funcionais da API ou do banco de dados.

A documentação deverá ser mantida atualizada conforme a evolução do sistema, garantindo a consistência entre os contratos documentados e a implementação.

O histórico de alterações, integrações e validações deverá ser mantido no sistema de controle de versão Git.


## 26. Inventário geral da API

| Módulo | Quantidade de operações HTTP |
|---|---:|
| Autenticação | 7 |
| Custos | 4 |
| Orçamentos | 6 |
| Anomalias | 4 |
| Recomendações | 4 |
| Recursos | 1 |
| Governança | 3 |
| Políticas de tags | 4 |
| Cenários | 3 |
| Catálogo de preços | 2 |
| Métricas e FinOps Score | 2 |
| Health Check | 1 |
| **Total** | **41** |

---

**Projeto:** CloudFinOps

**Tipo de API:** REST

**Versão da API:** v1

**Formato de comunicação:** JSON

**Autenticação:** JWT

**Banco de dados:** PostgreSQL

**Repositório:** [CloudFinOps](https://github.com/juliasantss/cloudfinops)

**Última revisão documental:** 08/12/2026
