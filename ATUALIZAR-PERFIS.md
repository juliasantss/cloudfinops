# Atualização de perfis
Preserve o .env e o banco existentes. Pare o servidor com Ctrl+C. Extraia este ZIP sobre a pasta que contém cloudfinops-main. Na pasta cloudfinops-main execute:

    npx.cmd prisma generate
    npm.cmd run db:deploy
    npm.cmd run dev

Não execute reset nem seed para atualizar um banco existente. Entre novamente como administrador. Em Usuários e permissões, marque os perfis autorizados e clique em Atribuir permissão. Desmarque um perfil e salve para revogá-lo. Sem perfis a conta fica bloqueada. Os administradores existentes recebem os três perfis na migração; demais usuários mantêm seu perfil anterior. Os papéis ADMIN/ANALYST/VIEWER continuam controlando operações da API; os três perfis são visões autorizadas, não papéis de escrita independentes.
