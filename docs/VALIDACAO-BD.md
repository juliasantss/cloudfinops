# Registro de validação — CloudFinOps (preencher com saídas reais)

## Parte validada sem PostgreSQL

- [x] Estrutura e invariantes do JSON: `node tools/db-preflight.mjs` (verificar saída na sua máquina)
- [x] Arquivos de semente, scripts e migration preparados
- [ ] `prisma validate` no repositório real
- [ ] `npm run db:migrate` com PostgreSQL 16 ativo
- [ ] `npm run db:seed` (primeira execução)
- [ ] `npm run db:seed` (segunda execução, para comprovar idempotência)
- [ ] `npx tsx tools/db-verify.ts` — comparar contagens antes/depois
- [ ] `npx tsx tools/db-persistence-test.ts` — P2002 / P2003 / rollback
- [ ] `tools/db-benchmark.sql` — guardar EXPLAIN real
- [ ] `testes.ps1` do backend ou testes HTTP equivalentes

## Preenchimento após execução no Linux

```text
Data/hora:
Docker healthy:
Migrations aplicadas:
Tabelas e contagens:
Segunda semente modificou a quantidade de registros? (esperado: NÃO)
Erro P2002:
Erro P2003:
Teste rollback:
EXPLAIN com índices:
EXPLAIN sem índices:
Observações:
```

Não marcar testes de banco como aprovados antes de executá-los realmente.
