import { Router } from 'express';
import { authRouter } from './auth.js';
import { projectsRouter } from './projects.js';
import { timeLogsRouter } from './timelogs.js';
import { reportsRouter } from './reports.js';
export function apiRouter() {
    const router = Router();
    router.use('/auth', authRouter());
    router.use('/projects', projectsRouter());
    router.use('/timelogs', timeLogsRouter());
    router.use('/reports', reportsRouter());
    return router;
}
