# CloudFinOps — Evidências de Banco de Dados e Persistência

## Ambiente

- Node.js: 22.23.5; npm: 10.9.9
- PostgreSQL: 16 em Docker Compose
- Prisma Client / CLI: 5.22.0
- Branch de trabalho: `feat/banco-de-dados`

## Evidências observadas no terminal (08/12/2026)

| Verificação | Resultado |
|---|---|
| `npm run db:migrate` | Migrations `20261207014051_init` e `20261207_indices_finops` aplicadas; schema sincronizado |
| `npm run db:seed` | 7 contas; 225 cobranças; 180 recursos; 463 tags; 4 orçamentos; 6 anomalias; 9 recomendações; 27 preços; 3 políticas |
| Segunda execução da seed + `tools/db-verify.ts` | Quantidades inalteradas; todas as contagens verificadas |
| `tools/db-persistence-test.ts` | P2002 (duplicidade), P2003 (chave estrangeira) e rollback aprovados |
| `\\di` no psql | 41 índices listados, incluindo índices compostos de cobrança e anomalia |
| Benchmark com `EXPLAIN ANALYZE` | Cobranças: 0,078 ms com índices vs. 0,042 ms sem; anomalias: 0,036 ms vs. 0,023 ms; ambos os planos usaram Seq Scan. A amostra é pequena e não comprova melhora de desempenho. |
| Login na API + `GET /api/v1/charges/summary` | Login OK; 225 cobranças; custo total retornado 33557.18 |

O `DROP INDEX` do benchmark foi executado dentro de transação e seguido de `ROLLBACK`, preservando os índices.

## Integração completa com serviços de negócio — pendente de executar

Em um terminal rode `npm run dev`. Em outro terminal, na raiz do repositório:

```bash
node tools/db-api-smoke.mjs | tee docs/RESULTADO-API-LOCAL.txt
```

O teste consulta autenticação, resumo de cobranças, orçamentos, anomalias, recomendações, recursos, conformidade de tags e políticas de tags. Ele não altera os registros de negócio. O login pode gerar a sessão de autenticação conforme a implementação da API.

Só marque a integração como completamente aprovada se todos os endpoints retornarem os registros esperados e não houver falhas.

## Segurança e entrega

- Nunca versionar `.env`, senhas, chaves ou tokens.
- Em ambiente de desenvolvimento, troque as chaves JWT que foram expostas na conversa.
- Conferir `git diff` e `git status` antes do commit e abrir PR de `feat/banco-de-dados` para `feat/backend-express`.
- Os erros 404 do frontend não são resolvidos por esta entrega; a integração UI/API cabe ao outro integrante do grupo.
