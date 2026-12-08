
# Contrato da API — CloudFinOps

## 1. Objetivo

Este documento descreve o contrato de comunicação entre
o frontend do CloudFinOps e o backend Express.

A integração substitui o consumo da API simulada
(json-server) pelo consumo da API REST, utilizando
autenticação JWT e persistência em PostgreSQL.

## 2. Tecnologias

- Frontend: HTML, CSS e JavaScript.
- Backend: Express e TypeScript.
- Banco de dados: PostgreSQL.
- ORM: Prisma.
- Validação: Zod.
- Autenticação: JWT.

## 3. URL base

Ambiente de desenvolvimento:

    http://localhost:3000/api/v1

As requisições utilizam JSON.

    Content-Type: application/json

Nas rotas protegidas, o frontend envia:

    Authorization: Bearer <accessToken>

## 4. Autenticação

| Método | Endpoint | Finalidade |
|---|---|---|
| POST | /auth/register | Cadastrar usuário |
| POST | /auth/login | Autenticar usuário |
| POST | /auth/refresh | Renovar tokens |
| POST | /auth/logout | Encerrar sessão |
| GET | /auth/me | Consultar usuário autenticado |
| PATCH | /auth/me/profile | Atualizar perfil de visualização |
| POST | /auth/logout-all | Encerrar todas as sessões |

### 4.1 Cadastro

Endpoint:

    POST /auth/register

Exemplo de corpo:

    {
      "name": "Usuario Teste",
      "email": "teste@exemplo.com",
      "password": "SenhaTeste123"
    }

A senha deve possuir pelo menos oito caracteres,
incluindo uma letra e um número.

Novos usuários recebem a função VIEWER.

### 4.2 Login

Endpoint:

    POST /auth/login

Exemplo de corpo:

    {
      "email": "teste@exemplo.com",
      "password": "SenhaTeste123"
    }

Estrutura da resposta de autenticação:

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

O exemplo apresenta os principais campos utilizados
pelo frontend.

### 4.3 Renovação de tokens

Endpoint:

    POST /auth/refresh

Corpo:

    {
      "refreshToken": "<refreshToken>"
    }

O access token possui duração padrão de 15 minutos.
O refresh token possui duração padrão de sete dias.

Ao receber HTTP 401 com o código TOKEN_EXPIRED,
o cliente tenta renovar os tokens automaticamente
e repetir a requisição original.

Os novos tokens retornados são armazenados na sessão.

O cliente centraliza as solicitações de renovação
para evitar múltiplas renovações simultâneas.

Se a renovação falhar, a sessão local é encerrada
e o usuário é redirecionado para o login.

### 4.4 Logout

Endpoint:

    POST /auth/logout

Corpo:

    {
      "refreshToken": "<refreshToken>"
    }

O backend invalida o refresh token.

O frontend remove os dados da sessão armazenados
no sessionStorage e retorna à página de login.

## 5. Controle de acesso

O sistema utiliza três funções de autorização:

| Operação | VIEWER | ANALYST | ADMIN |
|---|---|---|---|
| Consultar indicadores | Sim | Sim | Sim |
| Consultar custos | Sim | Sim | Sim |
| Consultar orçamentos | Sim | Sim | Sim |
| Criar orçamentos | Não | Sim | Sim |
| Editar orçamentos | Não | Sim | Sim |
| Excluir orçamentos | Não | Sim | Sim |
| Alterar status de anomalias | Não | Sim | Sim |
| Alterar status de recomendações | Não | Sim | Sim |
| Consultar governança | Sim | Sim | Sim |
| Gerenciar políticas de tags | Não | Não | Sim |
| Salvar cenários próprios | Sim | Sim | Sim |

A interface restringe os controles de escrita conforme
a função do usuário nas funcionalidades integradas.

A autorização definitiva é responsabilidade do backend.

Os perfis de visualização EXECUTIVE, FINOPS e ENGINEERING
não substituem as funções de autorização.

As funções auxiliares de autorização estão centralizadas
no arquivo js/api/auth.js.

- canWrite(): permite operações de escrita para
  ANALYST e ADMIN nas funcionalidades correspondentes.
