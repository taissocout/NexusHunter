import type { Page } from 'puppeteer';
import type { JobListing, JobSource } from './types';
import { humanDelay } from './browser';
import { logger } from '../config/logger';

// ─── Fontes de dork ───────────────────────────────────────────────────────────

const PORTAL_DORKS = [
  { site: 'gupy.io',             source: 'gupy' as JobSource,         label: 'Gupy'       },
  { site: 'glassdoor.com.br',    source: 'google-dork' as JobSource,  label: 'Glassdoor'  },
  { site: 'nerdin.com.br',       source: 'google-dork' as JobSource,  label: 'Nerdin'     },
  { site: 'catho.com.br',        source: 'google-dork' as JobSource,  label: 'Catho'      },
  { site: 'indeed.com.br',       source: 'google-dork' as JobSource,  label: 'Indeed'     },
  { site: 'infojobs.com.br',     source: 'google-dork' as JobSource,  label: 'InfoJobs'   },
  { site: 'vagas.com.br',        source: 'google-dork' as JobSource,  label: 'Vagas.com'  },
  { site: 'greenhouse.io',       source: 'greenhouse' as JobSource,   label: 'Greenhouse' },
  { site: 'lever.co',            source: 'lever' as JobSource,        label: 'Lever'      },
  { site: 'workable.com',        source: 'google-dork' as JobSource,  label: 'Workable'   },
  { site: 'breezy.hr',           source: 'google-dork' as JobSource,  label: 'Breezy'     },
  { site: 'kenoby.com',          source: 'google-dork' as JobSource,  label: 'Kenoby'     },
  { site: 'inhire.io',           source: 'google-dork' as JobSource,  label: 'InHire'     },
];

const COMPANY_CAREER_SITES = [
  { site: 'tempest.com.br',         label: 'Tempest Security'    },
  { site: 'tempest.gupy.io',        label: 'Tempest (Gupy)'      },
  { site: 'ish.com.br',             label: 'ISH Tecnologia'      },
  { site: 'ish.gupy.io',            label: 'ISH (Gupy)'          },
  { site: 'clavis.com.br',          label: 'Clavis Segurança'    },
  { site: 'axur.com',               label: 'Axur'                 },
  { site: 'cipher.com',             label: 'Cipher/Prosegur'     },
  { site: 'hackersec.com.br',       label: 'HackerSec'           },
  { site: 'redbelt.com.br',         label: 'Redbelt Security'    },
  { site: 'vantico.com.br',         label: 'Vantico'             },
  { site: 'ostec.com.br',           label: 'Ostec'               },
  { site: 'starti.com.br',          label: 'Starti'              },
  { site: 'safeway.com.br',         label: 'Safeway'             },
  { site: 'stefanini.com',          label: 'Stefanini'           },
  { site: 'dxc.com',                label: 'DXC Technology'      },
  { site: 'accenture.com',          label: 'Accenture'           },
  { site: 'ibm.com',                label: 'IBM'                 },
  { site: 'totvs.com',              label: 'TOTVS'               },
  { site: 'nubank.com.br',          label: 'Nubank'              },
  { site: 'nubank.gupy.io',         label: 'Nubank (Gupy)'       },
  { site: 'itau.com.br',            label: 'Itaú'                },
  { site: 'stone.com.br',           label: 'Stone'               },
  { site: 'inter.co',               label: 'Banco Inter'         },
  { site: 'mercadolivre.com.br',    label: 'Mercado Livre'       },
  { site: 'paloaltonetworks.com',   label: 'Palo Alto Networks'  },
  { site: 'crowdstrike.com',        label: 'CrowdStrike'         },
  { site: 'fortinet.com',           label: 'Fortinet'            },
  { site: 'checkpoint.com',         label: 'Check Point'         },
];

// ─── Engines de busca com fallback ───────────────────────────────────────────

type SearchEngine = 'google' | 'bing' | 'duckduckgo';

interface SearchResult {
  url: string;
  title: string;
  snippet: string;
}

