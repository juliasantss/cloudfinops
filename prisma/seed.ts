/**
 * Semente do banco.
 *
 * ESCOPO: este arquivo cria APENAS o usuário administrador inicial.
 * Sem ele não existe nenhuma conta para fazer login, e nenhuma rota
 * protegida poderia ser testada — por isso ele vem junto do back-end.
 *
 * A carga dos dados de negócio (contas de nuvem, cobranças, recursos,
 * tags, anomalias, recomendações, catálogo de preços) é a parte da
 * Fernanda: ela lê `api/db.json`, que já tem os dados usados no
 * Projeto 1.1, e insere nas tabelas correspondentes. Os pontos onde
 * isso entra estão marcados com TODO.
 *
 * Execução:  npm run db:seed
 */

import bcrypt from 'bcrypt';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const email = process.env.SEED_ADMIN_EMAIL ?? 'admin@cloudfinops.local';
  const senha = process.env.SEED_ADMIN_PASSWORD;

  if (!senha) {
    throw new Error(
      'Defina SEED_ADMIN_PASSWORD no .env antes de rodar a semente. ' +
        'Nenhuma senha padrão é embutida no código de propósito: uma senha ' +
        'fixa versionada no Git viraria uma porta aberta no projeto inteiro.',
    );
  }

  // `upsert` em vez de `create` para que rodar a semente duas vezes não
  // quebre com erro de e-mail duplicado.
  const admin = await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      name: 'Administrador',
      email,
      passwordHash: await bcrypt.hash(senha, 10),
      role: 'ADMIN',
      profile: 'FINOPS',
      team: 'plataforma',
      jobTitle: 'Administrador da plataforma',
    },
  });

  console.log(`Administrador pronto: ${admin.email} (papel ${admin.role})`);

  // TODO (Fernanda): política de tags obrigatórias.
  //   await prisma.tagPolicy.createMany({ data: [...] });

  // TODO (Fernanda): contas de nuvem a partir de api/db.json.
  //   const db = JSON.parse(readFileSync('api/db.json', 'utf8'));
  //   await prisma.cloudAccount.createMany({ data: db.accounts.map(...) });

  // TODO (Fernanda): cobranças, recursos + tags, anomalias,
  //   recomendações e catálogo de preços, na mesma ordem — as cobranças
  //   e os recursos dependem de cloudAccount já existir por causa da
  //   chave estrangeira.
}

main()
  .catch((erro) => {
    console.error('Falha ao semear o banco:', erro);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
