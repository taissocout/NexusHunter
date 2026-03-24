import type { Page } from 'puppeteer';
import type { JobListing, SearchFilters, WorkModel, JobType } from './types';
import { buildSearchUrl } from './urlBuilder';
import { humanDelay } from './browser';
import { logger } from '../config/logger';

const SEL = {
  jobCard: '[data-occludable-job-id]',
  jobCardLink: 'a.job-card-container__link, a[href*="/jobs/view/"]',
  detailPanel: '.jobs-search__job-details--wrapper, .job-view-layout',
  jobTitle: 'h1.job-details-jobs-unified-top-card__job-title, h1.t-24',
  company: '.job-details-jobs-unified-top-card__company-name a, .jobs-unified-top-card__company-name a',
  location: '.job-details-jobs-unified-top-card__bullet, .jobs-unified-top-card__bullet',
  metadata: '.job-details-jobs-unified-top-card__job-insight, .jobs-unified-top-card__job-insight',
  description: '#job-details, .jobs-description__content',
  easyApplyBtn: '.jobs-apply-button--top-card, button[aria-label*="Candidatura simplificada"], button[aria-label*="Easy Apply"]',
  applicantCount: '.jobs-unified-top-card__applicant-count, .num-applicants__caption',
  salary: '.compensation__salary',
  noResults: '.jobs-search-no-results-banner, .jobs-search-zero-state',
};

const REMOTE_PATTERNS = /\b(remoto|remote|home\s*office|100%\s*remoto)\b/i;
const HYBRID_PATTERNS = /\b(híbrido|hybrid|hibrido)\b/i;
const INTERNSHIP_PATTERNS = /\b(estágio|estagio|estagi[aá]rio|intern|trainee)\b/i;
const CLT_PATTERNS = /\bCLT\b/i;
const PJ_PATTERNS = /\bPJ\b|pessoa\s+jurídica/i;
const ENGLISH_PATTERNS = /\b(inglês|english|fluente|fluency|bilíngue|bilingual)\b/i;
const ENGLISH_LEVEL_PATTERNS = /inglês\s*(básico|intermediário|avançado|fluente)|english\s*(basic|intermediate|advanced|fluent)/i;

const DATE_PATTERNS: Array<{ pattern: RegExp; offsetDays: (m: RegExpMatchArray) => number }> = [
  { pattern: /há (\d+) minutos?/i, offsetDays: () => 0 },
  { pattern: /há (\d+) horas?/i, offsetDays: () => 0 },
  { pattern: /há 1 dia|ontem/i, offsetDays: () => 1 },
  { pattern: /há (\d+) dias?/i, offsetDays: m => parseInt(m[1]) },
  { pattern: /há 1 semana/i, offsetDays: () => 7 },
  { pattern: /há (\d+) semanas?/i, offsetDays: m => parseInt(m[1]) * 7 },
  { pattern: /há 1 mês/i, offsetDays: () => 30 },
  { pattern: /há (\d+) meses?/i, offsetDays: m => parseInt(m[1]) * 30 },
];

function parsePublishedDate(text: string): Date | undefined {
  for (const { pattern, offsetDays } of DATE_PATTERNS) {
    const match = text.match(pattern);
    if (match) {
      const date = new Date();
      date.setDate(date.getDate() - offsetDays(match));
      return date;
    }
  }
  return undefined;
}

function detectWorkModel(texts: string[]): WorkModel {
  const combined = texts.join(' ');
  if (REMOTE_PATTERNS.test(combined)) return 'remoto';
  if (HYBRID_PATTERNS.test(combined)) return 'híbrido';
  if (/\bpresencial\b/i.test(combined)) return 'presencial';
  return 'desconhecido';
}

function detectJobType(texts: string[]): JobType {
  const combined = texts.join(' ');
  if (INTERNSHIP_PATTERNS.test(combined)) return 'estágio';
  if (CLT_PATTERNS.test(combined)) return 'CLT';
  if (PJ_PATTERNS.test(combined)) return 'PJ';
  return 'desconhecido';
}

