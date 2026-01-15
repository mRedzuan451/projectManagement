import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../utils/httpError.js';
import { ProjectModel } from '../models/Project.js';
import { TaskModel } from '../models/Task.js';
import { DelayModel } from '../models/Delay.js';
export function reportsRouter() {
    const router = Router();
    router.get('/monthly', requireAuth, async (req, res, next) => {
        try {
            const schema = z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) });
            const parsed = schema.safeParse({ month: req.query.month });
            if (!parsed.success)
                throw new HttpError(400, parsed.error.message);
            const filter = { month: parsed.data.month };
            if (req.user.role !== 'admin') {
                filter.$or = [{ createdBy: req.user._id }, { reviewers: req.user._id }];
            }
            const projects = await ProjectModel.find(filter).lean();
            const projectIds = projects.map((p) => p._id);
            const tasks = await TaskModel.find({ projectId: { $in: projectIds } }).lean();
            const delays = await DelayModel.find({ projectId: { $in: projectIds } }).lean();
            const taskAgg = new Map();
            for (const t of tasks) {
                const k = String(t.projectId);
                const cur = taskAgg.get(k) ?? { sum: 0, count: 0 };
                cur.sum += t.completion ?? 0;
                cur.count += 1;
                taskAgg.set(k, cur);
            }
            const delayAgg = new Map();
            for (const d of delays) {
                const k = String(d.projectId);
                const cur = delayAgg.get(k) ?? { daysDelayed: 0, percentage: 0 };
                cur.daysDelayed += d.daysDelayed ?? 0;
                cur.percentage = Math.max(cur.percentage, d.percentage ?? 0);
                delayAgg.set(k, cur);
            }
            const items = projects.map((p) => {
                const t = taskAgg.get(String(p._id)) ?? { sum: 0, count: 0 };
                const completionAvg = t.count ? Math.round((t.sum / t.count) * 100) / 100 : 0;
                const d = delayAgg.get(String(p._id)) ?? { daysDelayed: 0, percentage: 0 };
                return {
                    projectId: String(p._id),
                    projectName: p.projectName,
                    status: p.status,
                    completionAvg,
                    delayDays: d.daysDelayed,
                    delayPercentage: d.percentage
                };
            });
            const avgCompletion = items.length
                ? Math.round((items.reduce((acc, it) => acc + it.completionAvg, 0) / items.length) * 100) / 100
                : 0;
            res.json({ month: parsed.data.month, avgCompletion, items });
        }
        catch (err) {
            next(err);
        }
    });
    router.post('/:projectId/export/pdf', requireAuth, async (req, res, next) => {
        try {
            const project = await ProjectModel.findById(req.params.projectId).lean();
            if (!project)
                throw new HttpError(404, 'Project not found');
            if (req.user.role !== 'admin') {
                const isOwner = String(project.createdBy) === req.user._id;
                const isReviewer = (project.reviewers ?? []).some((r) => String(r) === req.user._id);
                if (!isOwner && !isReviewer)
                    throw new HttpError(403, 'Forbidden');
            }
            const content = `Progress Management Report\n\nProject: ${project.projectName}\nMonth: ${project.month}\nStatus: ${project.status}\n`;
            const pdfBytes = Buffer.from(content, 'utf-8');
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', `attachment; filename="report-${project.month}.pdf"`);
            res.status(200).send(pdfBytes);
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
