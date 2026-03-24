import type { Browser, Page, Cookie } from 'puppeteer';
import fs from 'fs';
import path from 'path';
import { config } from '../config/env';
import { logger } from '../config/logger';
import { createPage, humanDelay, humanType } from './browser';

const SESSION_PATH = path.resolve(config.SESSION_PATH);
const SESSIONS_DIR = path.dirname(SESSION_PATH);

const LOGGED_IN_SELECTORS = [
  '.global-nav__me-photo',
  '.global-nav__primary-link--active',
  '[data-control-name="identity_welcome_message"]',
  '.feed-identity-module',
  '.scaffold-layout__main',
];

const LOGIN_PAGE_INDICATORS = ['/login', '/authwall', '/uas/login'];
const CHECKPOINT_INDICATORS = ['/checkpoint', '/challenge'];

// Estado global — permite que a API consulte se precisa de login manual
let needsManualLogin = false;
export function getNeedsManualLogin(): boolean { return needsManualLogin; }
export function clearNeedsManualLogin(): void  { needsManualLogin = false; }

export interface SessionResult {
  status: 'active' | 'error' | 'needs_manual_login';
  message?: string;
}

// ── Cookies ───────────────────────────────────────────────────────────────────

async function loadCookies(page: Page): Promise<boolean> {
  if (!fs.existsSync(SESSION_PATH)) return false;
  try {
    const raw     = fs.readFileSync(SESSION_PATH, 'utf-8');
    const cookies = JSON.parse(raw) as Cookie[];
    if (!cookies.length) return false;
    await page.setCookie(...cookies);
    return true;
  } catch { return false; }
}

async function saveSession(page: Page): Promise<void> {
  try {
    fs.mkdirSync(SESSIONS_DIR, { recursive: true });
    const cookies = await page.cookies();
    fs.writeFileSync(SESSION_PATH, JSON.stringify(cookies, null, 2));
    logger.info('Sessão salva em ' + SESSION_PATH);
  } catch (err) { logger.warn('Não foi possível salvar sessão: ' + err); }
}

async function isLoggedIn(page: Page): Promise<boolean> {
  const url = page.url();
  if (LOGIN_PAGE_INDICATORS.some(p => url.includes(p))) return false;
  if (CHECKPOINT_INDICATORS.some(p => url.includes(p)))  return false;
  for (const sel of LOGGED_IN_SELECTORS) {
    const el = await page.$(sel).catch(() => null);
    if (el) return true;
  }
  return false;
}

// ── Login automático via credenciais do .env ──────────────────────────────────