async function searchGoogle(page: Page, query: string): Promise<SearchResult[]> {
  const url = 'https://www.google.com/search?q=' + encodeURIComponent(query) + '&num=10&hl=pt-BR&gl=br';
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 25_000 });
  await humanDelay(1500 + Math.random() * 1000);

  // Detecta erro 403 ou captcha
  const pageContent = await page.evaluate(() => document.title + ' ' + document.body?.innerText?.slice(0, 200));
  if (/403|forbidden|captcha|sorry/i.test(pageContent)) {
    throw new Error('Google blocked (403/CAPTCHA)');
  }

  return page.evaluate(() => {
    const items: SearchResult[] = [];
    document.querySelectorAll('#search .g, #rso .g, #rso > div').forEach(card => {
      const titleEl = card.querySelector('h3');
      const linkEl  = card.querySelector('a[href]') as HTMLAnchorElement | null;
      const snipEl  = card.querySelector('.VwiC3b, .IsZvec, .s3v9rd');
      if (!titleEl || !linkEl) return;
      const href = linkEl.href ?? '';
      if (href.startsWith('http') && !href.includes('google.com')) {
        items.push({
          url:     href.split('&sa=')[0].split('&ved=')[0],
          title:   titleEl.textContent?.trim() ?? '',
          snippet: snipEl?.textContent?.trim() ?? '',
        });
      }
    });
    return items;
  });
}

async function searchBing(page: Page, query: string): Promise<SearchResult[]> {
  const url = 'https://www.bing.com/search?q=' + encodeURIComponent(query) + '&cc=br&setlang=pt-BR&count=10';
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 25_000 });
  await humanDelay(1200 + Math.random() * 800);

  return page.evaluate(() => {
    const items: SearchResult[] = [];
    document.querySelectorAll('#b_results .b_algo').forEach(card => {
      const titleEl = card.querySelector('h2 a') as HTMLAnchorElement | null;
      const snipEl  = card.querySelector('.b_caption p, .b_snippet');
      if (!titleEl) return;
      const href = titleEl.href ?? '';
      if (href.startsWith('http') && !href.includes('bing.com')) {
        items.push({
          url:     href,
          title:   titleEl.textContent?.trim() ?? '',
          snippet: snipEl?.textContent?.trim() ?? '',
        });
      }
    });
    return items;
  });
}

async function searchDuckDuckGo(page: Page, query: string): Promise<SearchResult[]> {
  // DuckDuckGo aceita site: operator e não tem 403 agressivo
  const url = 'https://duckduckgo.com/?q=' + encodeURIComponent(query) + '&kl=br-pt&kp=-1';
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 25_000 });
  await humanDelay(2000 + Math.random() * 1000);

  return page.evaluate(() => {
    const items: SearchResult[] = [];
    document.querySelectorAll('[data-testid="result"], .result').forEach(card => {
      const titleEl = card.querySelector('[data-testid="result-title-a"], .result__title a') as HTMLAnchorElement | null;
      const snipEl  = card.querySelector('[data-testid="result-snippet"], .result__snippet');
      if (!titleEl) return;
      const href = titleEl.href ?? '';
      if (href.startsWith('http') && !href.includes('duckduckgo.com')) {
        items.push({
          url:     href.split('?uddg=')[0],
          title:   titleEl.textContent?.trim() ?? '',
          snippet: snipEl?.textContent?.trim() ?? '',
        });
      }
    });
    return items;
  });
}

// ─── Orquestrador com fallback automático ─────────────────────────────────────

// Estado global da engine atual (persiste entre queries da mesma execução)
let currentEngine: SearchEngine = 'google';
let googleFailures = 0;
let bingFailures = 0;

