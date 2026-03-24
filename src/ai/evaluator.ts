import Anthropic from '@anthropic-ai/sdk';
import { config } from '../config/env';
import { logger } from '../config/logger';
import { getPendingJobs, updateJobAiStatus } from '../db/queries';
import type { Job } from '@prisma/client';
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

function getClient(): Anthropic {
  return new Anthropic({ apiKey: config.ANTHROPIC_API_KEY });
}

interface AiEvaluation {
  score:        number;
  decision:     'approved' | 'rejected';
  reasoning:    string;
  dealBreakers: string[];
  matches:      string[];
  coverLetter?: string;
}

function buildPrompt(job: Job, cvSummary: string): string {
  const description = job.description.slice(0, 3000);
  const englishOk   = ['fluente', 'avançado'].includes(config.ENGLISH_LEVEL.toLowerCase());

  return [
    'Voce e um recrutador especialista em TI e Ciberseguranca no Brasil.',
    'Avalie COM RIGOR se esta vaga e adequada para este candidato especifico.',
    '',
    'PERFIL DO CANDIDATO:',
    cvSummary,
    '',
    'Preferencias:',
    `- Ingles: ${config.ENGLISH_LEVEL}`,
    `- Modelo aceito: ${config.WORK_MODEL.join(', ')}`,
    `- Pretensao salarial: R$ ${config.SALARY_EXPECTATION}`,
    '',
    'VAGA:',
    `Titulo: ${job.title}`,
    `Empresa: ${job.company}`,
    `Local: ${job.location} | Modelo: ${job.workModel}`,
    `Easy Apply: ${job.hasEasyApply} | Ingles exigido: ${job.requiredEnglishLevel ?? 'nao especificado'}`,
    `Salario: ${job.salaryRange ?? 'nao informado'}`,
    '',
    'DESCRICAO:',
    description,
    '',
    'APROVADA (score 7-10):',
    '- Area: seguranca da informacao, pentest, SOC, blue/red team, GRC, devsecops, cloud security, resposta a incidentes',
    '- Nivel: junior, estagio, trainee, entry-level ou sem nivel especificado',
    `- Ingles compativel (candidato tem: ${config.ENGLISH_LEVEL})`,
    `- Modelo compativel (aceito: ${config.WORK_MODEL.join('/')})`,
    '',
    'REJEITADA (qualquer um):',
    '- Area errada (vendas, marketing, financeiro, rh, engenharia civil, etc)',
    '- Senior/lead/gerente sem aceitar junior',
    '- Ingles fluente obrigatorio sem candidato ter',
    '- Presencial sem candidato aceitar',
    '- 5+ anos de experiencia exigidos',
    englishOk ? '' : '\nATENCAO: candidato NAO tem ingles fluente. Rejeite vagas que exigem.',
    '',
    'Responda SOMENTE JSON valido sem markdown:',
    '{"score":<0-10>,"decision":"<approved|rejected>","reasoning":"<2-3 frases>",',
    '"dealBreakers":["<problemas>"],"matches":["<pontos positivos>"],',
    '"coverLetter":"<carta 3 paragrafos em portugues SO se approved, omita se rejected>"}',
  ].join('\n');
}

async function evaluateJob(job: Job, cvSummary: string): Promise<AiEvaluation> {
  const client = getClient();

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await client.messages.create({
        model:      'claude-haiku-4-5-20251001',
        max_tokens: 1500,
        messages:   [{ role: 'user', content: buildPrompt(job, cvSummary) }],
      });

      const text   = response.content[0].type === 'text' ? response.content[0].text : '{}';
      const parsed = JSON.parse(text.replace(/```json|```/g, '').trim()) as AiEvaluation;
      if (parsed.score < 5 && parsed.decision === 'approved') parsed.decision = 'rejected';
      return parsed;
    } catch (err) {
      logger.warn(`Avaliação tentativa ${attempt} falhou: ${err}`);
      if (attempt < 3) await new Promise(r => setTimeout(r, 2000));
    }
  }
  throw new Error('Falha após 3 tentativas');
}

export function loadCvSummary(cvPath?: string): string {
  const resolved = cvPath ? path.resolve(cvPath) : path.resolve(config.CV_PATH);
  if (fs.existsSync(resolved)) {
    try {
      const text = execSync(`pdftotext ${JSON.stringify(resolved)} -`, { encoding: 'utf-8', stdio: 'pipe' }) as string;
      if (text?.trim().length > 50) return text.slice(0, 3000);
    } catch { /* pdftotext não instalado */ }
    try {
      const text = fs.readFileSync(resolved, 'utf-8');
      if (text.trim().length > 50) return text.slice(0, 3000);
    } catch { /* ignore */ }
  }
  return config.CANDIDATE_SUMMARY || 'Candidato júnior em cibersegurança buscando primeira experiência profissional.';
}

export interface AiRunStats {
  evaluated: number;
  approved:  number;
  rejected:  number;
  failed:    number;
  coverLetters: Map<number, string>;
}

export async function runAiFilter(concurrency = 3, cvPath?: string): Promise<AiRunStats> {
  const pending = await getPendingJobs();
  logger.info(`🤖 Avaliando ${pending.length} vagas com IA...`);

  const stats: AiRunStats = { evaluated: 0, approved: 0, rejected: 0, failed: 0, coverLetters: new Map() };
  if (!pending.length) { logger.info('Nenhuma vaga pendente'); return stats; }

  const cvSummary = loadCvSummary(cvPath);

  for (let i = 0; i < pending.length; i += concurrency) {
    await Promise.all(pending.slice(i, i + concurrency).map(async job => {
      try {
        const ev = await evaluateJob(job, cvSummary);
        await updateJobAiStatus(job.id, ev.decision === 'approved' ? 'approved' : 'rejected', {
          score:     ev.score,
          reasoning: ev.reasoning + (ev.dealBreakers?.length ? ' | ' + ev.dealBreakers.join(', ') : ''),
          decision:  ev.decision,
        });

        if (ev.decision === 'approved' && ev.coverLetter) stats.coverLetters.set(job.id, ev.coverLetter);
        stats.evaluated++;
        if (ev.decision === 'approved') stats.approved++; else stats.rejected++;

        const tag  = ev.decision === 'approved' ? '✅' : '❌';
        const info = ev.decision === 'approved'
          ? (ev.matches?.length    ? ' ✓ ' + ev.matches.slice(0, 2).join(', ')    : '')
          : (ev.dealBreakers?.length ? ' ✗ ' + ev.dealBreakers[0] : '');
        logger.info(`${tag} [${ev.score}/10] ${job.title} @ ${job.company}${info}`);
      } catch (err) {
        logger.error(`Falha ao avaliar "${job.title}": ${err}`);
        stats.failed++;
      }
    }));
    await new Promise(r => setTimeout(r, 500));
  }

  logger.info(`🤖 IA: ${stats.approved} aprovadas | ${stats.rejected} rejeitadas | ${stats.failed} erros`);
  return stats;
}
