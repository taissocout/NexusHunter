import type { Request, Response, NextFunction } from 'express';
import {
  getJobs, getJobById, getStats, getRunLogs,
  updateJobUserStatus, type UserStatus,
} from '../../db/queries';
import { AppError } from '../middlewares/error.middleware';
import { getIsRunning } from '../../scheduler/runner';
import { getNextRunTime } from '../../scheduler/runner';
import { getNeedsManualLogin } from '../../scraper/session';

// GET /api/jobs
export async function listJobs(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { status, userStatus, source, workModel, search, page, limit, minScore, area } = req.query;
    const result = await getJobs({
      status:     status     as string | undefined,
      userStatus: userStatus as string | undefined,
      source:     source     as string | undefined,
      workModel:  workModel  as string | undefined,
      area:       area       as string | undefined,
      search:     search     as string | undefined,
      minScore:   minScore   ? parseFloat(minScore as string) : undefined,
      page:       page       ? parseInt(page  as string) : 1,
      limit:      limit      ? parseInt(limit as string) : 20,
    });
    res.json({ success: true, ...result });
  } catch (err) { next(err); }
}

// GET /api/jobs/:id
export async function getJob(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id  = parseInt(req.params.id);
    if (isNaN(id)) throw new AppError('ID inválido', 400);
    const job = await getJobById(id);
    if (!job) throw new AppError('Vaga não encontrada', 404);
    res.json({ success: true, data: job });
  } catch (err) { next(err); }
}

// PATCH /api/jobs/:id/status
export async function patchJobStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) throw new AppError('ID inválido', 400);
    const { userStatus, notes } = req.body as { userStatus?: string; notes?: string };
    if (!userStatus) throw new AppError('userStatus é obrigatório', 400);

    const VALID: UserStatus[] = ['novo', 'interesse', 'aplicado', 'entrevista', 'rejeitado', 'ignorado'];
    if (!VALID.includes(userStatus as UserStatus)) {
      throw new AppError(`userStatus inválido. Use: ${VALID.join(', ')}`, 400);
    }

    const job = await updateJobUserStatus(id, userStatus as UserStatus, notes);
    res.json({ success: true, data: job });
  } catch (err) { next(err); }
}

// GET /api/jobs/meta/stats
export async function getStatsHandler(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const stats = await getStats();
    res.json({ success: true, data: stats });
  } catch (err) { next(err); }
}

// GET /api/jobs/meta/runs
export async function getRunsHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const limit = req.query.limit ? parseInt(req.query.limit as string) : 10;
    const logs  = await getRunLogs(limit);
    res.json({ success: true, data: logs });
  } catch (err) { next(err); }
}

// GET /api/jobs/meta/bot-status
export async function getBotStatus(_req: Request, res: Response): Promise<void> {
  res.json({
    success: true,
    data: {
      running:         getIsRunning(),
      nextRun:         getNextRunTime(),
      needsManualLogin: getNeedsManualLogin(),
    },
  });
}

// GET /api/jobs/meta/login-status
export async function getLoginStatus(_req: Request, res: Response): Promise<void> {
  res.json({ success: true, data: { needsManualLogin: getNeedsManualLogin() } });
}