async function searchWithFallback(
  page: Page,
  query: string,
  sourceName: string,
): Promise<Array<SearchResult & { source: JobSource; sourceName: string }>> {
  const engines: SearchEngine[] = currentEngine === 'google'
    ? ['google', 'bing', 'duckduckgo']
    : currentEngine === 'bing'
    ? ['bing', 'duckduckgo', 'google']
    : ['duckduckgo', 'bing', 'google'];

  for (const engine of engines) {
    try {
      let results: SearchResult[] = [];

      if (engine === 'google') {
        results = await searchGoogle(page, query);
        googleFailures = 0;
        if (currentEngine !== 'google') {
          logger.info('  ✅ Google voltou a funcionar');
          currentEngine = 'google';
        }
      } else if (engine === 'bing') {
        results = await searchBing(page, query);
        bingFailures = 0;
        if (currentEngine !== 'bing') {
          logger.info('  ↪ Usando Bing como engine de busca');
          currentEngine = 'bing';
        }
      } else {
        results = await searchDuckDuckGo(page, query);
        if (currentEngine !== 'duckduckgo') {
          logger.info('  ↪ Usando DuckDuckGo como engine de busca');
          currentEngine = 'duckduckgo';
        }
      }

      return results.map(r => ({ ...r, ...detectSource(r.url), sourceName }));

    } catch (err) {
      const msg = String(err);
      if (engine === 'google') {
        googleFailures++;
        logger.warn('  Google 403/CAPTCHA (#' + googleFailures + ') — tentando Bing...');
        if (googleFailures >= 3) currentEngine = 'bing'; // migra permanentemente
        await humanDelay(2000);
      } else if (engine === 'bing') {
        bingFailures++;
        logger.warn('  Bing falhou — tentando DuckDuckGo...');
        await humanDelay(1500);
      } else {
        logger.warn('  Todas as engines falharam para: ' + query.slice(0, 50) + ' | ' + msg.slice(0, 60));
      }
    }
  }

  return [];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function detectSource(url: string): { source: JobSource } {
  if (url.includes('gupy.io'))       return { source: 'gupy' };
  if (url.includes('greenhouse.io')) return { source: 'greenhouse' };
  if (url.includes('lever.co'))      return { source: 'lever' };
  return { source: 'google-dork' };
}

function isJobResult(url: string, title: string, snippet: string): boolean {
  const combined = (url + ' ' + title + ' ' + snippet).toLowerCase();
  const JOB_SIGNALS = [
    'vaga', 'vagas', 'emprego', 'candidatur', 'cargo', 'oportunidade',
    'job', 'jobs', 'career', 'careers', 'hiring', 'apply', 'requisit',
    'analista', 'engenheiro', 'especialista', 'estagio', 'trainee',
    'segurança', 'cibersegurança', 'pentest', 'soc', 'blue team', 'red team',
  ];
  const REJECT = [
    'wikipedia', 'youtube.com/watch', 'facebook.com/video',
    'noticia', '.pdf', 'webinar', 'evento', 'treinamento', 'curso-',
  ];
  return (
    JOB_SIGNALS.some(w => combined.includes(w)) &&
    !REJECT.some(p => url.toLowerCase().includes(p))
  );
}

function extractCompany(url: string, sourceName: string): string {
  for (const c of COMPANY_CAREER_SITES) {
    if (url.includes(c.site.replace(/^www\./, ''))) return c.label;
  }
  try {
    const domain = new URL(url).hostname.replace(/^www\./, '').split('.')[0];
    return domain.charAt(0).toUpperCase() + domain.slice(1).replace(/-/g, ' ');
  } catch { return sourceName; }
}

function extractLocation(text: string): string {
  const m = text.match(/\b(São Paulo|SP|Rio de Janeiro|RJ|Brasília|DF|Curitiba|PR|Porto Alegre|RS|Belo Horizonte|MG|Recife|PE|Salvador|BA|Campinas|Fortaleza|CE)\b/i);
  if (m) return m[0];
  if (/remoto|home.?office/i.test(text)) return 'Remoto — Brasil';
  return 'Brasil';
}

// ─── Monta queries ────────────────────────────────────────────────────────────

interface DorkQuery { query: string; sourceName: string; priority: number; }

function buildAllDorks(roles: string[]): DorkQuery[] {
  const queries: DorkQuery[] = [];
  const top = roles.slice(0, 4);

  for (const portal of PORTAL_DORKS) {
    for (const role of top.slice(0, 2)) {
      queries.push({ query: 'site:' + portal.site + ' "' + role + '"', sourceName: portal.label, priority: 1 });
    }
    queries.push({ query: 'site:' + portal.site + ' "' + top[0] + '" remoto', sourceName: portal.label + ' (remoto)', priority: 1 });
  }

  for (const company of COMPANY_CAREER_SITES) {
    for (const role of top.slice(0, 2)) {
      queries.push({ query: 'site:' + company.site + ' "' + role + '"', sourceName: company.label, priority: 2 });
    }
  }

  const CYBER_TERMS = ['pentest junior', 'SOC analyst junior', 'analista cibersegurança junior', 'blue team junior'];
  for (const term of CYBER_TERMS) {
    for (const company of COMPANY_CAREER_SITES.slice(0, 10)) {
      queries.push({ query: 'site:' + company.site + ' "' + term + '"', sourceName: company.label, priority: 1 });
    }
  }

  for (const role of top) {
    queries.push(
      { query: '"' + role + '" "remoto" "candidatar" site:br -site:linkedin.com', sourceName: 'Web Brasil', priority: 3 },
      { query: '"' + role + '" "home office" "CLT" OR "PJ" site:gupy.io OR site:greenhouse.io', sourceName: 'Multi-plataforma', priority: 2 },
    );
  }

  const seen = new Set<string>();
  return queries
    .filter(q => { if (seen.has(q.query)) return false; seen.add(q.query); return true; })
    .sort((a, b) => a.priority - b.priority);
}

// ─── Entry point ──────────────────────────────────────────────────────────────

export async function runGoogleDorking(page: Page, roles: string[]): Promise<JobListing[]> {
  // Reset engine state a cada execução
  currentEngine = 'google';
  googleFailures = 0;
  bingFailures = 0;

  const allDorks = buildAllDorks(roles);
  const dorks = allDorks.slice(0, 40);

  logger.info('Dorking: ' + dorks.length + ' queries | engine inicial: Google → Bing → DuckDuckGo (fallback automático)');

  const found: JobListing[] = [];
  const seenUrls = new Set<string>();
  let n = 0;

  for (const dork of dorks) {
    n++;
    const engineLabel = currentEngine === 'google' ? '🔍 G' : currentEngine === 'bing' ? '🔷 B' : '🦆 D';
    logger.info('  ' + engineLabel + ' [' + n + '/' + dorks.length + '] ' + dork.sourceName + ': ' + dork.query.slice(0, 55) + '...');

    const results = await searchWithFallback(page, dork.query, dork.sourceName);

    for (const result of results) {
      if (seenUrls.has(result.url)) continue;
      if (!isJobResult(result.url, result.title, result.snippet)) continue;
      seenUrls.add(result.url);

      const combined = result.title + ' ' + result.snippet;
      found.push({
        url:             result.url,
        title:           result.title || dork.sourceName + ' — vaga',
        company:         extractCompany(result.url, dork.sourceName),
        location:        extractLocation(combined),
        workModel:       /remoto|remote|home.?office/i.test(combined) ? 'remoto'
                       : /híbrido|hybrid/i.test(combined) ? 'híbrido'
                       : 'desconhecido',
        jobType:         /estágio|estagio|intern/i.test(combined) ? 'estágio'
                       : /\bCLT\b/.test(combined) ? 'CLT'
                       : /\bPJ\b/.test(combined) ? 'PJ'
                       : 'desconhecido',
        description:     result.snippet,
        hasEasyApply:    false,
        mentionsEnglish: /inglês|english/i.test(combined),
        requiredEnglishLevel: combined.match(/inglês\s*(básico|intermediário|avançado|fluente)/i)?.[1],
        publishedAt:     'recente',
        source:          result.source,
      });
    }

    // Delay anti-ban — mais longo a cada 8 queries ou ao trocar engine
    const longPause = n % 8 === 0;
    await humanDelay(longPause ? 7000 + Math.random() * 3000 : 2000 + Math.random() * 1200);
  }

  logger.info('Dorking: ' + found.length + ' vagas | engines usadas: ' + currentEngine);
  return found;
}
