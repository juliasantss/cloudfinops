# CloudFinOps — Banco de Dados e Persistência

**Escopo:** dados e persistência da API Express/TypeScript com Prisma 5 e PostgreSQL 16.

Este trabalho considera como as telas do CloudFinOps obtêm informações da API, mas **não altera** `src/` nem arquivos do frontend. A origem foi a branch `feat/backend-express`, cujo modelo já contém 12 entidades, autenticação, controle de acesso e tratamentos de erros.

## 1. Relação entre aplicação e banco

```text
Dashboard / custos       → API de cobranças       → Charge → CloudAccount
Orçamentos               → API de orçamentos      → Budget + soma de Charge
Governança               → API de recursos        → Resource → ResourceTag
Anomalias                → API de workflow        → Anomaly
Recomendações            → API de workflow        → Recommendation
Simulador                → API de preços          → PriceCatalogItem
Autenticação             → API de login           → User + RefreshToken
```

O JSON existente é uma **semente sintética** para preencher as tabelas. Após migrar, os services da API consultam PostgreSQL via Prisma, não `api/db.json` em tempo real. As coleções `dailyCharges`, `dailyTotals`, `monthlySeries`, `tagCoverage` e `dataSources` são derivados/metadados do protótipo e **não têm modelos próprios** neste schema; não foram criadas tabelas extras sem necessidade. Usuários do JSON não têm senhas reais; por isso, a carga cria apenas o administrador definido no `.env`. `Scenario` permanece vazio porque o JSON não traz cenários.

## 2. Ordem de carga, integridade e idempotência

1. `User`: admin com `upsert(email)`, nunca grava senha padrão.
2. `TagPolicy`: regras de tags (`upsert(key)`).
3. `CloudAccount`: contas inferidas de `subAccountId` das cobranças e recursos (`upsert(provider,accountId)`).
4. `Charge`: 225 linhas de custo, ligadas por FK a `CloudAccount`.
5. `Resource`: 180 recursos, também ligados por FK a `CloudAccount`.
6. `ResourceTag`: tags em tabela normalizada, uma chave por recurso.
7. `Budget`: 4 orçamentos vinculados ao admin.
8. `Anomaly` e `Recommendation`: ciclos de investigação preservados.
9. `PriceCatalogItem`: 27 preços, usados pela calculadora.

As linhas com ID legado que não possuem restrição natural de unicidade recebem **UUID determinístico** a partir do identificador do JSON. Assim, rodar a semente de novo encontra os mesmos IDs; `upsert` não cria duplicados.

As opções `update: {}` são propositais: **a carga inicial não deve reverter alterações legítimas feitas pela API** (orçamento editado, anomalia resolvida, política modificada etc.). Portanto, a seed é de inicialização, não sincronização. Se o arquivo sintético for regenerado com IDs novos, o comportamento esperado será acrescentar os novos itens sem apagar os antigos; limpar e reimportar só em banco de desenvolvimento com autorização explícita.

### Normalização de valores

| JSON antigo | Prisma |
|---|---|
| `Microsoft Azure` | `AZURE` |
| `Google Cloud` | `GCP` |
| `prod`, `staging`, `dev` | `PROD`, `STAGING`, `DEV` |
| `Crítica`, `Alta`, `Média`, `Baixa` | `CRITICAL`, `HIGH`, `MEDIUM`, `LOW` |
| `open`, `resolved`, `investigating`, `blocked` | enums maiúsculos |
| `subAccountId` | `scopeType=SUB_ACCOUNT` |

`consumed`, `forecast`, `status` calculado e percentuais do JSON **não** são inseridos em `Budget`. São recalculados no `budgets.service.ts`, a partir de `Charge`, evitando duas fontes de verdade. Os valores podem diferir da simulação de outubro de 2026, porque a API calcula o forecast conforme a data corrente; isso não indica necessariamente falha da carga.

## 3. Justificativa dos índices

O schema original já possui índices em `Charge(month,provider)`, `Budget(period)`, `ResourceTag(resourceId,key)` (via `UNIQUE`), `ResourceTag(key)`, `Anomaly(status)` e `Anomaly(severity)`. **Não adicionar outro índice a tudo indiscriminadamente.**

### Ajustes propostos

**Cobranças** — substituir `Charge(month,provider)` por `Charge(month,provider,serviceCategory)`. O índice composto preserva a busca por mês+provedor graças à regra do prefixo à esquerda, e também é adequado para agrupar as linhas filtradas por categoria. Sem substituir o antigo, haveria um índice redundante.

**Anomalias** — substituir `Anomaly(status)` por `Anomaly(status,severity)`. Atende filtro de status e ordenação pela severidade enum. O índice de `severity` permanece, porque consultas filtrando apenas por severidade não usam o prefixo de `status`.

**Governança** — não criar índice adicional: `UNIQUE(resourceId,key)` já fornece um B-tree útil para o teste de existência/ausência da chave, em conjunto com o índice de `key` e a PK dos recursos. A escolha por tabela própria permite integridade, chaves únicas e `NOT EXISTS`/anti-join.

