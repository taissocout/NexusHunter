import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

function get(key: string, fallback = ''): string { return process.env[key] ?? fallback; }

export function reloadEnv(): void {
  dotenv.config({ path: path.resolve(process.cwd(), '.env'), override: true });
}

export const config = {
  get PORT()                      { return parseInt(get('PORT', '3000')); },
  get ANTHROPIC_API_KEY()         { return get('ANTHROPIC_API_KEY'); },
  get TELEGRAM_BOT_TOKEN()        { return get('TELEGRAM_BOT_TOKEN'); },
  get TELEGRAM_CHAT_ID()          { return get('TELEGRAM_CHAT_ID'); },
  get LINKEDIN_EMAIL()            { return get('LINKEDIN_EMAIL'); },
  get LINKEDIN_PASSWORD()         { return get('LINKEDIN_PASSWORD'); },
  get CANDIDATE_NAME()            { return get('CANDIDATE_NAME', 'Candidato'); },
  get CANDIDATE_SUMMARY()         { return get('CANDIDATE_SUMMARY'); },
  get CV_PATH()                   { return get('CV_PATH', './assets/curriculo.pdf'); },
  get TARGET_ROLES()              { return get('TARGET_ROLES').split(',').map(r => r.trim()).filter(Boolean); },
  get ENGLISH_LEVEL()             { return get('ENGLISH_LEVEL', 'básico'); },
  get WORK_MODEL()                { return get('WORK_MODEL', 'remoto,híbrido').split(',').map(r => r.trim()).filter(Boolean); },
  get SALARY_EXPECTATION()        { return get('SALARY_EXPECTATION', '3000'); },
  get COLLECT_ONLY()              { return get('COLLECT_ONLY', 'true') === 'true'; },
  get HEADLESS()                  { return get('HEADLESS', 'true') !== 'false'; },
  get MAX_JOBS_PER_RUN()          { return parseInt(get('MAX_JOBS_PER_RUN', '50')); },
  get DELAY_MS()                  { return parseInt(get('DELAY_MS', '2500')); },
  get LOG_LEVEL()                 { return get('LOG_LEVEL', 'info'); },
  get SESSION_PATH()              { return get('SESSION_PATH', './sessions/session.json'); },
  get PUPPETEER_EXECUTABLE_PATH() { return get('PUPPETEER_EXECUTABLE_PATH') || undefined; },
  get CRON_SCHEDULE()             { return get('CRON_SCHEDULE', '0 8 * * *'); },
  get CRON_TIMEZONE()             { return get('CRON_TIMEZONE', 'America/Sao_Paulo'); },
  get CRON_ENABLED()              { return get('CRON_ENABLED', 'true') === 'true'; },
};
