import { Router } from 'express';
import {
  listJobs, getJob, patchJobStatus,
  getStatsHandler, getRunsHandler,
  getBotStatus, getLoginStatus,
} from '../controllers/jobs.controller';

const router = Router();

// Vagas
router.get('/',              listJobs);
router.get('/:id',           getJob);
router.patch('/:id/status',  patchJobStatus);

// Dashboard meta
router.get('/meta/stats',        getStatsHandler);
router.get('/meta/runs',         getRunsHandler);
router.get('/meta/bot-status',   getBotStatus);
router.get('/meta/login-status', getLoginStatus);

export default router;