**Orçamentos** — `Budget(period)` já existe. Com apenas 4 registros, outro índice composto não é justificável sem medir queries reais.

> Nota de desempenho: o dataset tem apenas 225 cobranças e 6 anomalias. O otimizador pode escolher `Seq Scan` por ser mais barato; índices só se justificam em escala maior ou planos de consulta que demonstrem vantagem. As métricas de tempo não devem ser inventadas.

### Medir o desempenho

No PostgreSQL local, **após aplicar a migration e executar a seed**:

```bash
# A saída compara EXPLAIN ANALYZE com e sem os índices,
# usando DROP e ROLLBACK dentro de uma transação.
docker compose exec -T postgres psql -U cloudfinops -d cloudfinops \
  < tools/db-benchmark.sql | tee docs/db-benchmark-resultado.txt
```

Compare `Execution Time`, `Buffers`, `Index Scan`/`Bitmap Index Scan`/`Seq Scan`, tamanho da tabela e cardinalidade. `EXPLAIN ANALYZE` **executa** a consulta; aqui são `SELECT`, portanto não alteram dados. O teste de DROP só deve ocorrer em banco de **desenvolvimento**, pois bloqueia índices dentro de uma transação.

## 4. Migrations

- `prisma migrate dev`: desenvolvimento, compara schema e histórico, aplica migrations e verifica drift. Pode exigir banco sombra e perguntas em caso de divergência; **não executar em produção**.
- `prisma migrate deploy`: aplica somente migrations pendentes, sem tentar gerar novas, apropriado para produção/CI.
- Versionar **`prisma/schema.prisma`**, **`prisma/migrations/**/migration.sql`** e **`migration_lock.toml`**. Não versionar `.env`, dados internos do volume PostgreSQL ou `node_modules`.

O patch fornece uma migration SQL incremental que substitui dois índices; `tools/db-prepare-schema.mjs` ajusta as duas declarações do Prisma. Ambos devem fazer parte do **mesmo commit**, evitando drift. Não recriar a migration inicial que o backend já tem.

## 5. Erros e transações

O `src/middlewares/errorHandler.ts` existente mapeia P2002 (duplicidade) → 409, P2003 (FK inválida) → 409, P2025 (não encontrado) → 404, P2023 (formato) → 400, falha de inicialização → 503; ele não é alterado.

A verificação `tools/db-persistence-test.ts` provoca, contra o Prisma diretamente:

1. `P2002`: duplicar `(provider,accountId)` → o banco rejeita.
2. `P2003`: gravar cobrança com FK de conta inexistente → o banco rejeita.
3. Lançar uma exceção dentro de `$transaction` → rollback elimina uma política temporária.

O teste usa IDs exclusivos e remove os registros criados. Esses são **testes da persistência**, não substituem um teste HTTP do middleware. Para provar a tradução em HTTP, testar também uma rota real com corpo e permissão corretos, conforme `testes.ps1` do backend.

Falhas adicionais (conexão indisponível, timeout e CHECK) devem ser avaliadas em testes separados. O schema atual não inclui constraints `CHECK` próprias, portanto não há como afirmar que um CHECK existente foi testado. Não modificar o `errorHandler` de outra integrante sem combinar.

## 6. Docker e volume persistente — apresentação

O `docker-compose.yml` da branch do backend já define:

- `image: postgres:16-alpine`: PostgreSQL 16 compacto.
- `container_name: cloudfinops-db`: nome do contêiner.
- `restart: unless-stopped`: reinicia automaticamente, exceto quando parado de propósito.
- `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`: credenciais e nome do banco **local de desenvolvimento**.
- `ports: "5432:5432"`: publica a porta para o Prisma local (em rede compartilhada, limitar a 127.0.0.1 é mais seguro).
- `volumes: postgres_data:/var/lib/postgresql/data`: volume nomeado mantém os arquivos do banco mesmo quando o contêiner é recriado.
- `healthcheck` com `pg_isready`: mede disponibilidade, mas `docker compose up -d` por si só não garante que os comandos seguintes esperem o banco ficar saudável; confirme o estado antes de migrar.

`docker compose down` remove contêiner/rede, **não remove** o volume por padrão. `docker compose down -v` **apaga também o volume**, perdendo o banco local — não utilizar salvo quando quiser resetar tudo intencionalmente.

## 7. Pontos de integração e limitações

- O backend novo exige JWT nas rotas protegidas; o frontend anterior pode precisar adaptar endpoints/login. Não trate uma interface antiga que chama o JSON Server como teste de integração bem-sucedido do PostgreSQL.
- As rotas atuais podem envolver paginação, filtragem e formatos de dados diferentes das coleções estáticas. A presente entrega garante a população das tabelas existentes; não reescreve a camada de API de outra integrante.
- Dados são sintéticos no padrão FOCUS 1.4; não são faturamento real da AWS/Azure/GCP.
- Este patch não acrescenta Docker ou dependências extras: reutiliza `prisma`, `@prisma/client`, `tsx` e o `docker-compose.yml` do backend.
