import type { SearchFilters, DateFilter } from './types';

// LinkedIn usa segundos para o filtro de tempo (f_TPR = time period relative)
const DATE_FILTERS: Record<DateFilter, string | null> = {
  past24Hours:  'r86400',
  pastWeek:     'r604800',
  past2Weeks:   'r1209600',
  pastMonth:    'r2592000',
  past3Months:  'r7776000',
  anytime:      null,         // sem filtro — pega tudo
};

const WORK_MODEL_FILTERS: Record<string, string> = {
  remoto:      '2',
  híbrido:     '3',
  presencial:  '1',
};

export function buildSearchUrl(filters: SearchFilters, start = 0): string {
  const params = new URLSearchParams();
  params.set('keywords', filters.query);
  params.set('location', filters.location ?? 'Brasil');
  params.set('geoId', '106057199');
  params.set('sortBy', 'DD');

  const tpr = DATE_FILTERS[filters.datePosted ?? 'pastMonth'];
  if (tpr) params.set('f_TPR', tpr);

  if (filters.easyApplyOnly !== false) {
    params.set('f_LF', 'f_AL');
  }

  if (filters.workModel?.length) {
    const codes = filters.workModel
      .map(m => WORK_MODEL_FILTERS[m])
      .filter(Boolean)
      .join(',');
    if (codes) params.set('f_WT', codes);
  }

  params.set('start', String(start));
  return 'https://www.linkedin.com/jobs/search/?' + params.toString();
}
