# Entrega da parte de Banco de Dados e Persistência

Preparada para a branch `feat/backend-express` do repositório
`juliasantss/cloudfinops`, a partir do conteúdo consultado em 07/12/2026.

## Aplicar no Linux

Na pasta `~/cloudfinops` (certifique-se que não há mudanças não commitadas):

```bash
git fetch origin
git switch -c feat/banco-de-dados origin/feat/backend-express
# Se a branch já existir: git switch feat/banco-de-dados
unzip -o ~/Downloads/cloudfinops-banco-de-dados-patch.zip -d .
bash aplicar.sh
npm install
test -f .env || cp .env.example .env
```

Edite `.env` para configurar `JWT_SECRET`, `REFRESH_SECRET` (dois valores diferentes),
`SEED_ADMIN_PASSWORD` e `DATABASE_URL` (conforme `.env.example`).
Use `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
duas vezes para gerar os dois segredos. **Nunca comite o .env.**

Depois:

```bash
npm run db:up
docker compose ps    # aguarde o postgres ficar healthy
npx prisma validate
npm run db:migrate
npm run db:seed
npx tsx tools/db-verify.ts
npm run db:seed   # idempotência
npx tsx tools/db-verify.ts
npx tsx tools/db-persistence-test.ts
npm run dev
```

Para medir índices (banco local de desenvolvimento):

```bash
docker compose exec -T postgres psql -U cloudfinops -d cloudfinops \
  < tools/db-benchmark.sql | tee docs/db-benchmark-resultado.txt
```

Leia `docs/banco-de-dados.md` para justificativas e apresentação oral.
A lista de validações está em `docs/VALIDACAO-BD.md`.

## Escopo dos arquivos

- Substitui **apenas** `prisma/seed.ts`, que já possuía os TODOs da carga.
- Ajusta **apenas dois índices** no `prisma/schema.prisma` via `bash aplicar.sh`.
- Adiciona uma migration incremental `prisma/migrations/20261207_indices_finops/`.
- Adiciona scripts de testes e documentação em `tools/` e `docs/`.
- **Não altera `src/`, o frontend, `package.json` ou `docker-compose.yml`.**

### Commit (após passar nos testes)

```bash
git status
git diff -- prisma/schema.prisma
git add prisma/seed.ts prisma/schema.prisma prisma/migrations/20261207_indices_finops \
  tools/db-prepare-schema.mjs tools/db-preflight.mjs tools/db-verify.ts \
  tools/db-persistence-test.ts tools/db-benchmark.sql docs/banco-de-dados.md \
  docs/VALIDACAO-BD.md aplicar.sh LEIA-ME-PRIMEIRO.md
git commit -m "feat(db): carga inicial idempotente, indices e testes de persistencia"
git push -u origin feat/banco-de-dados
```

Crie PR com **base** `feat/backend-express`, **compare** `feat/banco-de-dados`.

## Limitações da verificação nesta entrega

Não há Docker nem acesso ao PostgreSQL no ambiente que gerou o ZIP. Os testes
que exigem o banco devem ser rodados no seu Linux antes da entrega final.
A branch remota foi consultada por arquivos de texto; o ZIP contém um **patch**, não
um clone completo com histórico Git. Se outra pessoa mudou `schema.prisma` depois
dessa versão, o script de ajuste interromperá sem modificar o arquivo.
