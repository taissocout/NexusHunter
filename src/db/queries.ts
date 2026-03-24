import { prisma } from './client';
import type { Job, RunLog, Prisma } from '@prisma/client';
import { logger } from '../config/logger';

export type { Job, RunLog };
export type JobStatus  = 'pending' | 'approved' | 'rejected' | 'skipped';
export type UserStatus = 'novo' | 'interesse' | 'aplicado' | 'entrevista' | 'rejeitado' | 'ignorado';

const EVALUATED: JobStatus[] = ['approved', 'rejected', 'skipped'];

export interface JobInput {
  url: string; title: string; company: string; location: string;
  workModel?: string; jobType?: string; publishedAt?: string; publishedDate?: Date;
  description?: string; hasEasyApply?: boolean; mentionsEnglish?: boolean;
  requiredEnglishLevel?: string; salaryRange?: string; applicantCount?: string; source?: string;
}

export async function upsertJob(input: JobInput): Promise<{ job: Job; action: 'inserted' | 'updated' | 'skipped' }> {
  const existing = await prisma.job.findUnique({ where: { url: input.url } });
  if (existing && EVALUATED.includes(existing.status as JobStatus)) return { job: existing, action: 'skipped' };

  const common = {
    title: input.title, company: input.company, location: input.location,
    workModel: input.workModel ?? 'desconhecido', jobType: input.jobType ?? 'desconhecido',
    publishedAt: input.publishedAt ?? 'recente', publishedDate: input.publishedDate ?? null,
    description: input.description ?? '', hasEasyApply: input.hasEasyApply ?? false,
    mentionsEnglish: input.mentionsEnglish ?? false,
    requiredEnglishLevel: input.requiredEnglishLevel ?? null,
    salaryRange: input.salaryRange ?? null, applicantCount: input.applicantCount ?? null,
    source: input.source ?? 'linkedin',
  };

  const job = await prisma.job.upsert({
    where: { url: input.url },
    create: { ...common, url: input.url },
    update: { ...common },
  });
  return { job, action: existing ? 'updated' : 'inserted' };
}

export async function upsertJobs(inputs: JobInput[]): Promise<{ inserted: number; updated: number; skipped: number }> {
  let inserted = 0, updated = 0, skipped = 0;
  for (const input of inputs) {
    const { action } = await upsertJob(input);
    if (action === 'inserted') inserted++; else if (action === 'updated') updated++; else skipped++;
  }
  logger.info(`DB: ${inserted} novas | ${updated} atualizadas | ${skipped} puladas`);
  return { inserted, updated, skipped };
}

export async function getPendingJobs(): Promise<Job[]> {
  return prisma.job.findMany({ where: { status: 'pending' }, orderBy: { createdAt: 'desc' } });
}

export async function updateJobAiStatus(id: number, status: JobStatus, ai?: { score?: number; reasoning?: string; decision?: string }): Promise<Job> {
  return prisma.job.update({
    where: { id },
    data: {
      status,
      ...(ai?.score !== undefined && { aiScore: ai.score }),
      ...(ai?.reasoning && { aiReasoning: ai.reasoning }),
      ...(ai?.decision  && { aiDecision:  ai.decision }),
    },
  });
}

export async function updateJobUserStatus(id: number, userStatus: UserStatus, notes?: string): Promise<Job> {
  return prisma.job.update({
    where: { id },
    data: {
      userStatus,
      ...(notes !== undefined && { userNotes: notes }),
      ...(userStatus === 'aplicado' && { appliedAt: new Date() }),
    },
  });
}

export interface JobFilters {
  status?: string; userStatus?: string; source?: string; workModel?: string;
  minScore?: number; search?: string; page?: number; limit?: number;
}

export async function getJobs(filters: JobFilters = {}): Promise<{ jobs: Job[]; total: number; pages: number }> {
  const { status, userStatus, source, workModel, minScore, search, page = 1, limit = 20 } = filters;
  const where: Prisma.JobWhereInput = {
    ...(status     && { status }),
    ...(userStatus && { userStatus }),
    ...(source     && { source }),
    ...(workModel  && { workModel }),
    ...(minScore !== undefined && { aiScore: { gte: minScore } }),
    ...(search && { OR: [{ title: { contains: search } }, { company: { contains: search } }] }),
  };
  const [jobs, total] = await Promise.all([
    prisma.job.findMany({ where, orderBy: [{ aiScore: 'desc' }, { createdAt: 'desc' }], skip: (page - 1) * limit, take: limit }),
    prisma.job.count({ where }),
  ]);
  return { jobs, total, pages: Math.ceil(total / limit) };
}

export async function getJobById(id: number): Promise<Job | null> {
  return prisma.job.findUnique({ where: { id } });
}

export async function getStats() {
  const [total, pending, approved, rejected, applied] = await Promise.all([
    prisma.job.count(),
    prisma.job.count({ where: { status: 'pending' } }),
    prisma.job.count({ where: { status: 'approved' } }),
    prisma.job.count({ where: { status: 'rejected' } }),
    prisma.job.count({ where: { userStatus: 'aplicado' } }),
  ]);
  const lastRun = await prisma.runLog.findFirst({ orderBy: { startedAt: 'desc' } });
  return { total, pending, approved, rejected, applied, lastRun };
}

export async function startRunLog(): Promise<RunLog> {
  return prisma.runLog.create({ data: { status: 'running' } });
}

export async function finishRunLog(id: number, stats: { jobsFound: number; jobsApproved: number; jobsRejected: number; jobsSkipped: number }, status: 'completed' | 'failed' = 'completed', errorMessage?: string): Promise<RunLog> {
  return prisma.runLog.update({ where: { id }, data: { finishedAt: new Date(), status, ...stats, ...(errorMessage && { errorMessage }) } });
}

export async function getRunLogs(limit = 10): Promise<RunLog[]> {
  return prisma.runLog.findMany({ orderBy: { startedAt: 'desc' }, take: limit });
}