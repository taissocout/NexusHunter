import { config } from '../config/env';
import type { JobListing } from './types';

// ─── Tech areas válidas — qualquer coisa de TI passa ─────────────────────────

// Palavras-chave que CONFIRMAM que é uma vaga de tech
const TECH_SIGNALS = /\b(
  desenvolvedor|developer|dev\b|
  programador|programmer|
  engenheiro\s+de\s+software|software\s+engineer|
  frontend|front.end|back.end|backend|fullstack|full.stack|
  react|angular|vue|node|nodejs|typescript|javascript|python|java|
  mobile|android|ios|flutter|react\s+native|
  devops|sre|site\s+reliability|plataforma|platform|
  cloud|aws|azure|gcp|kubernetes|k8s|docker|terraform|
  dados|data\s+engineer|engenheiro\s+de\s+dados|cientista\s+de\s+dados|
  data\s+scientist|data\s+analyst|analista\s+de\s+dados|
  bi\b|business\s+intelligence|analytics|
  machine\s+learning|inteligência\s+artificial|ia\b|ml\b|
  segurança\s+da\s+informação|cibersegurança|cybersecurity|
  pentest|pentester|penetration|
  soc\b|blue\s+team|red\s+team|threat|
  analista\s+de\s+segurança|information\s+security|infosec|
  grc\b|compliance|lgpd|iso\s*27001|
  devsecoops|devsecops|appsec|
  vulnerability|vulnerabilidade|
  analista\s+de\s+ti|analista\s+de\s+sistemas|analista\s+de\s+suporte|
  help\s+desk|service\s+desk|suporte\s+técnico|
  redes|network|infra|infraestrutura|
  qa\b|quality\s+assurance|tester|automação\s+de\s+testes|
  scrum|agile|product\s+owner|product\s+manager|
  ux\b|ui\b|designer\s+de\s+produto|product\s+design
)\b/ix;

// ─── Padrões de descarte imediato ────────────────────────────────────────────

// Sênior explícito no título
const SENIOR_TITLE = /\b(s[eê]nior|sr\.?\s|lead\s|head\s+of|principal\s+eng|staff\s+eng|diretor|gerente\s+de\s+ti|cto\b|ciso\b|vp\s+of|chief)\b/i;

// Áreas completamente fora de tech
const WRONG_AREA = /\b(
  vendas\s|comercial\s|marketing\s|
  recursos\s+humanos|\brh\b|
  financeiro\s|contabilidade|
  logística|supply\s+chain|
  jurídico|advogado|
  engenharia\s+civil|arquiteto\s+de\s+imóveis|
  motorista|entregador|motoboy|
  recepcionista|atendente\s+de\s+loja|
  operador\s+de\s+caixa|auxiliar\s+administrativo|
  técnico\s+de\s+segurança\s+do\s+trabalho|
  segurança\s+patrimonial|vigilante|
  enfermeiro|médico|farmacêutico|
  professor\s+de\s+educação|pedagogo
)\b/ix;

// Inglês fluente obrigatório
const FLUENT_REQUIRED = /inglês\s+(fluente|native|nativo|bilingue|bilíngue)|english\s+(required|mandatory|fluent|native|bilingual)/i;

// Presencial sem remoto/híbrido
const PRESENCIAL_ONLY = /\bpresencial\b/i;
const OFFERS_REMOTE   = /\b(remoto|remote|home\s*office|híbrido|hybrid)\b/i;

// Experiência excessiva
const TOO_MUCH_EXP = /(\d+)\s*(?:\+|anos?|years?)\s*(?:de\s*)?(?:experiência|experience)/i;

// ─── Inglês ────────────────────────────────────────────────────────────────────
const ENGLISH_RANKS: Record<string, number> = {
  basico: 1, básico: 1, basic: 1,
  intermediario: 2, intermediário: 2, intermediate: 2,
  avancado: 3, avançado: 3, advanced: 3,
  fluente: 4, fluent: 4,
};

function getCandidateEnglishRank(): number {
  return ENGLISH_RANKS[(config.ENGLISH_LEVEL ?? 'basico').toLowerCase()] ?? 1;
}

// ─── Tags de contexto (usadas no dashboard) ───────────────────────────────────

export type TechArea = 'cyber' | 'dev' | 'devops' | 'data' | 'ti-geral' | 'outro';

export function detectTechArea(title: string, description: string): TechArea {
  const t = (title + ' ' + description).toLowerCase();

  const isCyber   = /pentest|soc\b|blue\s+team|red\s+team|segurança\s+da\s+informação|cibersegurança|cybersecurity|infosec|grc\b|threat\s+intel|devsecops|appsec|vulnerabilid|incident\s+response/i.test(t);
  const isDev     = /desenvolvedor|developer|frontend|backend|fullstack|react|angular|vue|node|python|java|mobile|android|ios|flutter|software\s+eng/i.test(t);
  const isDevOps  = /devops|sre\b|site\s+reliability|kubernetes|k8s|docker|terraform|cloud|aws|azure|gcp|infra/i.test(t);
  const isData    = /dados|data\s+eng|data\s+sci|data\s+anal|cientista\s+de\s+dados|machine\s+learning|bi\b|business\s+intel|analytics|ml\b/i.test(t);
  const isTiGeral = /analista\s+de\s+(ti|sistemas|suporte|redes|infra)|help\s+desk|service\s+desk|network|qa\b|quality\s+assur/i.test(t);

  if (isCyber)  return 'cyber';
  if (isDev)    return 'dev';
  if (isDevOps) return 'devops';
  if (isData)   return 'data';
  if (isTiGeral) return 'ti-geral';
  return 'outro';
}

