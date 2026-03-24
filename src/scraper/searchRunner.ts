import type { Page } from 'puppeteer';
import type { JobListing, DateFilter } from './types';
import { scrapeJobs } from './jobScraper';
import { runGoogleDorking } from './googleDorker';
import { preFilterJob } from './preFilter';
import { logger } from '../config/logger';
import { config } from '../config/env';

export interface SearchOptions {
  maxPages?:     number;
  maxJobs?:      number;
  useGoogleDork?: boolean;
  roles?:        string[];
  dateFilter?:   DateFilter;
  onJobFound?:   (job: JobListing & { n: number }) => void;
}

export async function runAllSearches(page: Page, options: SearchOptions = {}): Promise<JobListing[]> {
  const { maxPages = 3, maxJobs = 50, useGoogleDork = true, onJobFound, dateFilter = 'pastWeek' } = options;
  const roles     = options.roles ?? config.TARGET_ROLES;
  const workModel = config.WORK_MODEL.length ? config.WORK_MODEL : ['remoto', 'híbrido'];
  const allJobs: JobListing[] = [];
  const seenUrls  = new Set<string>();
  let totalCount  = 0;
  let filtered    = 0;

  for (const query of roles) {
    logger.info(`🔍 Buscando: "${query}"`);

    const rawJobs = await scrapeJobs(page, {
      query,
      workModel,
      datePosted:    dateFilter,
      easyApplyOnly: true,
    }, {
      maxPages,
      maxJobs: Math.floor(maxJobs / roles.length) + 5,
    });

    let passed = 0;
    for (const job of rawJobs) {
      if (seenUrls.has(job.url)) continue;
      seenUrls.add(job.url);

      const { passed: ok, reason } = preFilterJob(job);
      if (!ok) { filtered++; logger.info(`  ⛔ ${job.title} @ ${job.company} — ${reason}`); continue; }

      allJobs.push(job);
      totalCount++;
      passed++;
      onJobFound?.({ ...job, n: totalCount });
    }

    logger.info(`  "${query}": ${passed} passaram | ${rawJobs.length - passed} descartadas`);
  }

  if (useGoogleDork) {
    logger.info('🕵️  Google Dorking...');
    try {
      const dorkJobs = await runGoogleDorking(page, roles);
      for (const job of dorkJobs) {
        if (seenUrls.has(job.url)) continue;
        seenUrls.add(job.url);
        const { passed: ok, reason } = preFilterJob(job);
        if (!ok) { filtered++; logger.info(`  ⛔ Dork: ${job.title} — ${reason}`); continue; }
        allJobs.push(job);
        totalCount++;
        onJobFound?.({ ...job, n: totalCount });
      }
      logger.info(`Google Dork: ${dorkJobs.length} extras`);
    } catch (err) { logger.warn(`Dorking falhou: ${err}`); }
  }

  logger.info(`✅ Total: ${allJobs.length} vagas | ${filtered} descartadas no pré-filtro`);
  return allJobs;
}
