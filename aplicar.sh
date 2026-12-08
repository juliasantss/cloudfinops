#!/usr/bin/env bash
# Use este arquivo após descompactar o patch na raiz do repositório.
set -euo pipefail
if [[ ! -f package.json || ! -f prisma/schema.prisma || ! -f api/db.json ]]; then
  echo 'ERRO: execute na pasta raiz da branch feat/banco-de-dados do CloudFinOps.' >&2
  exit 1
fi
node tools/db-prepare-schema.mjs
node tools/db-preflight.mjs
echo
printf 'Arquivos preparados. Confira git diff, execute npm run db:up, npm run db:migrate, npm run db:seed.\n'
