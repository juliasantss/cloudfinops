# Projeto 1.2 — o que foi entregue, critério por critério

Documento de conferência: o que a rubrica pede, onde está no código, e
como explicar oralmente.

**Estado em 06/12/2026:** o back-end está completo e testado. Dois dos
cinco critérios dependem do trabalho da Fernanda e da Júlia Evelim para
fechar.

---

## Critério 1 — Back-end com Express.js (20 pts) · COMPLETO

| O que a rubrica pede | Onde está | Quantidade |
|---|---|---|
| Rotas | `src/routes/` | 8 arquivos, 41 endpoints |
| Controllers | `src/controllers/` | 7 arquivos |
| Models | `prisma/schema.prisma` | 12 modelos |
| Middlewares | `src/middlewares/` | 6 arquivos |
| Validações | `src/validators/` | 7 arquivos (Zod) |
| Tratamento de erros | `src/middlewares/errorHandler.ts` | centralizado |

**Como explicar:**

> "A regra que organiza o código é uma só: nenhum serviço conhece `req`
> ou `res`. Os controllers sabem o que é HTTP; os services sabem a regra
> de negócio e trabalham com valores. Isso significa que posso chamar
> `budgets.service.calcular()` de uma rota, de um script de linha de
> comando ou de um teste sem mudar nada. É a mesma separação que eu já
> tinha usado no front-end da etapa anterior, onde `api/` e `core/`
> nunca tocavam o DOM."

**Três detalhes que valem citar se perguntarem:**

1. **Nenhum `try/catch` nos controllers.** O Express 4 não captura erros
   de função `async` sozinho — uma promessa rejeitada derrubaria o
   processo. O `asyncHandler` embrulha cada rota e encaminha o erro ao
   `errorHandler`. Um lugar só decide como o erro vira resposta.

2. **A ordem dos middlewares em `app.ts` é a ordem de execução.** O
   `errorHandler` fica por último porque é assim que o Express
   reconhece um middleware de erro (ele tem quatro parâmetros). O
   `express.json({ limit: '100kb' })` vem cedo porque um corpo maior
   deve ser recusado antes de ser lido inteiro na memória.

3. **Mensagens de validação em português.** O Zod traz mensagens em
   inglês por padrão, e elas chegam ao usuário final. Em vez de
   escrever uma mensagem manual em cada campo de cada esquema,
   `src/config/zod.ts` registra um mapa de tradução uma vez só.

---

## Critério 4 — Autenticação e Controle de Acesso (20 pts) · COMPLETO

| O que a rubrica pede | Onde está |
|---|---|
| Cadastro | `POST /auth/register` |
| Login | `POST /auth/login` |
| Hashing de senha | bcrypt, 10 rodadas, em `auth.service.ts` |
| JWT | access 15 min + refresh 7 dias |
| Proteção de rotas | `middlewares/auth.ts` + `middlewares/authorize.ts` |

**Como explicar — quatro decisões:**

**Por que dois tokens.** O token de acesso vale 15 minutos e viaja em
toda requisição, então é o que tem mais chance de vazar. O de renovação
vale 7 dias, fica guardado no banco e só serve para pedir um par novo.
Se o de acesso vazar, a janela de uso é curta.

**Por que o refresh fica no banco.** JWT não se revoga por natureza: a
assinatura continua válida até expirar. Guardando o refresh na tabela
`RefreshToken`, o logout apaga a linha e o token morre na hora, mesmo
dentro da validade.

**Rotação.** Cada renovação apaga o refresh usado e emite outro. Se
alguém tentar usar o antigo, recebe 401 — e isso é sinal de que o token
foi copiado.

**Por que o login demora o mesmo tanto quando o e-mail não existe.**
E-mail errado e senha errada devolvem a mesma mensagem e o mesmo status.
Mas se o código simplesmente retornasse ao não achar o e-mail, a
resposta viria muito mais rápido — e medindo o tempo daria para
descobrir quais e-mails estão cadastrados. Por isso, quando o e-mail não
existe, o código ainda compara a senha contra um hash descartável.

**Hierarquia de papéis:** VIEWER (1) < ANALYST (2) < ADMIN (3). Ler é
liberado a qualquer autenticado; escrever exige ANALYST; mexer na
política de tags exige ADMIN, porque isso muda o cálculo de conformidade
da organização inteira.

**Demonstração ao vivo:** `.\testes.ps1` cobre os dois caminhos — o
VIEWER recebendo 403 ao tentar criar orçamento, e o mesmo VIEWER lendo
sem problema.

---

## Critério 5 — Configuração e Proteção de Segredos (20 pts) · COMPLETO

| O que a rubrica pede | Onde está |
|---|---|
| Uso de `.env` | `src/config/env.ts` |
| Arquivos de configuração | `.env.example`, `docker-compose.yml`, `tsconfig.json` |
| Proteção de segredos | `.gitignore` |

**Como explicar:**

> "O `env.ts` não só lê o `.env` — ele valida com Zod e **encerra o
> processo** se algo estiver errado. Se o `JWT_SECRET` tiver menos de 32
> caracteres, ou se for igual ao `REFRESH_SECRET`, o servidor não sobe e
> imprime o que falta. Vale mais falhar na partida do que descobrir
> depois que a assinatura dos tokens era fraca."

**Por que os dois segredos precisam ser diferentes:** com o mesmo valor,
um token de acesso roubado funcionaria como token de renovação — e aí a
janela de 15 minutos vira 7 dias.