- isAdmin(): identifica usuários com função ADMIN.

A tabela descreve as permissões da API. Nem todas
as operações administrativas possuem controles
disponíveis na interface atual.

## 6. Paginação e filtros

A API Express utiliza os seguintes parâmetros:

| API anterior | API atual |
|---|---|
| _page | page |
| _limit | pageSize |
| _sort | sort |
| _order | order |

Exemplo:

    GET /charges?page=1&pageSize=20&sort=month&order=desc

Estrutura de resposta paginada:

    {
      "data": [],
      "meta": {
        "page": 1,
        "pageSize": 20,
        "total": 0
      }
    }

Alguns endpoints também podem fornecer totalPages.

Os módulos de integração do frontend adaptam as
respostas paginadas para os componentes que esperam
listas de registros.

As listagens paginadas de cobranças, orçamentos,
anomalias, recomendações e recursos utilizam data
e meta.total para recuperar os registros disponíveis.

Endpoints que retornam listas diretamente são
tratados conforme seu contrato específico.

## 7. Custos

| Método | Endpoint | Finalidade |
|---|---|---|
| GET | /charges | Listar cobranças |
| GET | /charges/summary | Consultar resumo de custos |
| GET | /charges/monthly | Consultar série mensal |
| GET | /charges/by-account | Consultar custos por conta |

Filtros disponíveis na listagem:

- month
- provider
- serviceCategory
- environment
- page
- pageSize
- sort
- order

Provedores aceitos:

- AWS
- AZURE
- GCP

Ambientes aceitos:

- PROD
- STAGING
- DEV

Formato do mês:

    AAAA-MM

As rotas de custos foram confirmadas no arquivo
src/routes/charges.routes.ts.

A evolução mensal de custos utiliza o endpoint
/charges/monthly.

## 8. Orçamentos

| Método | Endpoint | Finalidade |
|---|---|---|
| GET | /budgets | Listar orçamentos |
| GET | /budgets/:id | Consultar orçamento |
| POST | /budgets | Criar orçamento |
| PUT | /budgets/:id | Substituir orçamento |
| PATCH | /budgets/:id | Atualizar parcialmente |
| DELETE | /budgets/:id | Excluir orçamento |

Exemplo de criação:

    {
      "name": "Orcamento AWS",
      "scopeType": "PROVIDER",
      "scopeValue": "AWS",
      "period": "2026-12",
      "amount": 1000,
      "alertThresholdPct": 80
    }

Escopos aceitos:

- PROVIDER
- ENVIRONMENT
- SUB_ACCOUNT
- SERVICE_CATEGORY

O consumo e a projeção são calculados pelo backend.

A criação retorna HTTP 201.
A atualização retorna HTTP 200.
A exclusão retorna HTTP 204.

Usuários VIEWER podem consultar os orçamentos,
mas não possuem acesso aos controles de criação,
edição e exclusão.

Usuários ANALYST e ADMIN possuem permissão para
realizar essas operações.

## 9. Anomalias

| Método | Endpoint | Finalidade |
|---|---|---|
| GET | /anomalies | Listar anomalias |
| GET | /anomalies/:id | Consultar anomalia |
| PATCH | /anomalies/:id/status | Alterar situação |
| PATCH | /anomalies/:id/assign | Atribuir responsável |

Exemplo de atualização:

    {
      "status": "INVESTIGATING"
    }

Status aceitos:

- OPEN
- INVESTIGATING
- RESOLVED
- DISMISSED
- BLOCKED

Severidades aceitas:

- CRITICAL
- HIGH
- MEDIUM
- LOW

O frontend adapta os valores para a apresentação
em português.

Os controles de alteração de status são
disponibilizados para usuários ANALYST e ADMIN.

## 10. Recomendações

| Método | Endpoint | Finalidade |
|---|---|---|
| GET | /recommendations | Listar recomendações |
| GET | /recommendations/summary | Consultar resumo |
| GET | /recommendations/:id | Consultar recomendação |
| PATCH | /recommendations/:id/status | Alterar situação |

As recomendações utilizam os mesmos status
das anomalias.

As prioridades aceitas são:

- CRITICAL
- HIGH
- MEDIUM
- LOW

Exemplo de atualização:

    {
      "status": "RESOLVED"
    }

Os controles de alteração de status são
disponibilizados para usuários ANALYST e ADMIN.

## 11. Governança

| Método | Endpoint | Finalidade |
|---|---|---|
| GET | /resources | Listar recursos |
| GET | /governance/compliance | Consultar conformidade |
| GET | /governance/unallocated | Consultar custos sem alocação |
| GET | /governance/allocation | Consultar alocação |
| GET | /tag-policies | Listar políticas |
| POST | /tag-policies | Criar política |
| PUT | /tag-policies/:id | Atualizar política |
| DELETE | /tag-policies/:id | Excluir política |

Exemplo de consulta:

    GET /resources?compliant=false

Exemplo de alocação:

    GET /governance/allocation?key=OwnerTeam

Exemplo de política de tag:

    {
      "key": "Environment",
      "purpose": "Identificar o ambiente do recurso",
      "required": true,
      "allowedValues": ["prod", "staging", "dev"]
    }

O gerenciamento das políticas é restrito a ADMIN
no backend.

A página de governança integrada está voltada
à consulta de recursos, indicadores de conformidade
e políticas de tags.

As operações administrativas de gerenciamento
de políticas estão disponíveis na API, mas não
possuem controles de edição na interface atual.

## 12. Simulador multicloud

| Método | Endpoint | Finalidade |
|---|---|---|
| GET | /price-catalog | Consultar catálogo |
| GET | /price-catalog/families | Consultar famílias |
| GET | /scenarios | Listar cenários próprios |
| POST | /scenarios | Salvar cenário |
| DELETE | /scenarios/:id | Excluir cenário |

Exemplo de cenário:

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

Os valores apresentados são apenas exemplos
de formato de requisição.

A quantidade deve ser um número inteiro positivo,
limitado a 100.000.

O número de horas deve estar entre 1 e 744.

O simulador utiliza o catálogo fornecido pelo
backend para realizar as comparações de preços.

Quando não existem registros no catálogo,
a interface apresenta uma mensagem informativa,
sem gerar preços fictícios.

## 13. Indicadores consolidados

Endpoint:

    GET /metrics/overview?month=2026-11

Principais grupos de indicadores:

- costs
- savings
- unallocated
- compliance
- finopsScore
- openAnomalies

O dashboard utiliza os indicadores consolidados
fornecidos pelo backend, complementados pelas
listagens dos módulos integrados.

O período de referência do dashboard corresponde
ao último mês calendário encerrado.

Os orçamentos exibidos no dashboard utilizam
o mês atual como referência.

## 14. Verificação de disponibilidade

Endpoint:

    GET /health

Utilizado para verificar a disponibilidade da API.

Essa rota não exige autenticação.

O cliente HTTP possui uma função de verificação
de disponibilidade denominada healthCheck().

## 15. Tratamento de erros

Estrutura padronizada:

    {
      "error": {
        "code": "VALIDATION_ERROR",
        "message": "Dados invalidos",
        "details": []
      }
    }

| HTTP | Código | Significado |
|---|---|---|
| 400 | VALIDATION_ERROR | Dados inválidos |
| 401 | UNAUTHORIZED | Autenticação necessária |
| 401 | TOKEN_EXPIRED | Token expirado |
| 401 | INVALID_CREDENTIALS | Credenciais inválidas |
| 403 | FORBIDDEN | Permissão insuficiente |
| 404 | NOT_FOUND | Recurso não encontrado |
| 409 | CONFLICT | Conflito de dados |
| 422 | UNPROCESSABLE | Operação não processável |
| 429 | - | Limite de requisições |
| 500 | - | Erro interno do servidor |

O cliente HTTP centraliza o tratamento de erros,
a autenticação e a renovação dos tokens.

As mensagens de erro são adaptadas para
apresentação ao usuário.

Falhas de comunicação também são tratadas
pelo cliente HTTP.

## 16. Organização do frontend

### js/api/

Responsável pela comunicação com a API REST.

Principais módulos:

- client.js
- auth.js
- charges.js
- budgets.js
- anomalies.js
- recommendations.js
- governance.js
- pricing.js
- scenarios.js

O antigo módulo users.js foi removido, pois
a autenticação simulada foi substituída pelo
módulo auth.js.

### js/core/

Responsável pelas funções de cálculo e regras
de processamento de dados.

### js/ui/

Responsável pelos componentes visuais e pela
apresentação das informações.

### js/pages/

Responsável pela organização e integração
das funcionalidades de cada página.

As camadas de API e core não manipulam o DOM.

As páginas utilizam os módulos de API para
realizar as requisições.

A comunicação HTTP está centralizada no
cliente js/api/client.js.

A verificação do código não identificou chamadas
diretas de fetch nas camadas pages, ui e core.

## 17. Estados da interface

As páginas principais devem tratar quatro estados:

1. Carregamento.
2. Dados disponíveis.
3. Ausência de registros.
4. Erro de comunicação ou processamento.

A ausência de registros não deve ser confundida
com falha de comunicação.

As páginas integradas possuem tratamento para
esses estados.

O dashboard moderno utiliza componentes próprios
para apresentar carregamento, informações,
mensagens de ausência de dados e falhas.

As demais páginas principais utilizam componentes
compartilhados de estado da interface.

A implementação foi verificada no código.

Os estados sem registros foram observados durante
os testes no navegador.

A validação funcional completa dos estados com
dados preenchidos e falhas de comunicação em
todas as páginas permanece pendente.

## 18. Segurança

- Envio do access token no cabeçalho Authorization
  das requisições protegidas.
- Renovação automática de tokens expirados.
- Encerramento da sessão em caso de falha na renovação.
- Proteção das páginas privadas.
- Restrições de interface conforme a função do usuário.
- Validação definitiva das permissões no backend.
- Não versionamento do arquivo .env.
- Não inclusão de senhas ou tokens reais na documentação.

Os tokens são armazenados no sessionStorage.

As rotas públicas de autenticação e disponibilidade
não exigem o envio do access token.

O controle de acesso na interface não substitui
as verificações de autorização realizadas pelo backend.

## 19. Limitações identificadas

As seguintes rotas da API simulada não possuem
equivalentes identificados na versão atual:

- /meta
- /dataSources
- /dailyCharges
- /dailyTotals

Os indicadores consolidados passaram a utilizar
a rota /metrics/overview.

A evolução mensal utiliza /charges/monthly.

A série diária e o recálculo diário de anomalias
permanecem indisponíveis até que exista suporte
correspondente no backend.

O frontend não utiliza dados fictícios para
substituir informações indisponíveis.

A moeda USD foi mantida conforme o contrato
de dados do projeto.

A ausência de registros financeiros e de preços
no banco utilizado durante os testes limitou
a validação de gráficos, indicadores e simulações
com dados preenchidos.

Foi identificado um problema de carregamento
do arquivo css/refresh.css, relacionado ao tipo
de conteúdo retornado pelo servidor.

Esse problema permanece registrado como pendência.

A integração foi realizada sem alterações nos
arquivos de implementação do backend, nas
migrações ou na configuração do banco de dados.

## 20. Estratégias de documentação

### Markdown

Permite documentar endpoints, exemplos, regras
e decisões de integração de forma simples.

Vantagens:

- Facilidade de leitura.
- Facilidade de manutenção.
- Visualização diretamente no GitHub.
- Versionamento junto ao código.

Limitações:

- Não garante sincronização automática com o código.
- Não permite executar requisições diretamente
  na documentação.

### OpenAPI e Swagger

Permitem representar formalmente o contrato
da API e disponibilizar documentação interativa.

Vantagens:

- Padronização dos contratos.
- Visualização organizada dos endpoints.
- Possibilidade de testar requisições.
- Representação dos parâmetros e respostas.

Limitações:

- Manutenção adicional quando o contrato
  é escrito manualmente.
- Possibilidade de divergência entre a documentação
  e a implementação.

### Geração a partir de Zod

Permite aproveitar os esquemas de validação
existentes para gerar partes do contrato OpenAPI.

Vantagens:

- Redução da duplicação de regras.
- Reaproveitamento dos esquemas de validação.
- Maior alinhamento entre validação e documentação.

Limitações:

- Exige integração com ferramentas de geração.
- Necessita complementação das informações de
  rotas, respostas e segurança.

### Estratégia adotada

Nesta etapa, foi utilizada documentação Markdown,
complementada por exemplos de requisições HTTP.

Arquivos de documentação:

- docs/api-contract.md
- docs/backend.md
- requests.http

O arquivo requests.http apresenta exemplos
de requisições para consulta e testes da API.

A documentação Markdown pode ser navegada
diretamente pelo GitHub após a publicação
da branch de integração.

A geração automática de OpenAPI pode ser adotada
como evolução futura.

## 21. Validação da integração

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

### Verificações estruturais

- [x] URL base configurada para /api/v1.
- [x] Tratamento de data e meta nas listagens paginadas.
- [x] Implementação do cabeçalho Authorization.
- [x] Implementação da renovação automática de tokens.
- [x] Identificação dos scripts ativos nas páginas.
- [x] Implementação dos quatro estados nas páginas principais.
- [x] Restrições de escrita nas funcionalidades integradas.
- [x] Ausência de chamadas diretas de fetch nas páginas.
- [x] Confirmação das rotas de custos no backend.
- [x] Identificação do módulo obsoleto de usuários.
- [x] Proteção do arquivo .env pelo Git.
- [x] Criação da documentação do contrato da API.
- [x] Atualização da documentação do backend.
- [x] Inclusão de exemplos de requisições HTTP.

### Páginas verificadas

| Página | Resultado |
|---|---|
| Dashboard | Carregamento e estado sem registros verificados |
| Custos | Carregamento e estado sem registros verificados |
| Orçamentos | Consulta, criação, edição e exclusão verificadas |
| Anomalias | Carregamento e estado sem registros verificados |
| Recomendações | Carregamento e estado sem registros verificados |
| Governança | Carregamento e estado sem registros verificados |
| Simulador | Carregamento e ausência de catálogo verificados |
| Login | Autenticação e tratamento de erros verificados |
| Cadastro | Registro de usuário verificado |

### Resultado do teste de CRUD

Foi criado um orçamento de teste para o provedor AWS,
com limite mensal de US$ 5.500,00.

O orçamento foi editado para US$ 6.000,00,
com atualização dos indicadores da interface.

Após a exclusão, a lista voltou ao estado vazio
e os indicadores retornaram a zero.

### Resultado das verificações técnicas

A verificação de sintaxe dos arquivos JavaScript
foi concluída sem erros.

Comando utilizado:

    node --check

A verificação TypeScript foi concluída sem erros.

Comando utilizado:

    npm run typecheck

Também foi verificado que o arquivo .env
não está sendo versionado pelo Git.

Essas verificações confirmam a validade sintática
do código, mas não substituem os testes funcionais.

### Testes pendentes

- [ ] Validação das demais operações de escrita.
- [ ] Validação dos gráficos com dados populados.
- [ ] Validação do simulador com catálogo preenchido.
- [ ] Confirmação do comportamento após falha na renovação.
- [ ] Validação completa das permissões no backend.
- [ ] Validação funcional com usuário ANALYST.
- [ ] Validação dos quatro estados em todas as páginas.
- [ ] Verificação da paginação com múltiplas páginas de registros.
- [ ] Publicação da documentação no GitHub.

A ausência de dados financeiros no banco durante
os testes limitou a validação de algumas funcionalidades.

## 22. Responsabilidade pela integração

Responsável: Júlia Evelim.

Branch de desenvolvimento:

    feat/integracao-front

Escopo da contribuição:

- Integração frontend e backend.
- Migração do consumo da API simulada para a API REST.
- Adaptação dos módulos de comunicação HTTP.
- Atualização da URL base para /api/v1.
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

A contribuição mantém a separação de responsabilidades
entre frontend, backend e banco de dados.

As limitações e os testes pendentes foram registrados
para garantir transparência sobre o estado da integração.

As alterações foram realizadas no escopo da integração
frontend/backend e da documentação, preservando os
arquivos de implementação do backend e do banco de dados.
