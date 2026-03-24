import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import type { Browser, Page } from 'puppeteer';
import { config } from '../config/env';
import { logger } from '../config/logger';
import { logger } from '../config/logger';

puppeteer.use(StealthPlugin());

export async function createBrowser(headless?: boolean): Promise<Browser> {
  const isHeadless = headless !== undefined ? headless : config.HEADLESS;
  logger.info('Iniciando browser (headless=' + isHeadless + ')...');

  const executablePath = config.PUPPETEER_EXECUTABLE_PATH || undefined;

  const browser = await puppeteer.launch({
    headless: isHeadless,
    executablePath,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-blink-features=AutomationControlled',
      '--disable-infobars',
      '--window-size=1366,768',
      '--disable-dev-shm-usage',
    ],
  });

  logger.info('Browser iniciado');
  return browser;
}

export async function createPage(browser: Browser): Promise<Page> {
  const page = await browser.newPage();
  await page.setViewport({ width: 1366, height: 768 });
  await page.setUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
  );
  await page.evaluateOnNewDocument(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
    const w = globalThis as Record<string, unknown>;
    delete w['cdc_adoQpoasnfa76pfcZLmcfl_Array'];
    delete w['cdc_adoQpoasnfa76pfcZLmcfl_Promise'];
    delete w['cdc_adoQpoasnfa76pfcZLmcfl_Symbol'];
  });
  return page;
}

export async function humanDelay(ms: number): Promise<void> {
  const jitter = Math.floor(Math.random() * 400) - 200;
  await new Promise(r => setTimeout(r, Math.max(100, ms + jitter)));
}

export async function humanType(page: Page, selector: string, text: string): Promise<void> {
  await page.click(selector);
  await page.evaluate((sel) => {
    const el = document.querySelector(sel) as HTMLInputElement | null;
    if (el) el.value = '';
  }, selector);
  for (const char of text) {
    await page.keyboard.type(char, { delay: Math.floor(Math.random() * 80) + 40 });
  }
}