**O que vai para o Git e o que não vai:** o `.env.example` vai, com os
nomes das variáveis e nenhum valor real. O `.env` não vai, e está no
`.gitignore`. O `testes.ps1` verifica isso automaticamente com
`git check-ignore`.

---

## Critério 3 — Banco de Dados e Persistência (20 pts) · PARCIAL

| O que a rubrica pede | Estado | Responsável |
|---|---|---|
| Schema | pronto — `prisma/schema.prisma`, 12 modelos | você |
| Relacionamentos | prontos, com regras de exclusão | você |
| Uso de ORM | pronto — Prisma em todos os services | você |
| Erros de persistência | pronto — P2002, P2025, P2003, P2014, P2023 | você |
| Migrations | a primeira (`init`) existe | Fernanda |
| Carga de dados | só o admin; falta o resto | Fernanda |
| Índices | a definir | Fernanda |

**Três decisões de modelagem para defender:**

**`ResourceTag` é tabela, não coluna JSON.** A pergunta central da
governança é "quanto custa o que não tem a tag OwnerTeam?". Com tabela,
isso é um JOIN com índice. Com JSON, seria varredura da tabela inteira a
cada consulta.

**`consumed` e `forecast` não são colunas de `Budget`.** São calculados
a partir de `Charge` a cada leitura. Guardá-los significaria atualizar
toda vez que uma cobrança entrasse — e no primeiro erro de sincronismo o
painel mostraria um número que o banco não confirma.

**A ordem do enum `Severity` no schema não é decorativa.** Está
declarado CRITICAL, HIGH, MEDIUM, LOW, e o PostgreSQL ordena tipos enum
pela ordem de declaração, não alfabética. Por isso
`orderBy: { severity: 'asc' }` já entrega a ordem de gravidade correta —
e a ordenação acontece no banco, **antes** da paginação. Se fosse
ordenado em JavaScript depois de paginar, uma anomalia CRITICAL de
impacto baixo ficaria presa na página 3 em vez de aparecer no topo.

**Regras de exclusão, e o porquê de cada uma:**

- `Restrict` em `Budget.createdBy` — não se apaga quem tem orçamento no nome
- `SetNull` em `Anomaly.assignedTo` — a anomalia continua existindo, só fica sem responsável
- `Cascade` em `Scenario.savedBy` — cenário é rascunho pessoal, vai junto

---

## Critério 2 — Integração Front-end / Back-end (20 pts) · PENDENTE

| O que a rubrica pede | Estado | Responsável |
|---|---|---|
| Comunicação com a API | o front ainda chama o endereço antigo | Júlia Evelim |
| Autenticação no cliente | não existe tela de login | Júlia Evelim |
| Erros de rede | parcial, vindo da etapa 1.1 | Júlia Evelim |

**O que está acontecendo hoje:** o front-end foi escrito contra um
json-server, que respondia em `/api/...`. O back-end novo responde em
`/api/v1/...` com outro formato. Por isso o log mostra
`GET /api/meta 404`. O back-end está certo; o front é que ainda não foi
adaptado.

**Se o professor perguntar antes de a Júlia terminar:** mostre o
`requests.http` ou rode o `testes.ps1`. A API responde a tudo; o que
falta é a camada do cliente.

---

## Resumo honesto

| Critério | Pontos | Estado |
|---|---|---|
| 1 — Back-end Express | 20 | completo |
| 2 — Integração front/back | 20 | pendente (Júlia Evelim) |
| 3 — Banco e persistência | 20 | parcial (falta carga e índices) |
| 4 — Autenticação e acesso | 20 | completo |
| 5 — Configuração e segredos | 20 | completo |

Três critérios fechados, um quase, um dependendo de terceiro.

---

## Números para citar

- 42 arquivos TypeScript em `src/`
- 41 endpoints sob `/api/v1`
- 12 modelos no schema
- 10 códigos de erro padronizados
- 59 verificações automatizadas em `testes.ps1`
- `npx tsc --noEmit` compila sem nenhum erro de tipo

---

## Perguntas prováveis e respostas curtas

**"Por que TypeScript e não JavaScript?"**
O erro aparece ao escrever, não em produção. Em 42 arquivos com 12
modelos relacionados, trocar `budget.amount` por `budget.ammount` seria
invisível em JavaScript até alguém abrir a tela.

**"Por que Prisma e não SQL direto?"**
O schema é a fonte única: os tipos do TypeScript são gerados a partir
dele, então um campo renomeado no banco quebra a compilação em vez de
quebrar em produção. E as migrations ficam versionadas no Git.

**"As somas são feitas em JavaScript?"**
Não. `charges.service.ts` usa `groupBy` e `aggregate` do Prisma, que
viram `GROUP BY` e `SUM` no PostgreSQL. Trazer as linhas para somar na
aplicação seria lento e consumiria memória à toa.

**"O que acontece se eu mandar um id inválido?"**
400 com `VALIDATION_ERROR`, não 500. As rotas validam o parâmetro como
UUID antes de consultar o banco. E se alguém criar uma rota nova e
esquecer o validador, o `errorHandler` captura o código `P2023` do
Prisma e também devolve 400.

**"Como você testou?"**
`testes.ps1` roda 59 verificações contra o servidor: cada uma diz o que
esperava e o que recebeu. Cobre os cinco critérios, inclusive o caso de
o `.env` estar fora do Git.

**"Qual foi a parte mais difícil?"**
Decidir o que **não** guardar no banco. Era tentador criar colunas
`consumed` e `forecast` em `Budget` — seria mais rápido de ler. Mas aí
existiriam dois lugares dizendo quanto foi gasto, e uma hora eles
divergem.