async function extractJobDetail(page: Page, url: string): Promise<Omit<JobListing, 'url' | 'source'> | null> {
  try {
    await page.waitForSelector(SEL.detailPanel, { timeout: 15_000 });
    await humanDelay(800);

    const data = await page.evaluate((sel) => {
      const text = (s: string): string => document.querySelector(s)?.textContent?.trim() ?? '';
      const textAll = (s: string): string[] =>
        Array.from(document.querySelectorAll(s)).map(el => el.textContent?.trim() ?? '');

      return {
        title: text(sel.jobTitle),
        company: text(sel.company),
        location: text(sel.location),
        metadatas: textAll(sel.metadata),
        description: text(sel.description),
        hasEasyApply: !!document.querySelector(sel.easyApplyBtn),
        applicantCount: text(sel.applicantCount),
        salary: text(sel.salary),
        publishedAt: document.querySelector('time, .job-details-jobs-unified-top-card__posted-date')?.textContent?.trim() ?? '',
      };
    }, SEL);

    if (!data.title || !data.company) return null;

    const allTexts = [data.title, data.location, ...data.metadatas, data.description];

    return {
      title: data.title,
      company: data.company,
      location: data.location,
      workModel: detectWorkModel(allTexts),
      jobType: detectJobType(allTexts),
      publishedAt: data.publishedAt,
      publishedDate: parsePublishedDate(data.publishedAt),
      description: data.description,
      hasEasyApply: data.hasEasyApply,
      mentionsEnglish: ENGLISH_PATTERNS.test(data.description),
      requiredEnglishLevel: data.description.match(ENGLISH_LEVEL_PATTERNS)?.[0],
      salaryRange: data.salary || undefined,
      applicantCount: data.applicantCount || undefined,
    };
  } catch (err) {
    logger.warn(`⚠️  Erro ao extrair vaga ${url}: ${err}`);
    return null;
  }
}

async function collectJobUrls(page: Page): Promise<string[]> {
  return page.evaluate((sel) => {
    return Array.from(document.querySelectorAll<HTMLAnchorElement>(sel.jobCardLink))
      .map(a => a.href.split('?')[0])
      .filter(href => href.includes('/jobs/view/'))
      .filter((href, i, arr) => arr.indexOf(href) === i);
  }, SEL);
}

async function clickJobCard(page: Page, index: number): Promise<boolean> {
  try {
    const cards = await page.$$(SEL.jobCard);
    if (index >= cards.length) return false;
    await cards[index].click();
    await humanDelay(1500);
    await page.waitForSelector(SEL.detailPanel, { timeout: 10_000 });
    return true;
  } catch {
    return false;
  }
}

export interface ScrapeOptions {
  maxPages?: number;
  maxJobs?: number;
}

export async function scrapeJobs(page: Page, filters: SearchFilters, options: ScrapeOptions = {}): Promise<JobListing[]> {
  const { maxPages = 3, maxJobs = 50 } = options;
  const jobs: JobListing[] = [];
  const seenUrls = new Set<string>();
  let currentPage = 0;
  let currentStart = 0;

  logger.info(`🔍 Iniciando scraping: "${filters.query}"`);

  while (currentPage < maxPages && jobs.length < maxJobs) {
    const url = buildSearchUrl(filters, currentStart);
    logger.info(`📄 Página ${currentPage + 1}`);

    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
      await humanDelay(3000);
    } catch (err) {
      logger.warn(`⚠️  Timeout na página ${currentPage + 1}: ${err}`);
      break;
    }

    const noResults = await page.$(SEL.noResults);
    if (noResults) { logger.info('ℹ️  Sem resultados'); break; }

    const pageUrls = await collectJobUrls(page);
    if (!pageUrls.length) { logger.info('ℹ️  Sem cards'); break; }

    logger.info(`📋 ${pageUrls.length} vagas na página ${currentPage + 1}`);

    const cards = await page.$$(SEL.jobCard);
    for (let i = 0; i < Math.min(cards.length, pageUrls.length); i++) {
      const jobUrl = pageUrls[i];
      if (!jobUrl || seenUrls.has(jobUrl)) continue;
      seenUrls.add(jobUrl);
      if (jobs.length >= maxJobs) break;

      const clicked = await clickJobCard(page, i);
      if (!clicked) continue;

      const detail = await extractJobDetail(page, jobUrl);
      if (!detail) continue;

      jobs.push({ ...detail, url: jobUrl, source: 'linkedin' });
      await humanDelay(1000);
    }

    currentPage++;
    currentStart += 25;

    if (currentPage < maxPages && jobs.length < maxJobs) {
      const nextUrl = buildSearchUrl({ ...filters }, currentStart);
      try {
        await page.goto(nextUrl, { waitUntil: 'domcontentloaded', timeout: 60_000 });
        await humanDelay(2000);
        const next = await page.$$(SEL.jobCard);
        if (!next.length) { logger.info('ℹ️  Sem mais páginas'); break; }
      } catch {
        break;
      }
    }
  }

  logger.info(`✅ Scraping finalizado: ${jobs.length} vagas`);
  return jobs;
}