async function tryAutoLogin(page: Page): Promise<boolean> {
  const email    = config.LINKEDIN_EMAIL;
  const password = config.LINKEDIN_PASSWORD;
  if (!email || !password) {
    logger.warn('Credenciais do LinkedIn não configuradas no .env — login automático indisponível');
    return false;
  }

  logger.info('Tentando login automático com credenciais do .env...');
  try {
    await page.goto('https://www.linkedin.com/login', { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await humanDelay(1500);

    await page.waitForSelector('#username', { timeout: 8_000 });
    await humanType(page, '#username', email);
    await humanDelay(600);
    await humanType(page, '#password', password);
    await humanDelay(400);
    await page.click('[data-litms-control-urn="login-submit"], button[type="submit"]');
    await humanDelay(4000);

    const url = page.url();
    if (CHECKPOINT_INDICATORS.some(p => url.includes(p))) {
      logger.warn('Checkpoint/verificação detectado — login automático bloqueado, necessário login manual');
      return false;
    }

    if (await isLoggedIn(page)) {
      logger.info('Login automático bem-sucedido!');
      return true;
    }

    logger.warn('Login automático falhou — credenciais incorretas ou captcha');
    return false;
  } catch (err) {
    logger.warn('Erro no login automático: ' + err);
    return false;
  }
}

// ── Aguarda login manual (quando Chrome está visível) ─────────────────────────

async function waitForManualLogin(page: Page, timeoutMs = 10 * 60 * 1000): Promise<boolean> {
  const start = Date.now();
  logger.info('Aguardando login manual... (máx 10 min)');
  while (Date.now() - start < timeoutMs) {
    if (await isLoggedIn(page)) return true;
    await humanDelay(3000);
  }
  return false;
}

// ── ensureSession ─────────────────────────────────────────────────────────────

export async function ensureSession(browser: Browser): Promise<{
  page: Page;
  result: SessionResult;
  sessionWasRestored: boolean;
}> {
  const page = await createPage(browser);
  needsManualLogin = false;

  // 1. Tenta restaurar sessão salva
  logger.info('Verificando sessão salva...');
  const hasCookies = await loadCookies(page);
  if (hasCookies) {
    logger.info('Cookies encontrados — verificando validade...');
    try {
      await page.goto('https://www.linkedin.com/feed/', { waitUntil: 'domcontentloaded', timeout: 45_000 });
      await humanDelay(2500);
      if (await isLoggedIn(page)) {
        logger.info('Sessão anterior válida!');
        return { page, result: { status: 'active' }, sessionWasRestored: true };
      }
      logger.info('Sessão expirada — tentando login automático...');
    } catch { logger.warn('Erro ao verificar sessão.'); }
  } else {
    logger.info('Nenhuma sessão salva — tentando login automático...');
  }

  // 2. Login automático com credenciais do .env (modo headless/agendado)
  const autoOk = await tryAutoLogin(page);
  if (autoOk) {
    await saveSession(page);
    return { page, result: { status: 'active' }, sessionWasRestored: false };
  }

  // 3. Se headless, não pode abrir janela — sinaliza que precisa de intervenção
  if (config.HEADLESS) {
    logger.error('Bot em modo headless e login automático falhou. Acesse http://localhost:' + (process.env.PORT ?? 3000) + ' e clique em "Fazer Login" para autenticar manualmente.');
    needsManualLogin = true;
    return {
      page,
      result: { status: 'needs_manual_login', message: 'Login automático falhou. Configure LINKEDIN_EMAIL e LINKEDIN_PASSWORD no .env ou use HEADLESS=false para fazer login manual.' },
      sessionWasRestored: false,
    };
  }

  // 4. Fallback: login manual com Chrome visível
  logger.info('Abrindo Chrome para login manual...');
  console.log('');
  console.log('\x1b[32m  ┌─────────────────────────────────────────────────────────┐\x1b[0m');
  console.log('\x1b[32m  │\x1b[0m\x1b[1m   🔐  Faça login no LinkedIn na janela do Chrome         \x1b[0m\x1b[32m│\x1b[0m');
  console.log('\x1b[32m  │\x1b[0m\x1b[2m   2FA, verificação por email, captcha — tudo funciona.  \x1b[0m\x1b[32m│\x1b[0m');
  console.log('\x1b[32m  │\x1b[0m\x1b[2m   O bot detecta quando você entrar e continua.          \x1b[0m\x1b[32m│\x1b[0m');
  console.log('\x1b[32m  └─────────────────────────────────────────────────────────┘\x1b[0m');
  console.log('');

  try {
    await page.goto('https://www.linkedin.com/login', { waitUntil: 'domcontentloaded', timeout: 30_000 });
  } catch {
    await page.goto('https://www.linkedin.com', { waitUntil: 'domcontentloaded', timeout: 30_000 }).catch(() => {});
  }

  if (config.LINKEDIN_EMAIL) {
    try {
      await page.waitForSelector('#username', { timeout: 5_000 });
      await page.evaluate((email) => {
        const el = document.querySelector('#username') as HTMLInputElement | null;
        if (el) { el.value = email; el.dispatchEvent(new Event('input', { bubbles: true })); }
      }, config.LINKEDIN_EMAIL);
    } catch { /* campo não disponível */ }
  }

  const loggedIn = await waitForManualLogin(page);
  if (!loggedIn) {
    return { page, result: { status: 'error', message: 'Timeout: login não detectado em 10 minutos' }, sessionWasRestored: false };
  }

  await saveSession(page);
  return { page, result: { status: 'active' }, sessionWasRestored: false };
}

export async function restoreSessionOnly(browser: Browser): Promise<Page | null> {
  const page = await createPage(browser);
  const hasCookies = await loadCookies(page);
  if (!hasCookies) return null;
  try {
    await page.goto('https://www.linkedin.com/feed/', { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await humanDelay(2000);
    return (await isLoggedIn(page)) ? page : null;
  } catch { return null; }
}
