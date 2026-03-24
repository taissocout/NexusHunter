import cron from 'node-cron';
import type { Browser } from 'puppeteer';
import { createBrowser } from '../scraper/browser';
import { ensureSession } from '../scraper/session';
import { runAllSearches } from '../scraper/searchRunner';
import { runAiFilter } from '../ai/evaluator';
import { upsertJobs, startRunLog, finishRunLog } from '../db/queries';
import { logger } from '../config/logger';
import { config } from '../config/env';

let isRunning  = false;
let nextRunAt: Date | null = null;

export function getIsRunning(): boolean   { return isRunning; }
export function getNextRunTime(): string | null {
  return nextRunAt ? nextRunAt.toISOString() : null;
}

// ─── Calcula próxima execução com base no cron ────────────────────────────────
function computeNextRun(schedule: string, timezone: string): Date {
  // Para "0 8 * * *" (08:00 todo dia), calcula próximo 08:00
  const now = new Date();

  // Usa Intl para hora local
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hour: 'numeric', minute: 'numeric', hour12: false,
  });

  // Parseia os campos do cron  minute hour * * *
  const parts = schedule.split(' ');
  const cronMinute = parts[0] === '*' ? -1 : parseInt(parts[0]);
  const cronHour   = parts[1] === '*' ? -1 : parseInt(parts[1]);

  const next = new Date(now);
  if (cronHour >= 0 && cronMinute >= 0) {
    // Seta para hoje no horário definido
    const tzNow = new Date(now.toLocaleString('en-US', { timeZone: timezone }));
    next.setHours(cronHour, cronMinute, 0, 0);

    // Se já passou hoje, vai para amanhã
    const tzNext = new Date(next.toLocaleString('en-US', { timeZone: timezone }));
    if (tzNow >= tzNext) {
      next.setDate(next.getDate() + 1);
    }
  } else {
    // Cron mais complexo — apenas adiciona 1 hora como estimativa
    next.setHours(next.getHours() + 1, 0, 0, 0);
  }

  return next;
}

// ─── Pipeline completo ────────────────────────────────────────────────────────

export async function runScrapeJob(): Promise<void> {
  if (isRunning) { logger.warn('Bot já está rodando'); return; }

  isRunning = true;
  const runLog = await startRunLog();
  let browser: Browser | null = null;

  logger.info('══════════════════════════════════════════');
  logger.info('🚀 NEXUS HUNTER — varredura iniciada');
  logger.info(`   Cargos: ${config.TARGET_ROLES.length} | Máx: ${config.MAX_JOBS_PER_RUN}`);
  logger.info('══════════════════════════════════════════');

  try {
    // ── Fase 1: Login ──────────────────────────────────────────────────────
    logger.info('📌 FASE 1 — Login LinkedIn');
    browser = await createBrowser(config.HEADLESS);
    const { page, result } = await ensureSession(browser);

    if (result.status === 'error' || result.status === 'needs_manual_login') {
      throw new Error(result.message ?? 'Login falhou');
    }
    logger.info('✅ LinkedIn conectado');

    // ── Fase 2: Scraping ───────────────────────────────────────────────────
    logger.info('📌 FASE 2 — Scraping de vagas');
    let n = 0;
    const jobs = await runAllSearches(page, {
      maxPages:      3,
      maxJobs:       config.MAX_JOBS_PER_RUN,
      useGoogleDork: true,
      roles:         config.TARGET_ROLES,
      dateFilter:    'pastWeek',
      onJobFound: job => {
        n = job.n;
        if (n % 10 === 0 || n <= 5) logger.info(`  #${String(n).padStart(3,'0')} ${job.title} · ${job.company} · ${job.workModel}`);
      },
    });
    logger.info(`✅ ${jobs.length} vagas coletadas`);

    // ── Fase 3: Banco ──────────────────────────────────────────────────────
    logger.info('📌 FASE 3 — Salvando no banco');
    const { inserted, updated, skipped } = await upsertJobs(jobs);
    logger.info(`✅ ${inserted} novas | ${updated} atualizadas | ${skipped} já avaliadas`);

    // ── Fase 4: IA ─────────────────────────────────────────────────────────
    logger.info('📌 FASE 4 — Avaliação IA');
    const aiStats = await runAiFilter(3);

    // ── Finaliza ───────────────────────────────────────────────────────────
    await finishRunLog(runLog.id, {
      jobsFound:    jobs.length,
      jobsApproved: aiStats.approved,
      jobsRejected: aiStats.rejected,
      jobsSkipped:  skipped,
    });

    logger.info('══════════════════════════════════════════');
    logger.info(`✅ Varredura concluída!`);
    logger.info(`   Encontradas: ${jobs.length} | Aprovadas: ${aiStats.approved} | Rejeitadas: ${aiStats.rejected}`);
    if (nextRunAt) logger.info(`   Próxima execução: ${nextRunAt.toLocaleString('pt-BR')}`);
    logger.info('══════════════════════════════════════════');

  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error(`❌ Erro na varredura: ${msg}`);
    await finishRunLog(runLog.id, { jobsFound: 0, jobsApproved: 0, jobsRejected: 0, jobsSkipped: 0 }, 'failed', msg);
  } finally {
    if (browser) await browser.close();
    isRunning = false;
    // Recalcula próxima execução após terminar
    nextRunAt = computeNextRun(config.CRON_SCHEDULE, config.CRON_TIMEZONE);
  }
}

// ─── Agendador ────────────────────────────────────────────────────────────────

export function startScheduler(): void {
  if (!config.CRON_ENABLED) {
    logger.info('⏸  Agendador desativado (CRON_ENABLED=false)');
    return;
  }

  const schedule = config.CRON_SCHEDULE;
  const timezone = config.CRON_TIMEZONE;

  if (!cron.validate(schedule)) {
    logger.error(`❌ CRON_SCHEDULE inválido: "${schedule}"`);
    return;
  }

  // Calcula e exibe próxima execução imediatamente
  nextRunAt = computeNextRun(schedule, timezone);
  logger.info(`⏰ Agendador ativo: "${schedule}" (${timezone})`);
  logger.info(`   Próxima execução: ${nextRunAt.toLocaleString('pt-BR')}`);

  cron.schedule(schedule, async () => {
    logger.info(`⏰ Cron disparado: ${new Date().toLocaleString('pt-BR')}`);
    // Calcula já a próxima após essa
    nextRunAt = computeNextRun(schedule, timezone);
    try { await runScrapeJob(); } catch (err) { logger.error(`Cron erro: ${err}`); }
  }, { timezone });
}
