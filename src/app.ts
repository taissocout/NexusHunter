import express from 'express';
import cors from 'cors';
import path from 'path';
import jobsRouter from './api/routes/jobs.routes';
import { errorMiddleware } from './api/middlewares/error.middleware';

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve o frontend estático
app.use(express.static(path.join(process.cwd(), 'public')));

// API
app.use('/api/jobs', jobsRouter);

// SPA fallback — qualquer rota não-API serve o index.html
app.get('*', (_req, res) => {
  res.sendFile(path.join(process.cwd(), 'public', 'index.html'));
});

app.use(errorMiddleware);

export default app;
