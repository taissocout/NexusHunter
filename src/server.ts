import 'dotenv/config';
import fs from 'fs';
import app from './app';
import { config } from './config/env';
import { logger } from './config/logger';
import { startScheduler } from './scheduler/runner';
import { prisma } from './db/client';

// Garante que as pastas existam
['./data', './sessions', './logs', './assets'].forEach(d => fs.mkdirSync(d, { recursive: true }));

async function main(): Promise<void> {
  // Verifica conexão com o banco
  await prisma.$connect();
  logger.info('✅ Banco de dados conectado');

  // Sobe o servidor HTTP
  app.listen(config.PORT, () => {
    logger.info('══════════════════════════════════════════');
    logger.info('🎯  NEXUS HUNTER — servidor iniciado');
    logger.info(`🌐  http://localhost:${config.PORT}`);
    logger.info(`📋  API: http://localhost:${config.PORT}/api/jobs`);
    logger.info('══════════════════════════════════════════');
  });

  // Inicia o agendador de scraping
  startScheduler();
}

main().catch(err => {
  logger.error(`Erro fatal ao iniciar: ${err}`);
  process.exit(1);
});