// ─── Tags extras (salário, contrato, requisitos chave) ────────────────────────

export interface JobTags {
  area:        TechArea;
  level:       'estágio' | 'junior' | 'pleno' | 'desconhecido';
  contract:    'CLT' | 'PJ' | 'estágio' | 'freelance' | 'desconhecido';
  remote:      'remoto' | 'híbrido' | 'presencial' | 'desconhecido';
  english:     string | null;
  topSkills:   string[];
  isEasyApply: boolean;
}

export function extractJobTags(job: JobListing): JobTags {
  const text = (job.title + ' ' + job.description).toLowerCase();

  const level: JobTags['level'] =
    /estágio|estagio|estagi[aá]rio|intern/i.test(text) ? 'estágio' :
    /\bjunior\b|\bjr\.?\b/i.test(text)                 ? 'junior'  :
    /\bpleno\b|\bpl\.?\b/i.test(text)                  ? 'pleno'   : 'desconhecido';

  const contract: JobTags['contract'] =
    /estágio|estagio/i.test(text) ? 'estágio' :
    /\bCLT\b/.test(job.description) && /\bPJ\b/.test(job.description) ? 'CLT' :
    /\bCLT\b/.test(job.description) ? 'CLT' :
    /\bPJ\b|pessoa\s+jurídica/i.test(job.description) ? 'PJ' :
    /freelance|freela/i.test(text) ? 'freelance' : 'desconhecido';

  const SKILL_PATTERNS: [RegExp, string][] = [
    [/\bpython\b/i, 'Python'], [/\bjava\b(?!script)/i, 'Java'],
    [/javascript|js\b/i, 'JavaScript'], [/typescript|ts\b/i, 'TypeScript'],
    [/\breact\b/i, 'React'], [/\bangular\b/i, 'Angular'], [/\bvue\b/i, 'Vue'],
    [/node\.?js/i, 'Node.js'], [/\bdocker\b/i, 'Docker'], [/kubernetes|k8s/i, 'K8s'],
    [/\baws\b/i, 'AWS'], [/\bazure\b/i, 'Azure'], [/\bgcp\b/i, 'GCP'],
    [/terraform/i, 'Terraform'], [/\blinux\b/i, 'Linux'], [/sql\b/i, 'SQL'],
    [/\bgit\b/i, 'Git'], [/\bsiem\b/i, 'SIEM'], [/splunk/i, 'Splunk'],
    [/burp\s*suite/i, 'Burp Suite'], [/metasploit/i, 'Metasploit'],
    [/nmap/i, 'nmap'], [/wireshark/i, 'Wireshark'],
    [/\bci\/cd\b|pipeline/i, 'CI/CD'], [/flutter/i, 'Flutter'],
    [/react\s+native/i, 'React Native'], [/spark\b|databricks/i, 'Spark'],
    [/power\s*bi/i, 'Power BI'], [/tableau/i, 'Tableau'],
  ];

  const topSkills = SKILL_PATTERNS
    .filter(([rx]) => rx.test(job.description))
    .map(([, name]) => name)
    .slice(0, 5);

  const englishMatch = job.description.match(/inglês\s*(básico|intermediário|avançado|fluente)/i);

  return {
    area:        detectTechArea(job.title, job.description),
    level,
    contract,
    remote:      job.workModel as JobTags['remote'],
    english:     englishMatch ? englishMatch[1] : (job.mentionsEnglish ? 'mencionado' : null),
    topSkills,
    isEasyApply: job.hasEasyApply,
  };
}

// ─── Pré-filtro principal ─────────────────────────────────────────────────────

export interface PreFilterResult {
  passed: boolean;
  reason?: string;
}

export function preFilterJob(job: JobListing): PreFilterResult {
  const combined = (job.title + ' ' + (job.description ?? '')).toLowerCase();

  // 1. Área completamente errada (não é tech)
  if (WRONG_AREA.test(combined)) {
    const match = combined.match(WRONG_AREA)?.[0];
    return { passed: false, reason: `Área não-tech: "${match}"` };
  }

  // 2. Verifica se tem pelo menos um sinal de tech (evita vagas genéricas)
  const hasTechSignal = TECH_SIGNALS.test(combined);
  if (!hasTechSignal) {
    return { passed: false, reason: 'Sem sinal de área tech no título/descrição' };
  }

  // 3. Título claramente sênior/executivo
  if (SENIOR_TITLE.test(job.title)) {
    return { passed: false, reason: `Nível sênior/liderança: "${job.title}"` };
  }

  // 4. Inglês fluente obrigatório sem candidato ter
  if (FLUENT_REQUIRED.test(job.description ?? '') && getCandidateEnglishRank() < 4) {
    return { passed: false, reason: 'Inglês fluente obrigatório' };
  }

  // 5. Presencial sem candidato aceitar
  if (PRESENCIAL_ONLY.test(combined) && !OFFERS_REMOTE.test(combined)) {
    const acceptsPresential = config.WORK_MODEL.some(m => m.toLowerCase().includes('presencial'));
    if (!acceptsPresential) {
      return { passed: false, reason: 'Vaga 100% presencial' };
    }
  }

  // 6. Exige 5+ anos
  const expMatch = (job.description ?? '').match(TOO_MUCH_EXP);
  if (expMatch && parseInt(expMatch[1]) >= 5) {
    return { passed: false, reason: `Exige ${expMatch[1]}+ anos de experiência` };
  }

  return { passed: true };
}
