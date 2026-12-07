/**
 * Ponto de entrada do servidor.
 *
 * Responsável por: conectar ao banco, começar a escutar e desligar de
 * forma ordenada.
 */
import { criarApp } from './app.js';
import { env, isProduction } from './config/env.js';
import { conectarBanco, desconectarBanco } from './config/prisma.js';

async function iniciar(): Promise<void> {
  // Verifica o banco antes de abrir a porta. Subir o servidor sem banco
  // faria toda requisição falhar com 500 — pior que não subir.
  const conectado = await conectarBanco();
  if (!conectado) process.exit(1);

  const app = criarApp();

  const servidor = app.listen(env.PORT, () => {
    console.log('\n  CloudFinOps API');
    console.log(`  ambiente .... ${env.NODE_ENV}`);
    console.log(`  API ......... http://localhost:${env.PORT}/api/v1`);
    console.log(`  front ....... http://localhost:${env.PORT}`);
    console.log(`  saúde ....... http://localhost:${env.PORT}/api/v1/health\n`);
  });

  /**
   * Desligamento ordenado.
   *
   * Sem isto, Ctrl+C mata o processo no meio de uma transação e deixa
   * conexões penduradas no PostgreSQL.
   */
  const desligar = (sinal: string): void => {
    console.log(`\n${sinal} recebido. Encerrando...`);

    servidor.close(async () => {
      await desconectarBanco();
      console.log('Servidor encerrado.\n');
      process.exit(0);
    });

    // Se as conexões não fecharem em 10 s, força a saída.
    setTimeout(() => {
      console.error('Encerramento forçado após tempo limite.');
      process.exit(1);
    }, 10_000).unref();
  };

  process.on('SIGTERM', () => desligar('SIGTERM'));
  process.on('SIGINT', () => desligar('SIGINT'));

  // Erro não capturado deixa o processo em estado desconhecido.
  // Registrar e sair é mais seguro que seguir adiante.
  process.on('unhandledRejection', (motivo) => {
    console.error('\nPromise rejeitada sem tratamento:', motivo);
    if (isProduction) desligar('unhandledRejection');
  });
}

iniciar();
