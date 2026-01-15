import { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../utils/validate.js';
import { HttpError } from '../utils/httpError.js';
import { ProjectModel } from '../models/Project.js';
import { TaskModel } from '../models/Task.js';
import { ReviewModel } from '../models/Review.js';
import { DelayModel } from '../models/Delay.js';
const createProjectSchema = z.object({
    projectName: z.string().min(1),
    month: z.string().regex(/^\d{4}-\d{2}$/),
    reviewers: z.array(z.string().min(1)).default([]),
    targets: z.object({ midTarget: z.string().default(''), endTarget: z.string().default('') }),
    notes: z.string().optional()
});
const patchProjectSchema = z
    .object({
    projectName: z.string().min(1).optional(),
    reviewers: z.array(z.string().min(1)).optional(),
    targets: z.object({ midTarget: z.string().optional(), endTarget: z.string().optional() }).optional(),
    notes: z.string().optional(),
    status: z.enum(['draft', 'in-progress', 'under-review', 'approved', 'archived']).optional()
})
    .refine((v) => Object.keys(v).length > 0);
async function canAccessProject(user, projectId) {
    if (user.role === 'admin')
        return true;
    const proj = await ProjectModel.findById(projectId).select({ createdBy: 1, reviewers: 1 }).lean();
    if (!proj)
        return null;
    const uid = new mongoose.Types.ObjectId(user._id);
    const isOwner = String(proj.createdBy) === user._id;
    const isReviewer = (proj.reviewers ?? []).some((r) => String(r) === String(uid));
    return isOwner || isReviewer;
}
export function projectsRouter() {
    const router = Router();
    router.post('/', requireAuth, validateBody(createProjectSchema), async (req, res, next) => {
        try {
            const body = req.body;
            const reviewers = body.reviewers.map((id) => new mongoose.Types.ObjectId(id));
            const project = await ProjectModel.create({
                projectName: body.projectName,
                month: body.month,
                createdBy: new mongoose.Types.ObjectId(req.user._id),
                reviewers,
                status: 'draft',
                targets: body.targets,
                notes: body.notes
            });
            res.status(201).json({ project });
        }
        catch (err) {
            next(err);
        }
    });
    router.get('/', requireAuth, async (req, res, next) => {
        try {
            const month = typeof req.query.month === 'string' ? req.query.month : undefined;
            const status = typeof req.query.status === 'string' ? req.query.status : undefined;
            const q = typeof req.query.q === 'string' ? req.query.q : undefined;
            const filter = {};
            if (month)
                filter.month = month;
            if (status)
                filter.status = status;
            if (q)
                filter.projectName = { $regex: q, $options: 'i' };
            if (req.user.role !== 'admin') {
                filter.$or = [{ createdBy: req.user._id }, { reviewers: req.user._id }];
            }
            const projects = await ProjectModel.find(filter).sort({ createdAt: -1 }).lean();
            const projectIds = projects.map((p) => p._id);
            const tasks = await TaskModel.find({ projectId: { $in: projectIds } }).select({ projectId: 1, completion: 1, dueDate: 1 }).lean();
            const completionByProject = new Map();
            const now = new Date();
            for (const t of tasks) {
                const key = String(t.projectId);
                const cur = completionByProject.get(key) ?? { sum: 0, count: 0, overdue: false };
                cur.sum += t.completion ?? 0;
                cur.count += 1;
                if (t.dueDate && t.completion < 100 && t.dueDate.getTime() < now.getTime())
                    cur.overdue = true;
                completionByProject.set(key, cur);
            }
            const enriched = projects.map((p) => {
                const c = completionByProject.get(String(p._id)) ?? { sum: 0, count: 0, overdue: false };
                const completionAvg = c.count ? Math.round((c.sum / c.count) * 100) / 100 : 0;
                return { ...p, completionAvg, overdue: c.overdue };
            });
            res.json({ projects: enriched });
        }
        catch (err) {
            next(err);
        }
    });
    router.get('/:id', requireAuth, async (req, res, next) => {
        try {
            const allowed = await canAccessProject(req.user, req.params.id);
            if (allowed === null)
                throw new HttpError(404, 'Project not found');
            if (!allowed)
                throw new HttpError(403, 'Forbidden');
            const project = await ProjectModel.findById(req.params.id).lean();
            if (!project)
                throw new HttpError(404, 'Project not found');
            res.json({ project });
        }
        catch (err) {
            next(err);
        }
    });
    router.patch('/:id', requireAuth, validateBody(patchProjectSchema), async (req, res, next) => {
        try {
            const allowed = await canAccessProject(req.user, req.params.id);
            if (allowed === null)
                throw new HttpError(404, 'Project not found');
            if (!allowed)
                throw new HttpError(403, 'Forbidden');
            const body = req.body;
            const update = { ...body };
            if (body.reviewers)
                update.reviewers = body.reviewers.map((id) => new mongoose.Types.ObjectId(id));
            const project = await ProjectModel.findByIdAndUpdate(req.params.id, update, { new: true });
            if (!project)
                throw new HttpError(404, 'Project not found');
            res.json({ project });
        }
        catch (err) {
            next(err);
        }
    });
    router.delete('/:id', requireAuth, async (req, res, next) => {
        try {
            const allowed = await canAccessProject(req.user, req.params.id);
            if (allowed === null)
                throw new HttpError(404, 'Project not found');
            if (!allowed)
                throw new HttpError(403, 'Forbidden');
            const project = await ProjectModel.findByIdAndUpdate(req.params.id, { status: 'archived', archivedAt: new Date() }, { new: true });
            if (!project)
                throw new HttpError(404, 'Project not found');
            res.json({ project });
        }
        catch (err) {
            next(err);
        }
    });
    router.post('/:id/tasks', requireAuth, async (req, res, next) => {
        try {
            const allowed = await canAccessProject(req.user, req.params.id);
            if (allowed === null)
                throw new HttpError(404, 'Project not found');
            if (!allowed)
                throw new HttpError(403, 'Forbidden');
            const createTaskSchema = z.object({
                taskName: z.string().min(1),
                planMid: z.string().default(''),
                planEnd: z.string().default(''),
                actualMid: z.string().optional(),
                actualEnd: z.string().optional(),
                completion: z.number().min(0).max(100).default(0),
                priority: z.enum(['low', 'med', 'high']).default('med'),
                dueDate: z.string().datetime().optional(),
                tags: z.array(z.string()).optional()
            });
            const parsed = createTaskSchema.safeParse(req.body);
            if (!parsed.success)
                throw new HttpError(400, parsed.error.message);
            const t = parsed.data;
            const task = await TaskModel.create({
                projectId: new mongoose.Types.ObjectId(req.params.id),
                taskName: t.taskName,
                planMid: t.planMid,
                planEnd: t.planEnd,
                actualMid: t.actualMid,
                actualEnd: t.actualEnd,
                completion: t.completion,
                priority: t.priority,
                dueDate: t.dueDate ? new Date(t.dueDate) : undefined,
                tags: t.tags ?? []
            });
            res.status(201).json({ task });
        }
        catch (err) {
            next(err);
        }
    });
    router.get('/:id/tasks', requireAuth, async (req, res, next) => {
        try {
            const allowed = await canAccessProject(req.user, req.params.id);
            if (allowed === null)
                throw new HttpError(404, 'Project not found');
            if (!allowed)
                throw new HttpError(403, 'Forbidden');
            const tasks = await TaskModel.find({ projectId: req.params.id }).sort({ createdAt: 1 }).lean();
            res.json({ tasks });
        }
        catch (err) {
            next(err);
        }
    });
    router.patch('/tasks/:taskId', requireAuth, async (req, res, next) => {
        try {
            const patchTaskSchema = z
                .object({
                taskName: z.string().min(1).optional(),
                planMid: z.string().optional(),
                planEnd: z.string().optional(),
                actualMid: z.string().optional(),
                actualEnd: z.string().optional(),
                completion: z.number().min(0).max(100).optional(),
                priority: z.enum(['low', 'med', 'high']).optional(),
                dueDate: z.string().datetime().nullable().optional(),
                tags: z.array(z.string()).optional()
            })
                .refine((v) => Object.keys(v).length > 0);
            const parsed = patchTaskSchema.safeParse(req.body);
            if (!parsed.success)
                throw new HttpError(400, parsed.error.message);
            const task = await TaskModel.findById(req.params.taskId);
            if (!task)
                throw new HttpError(404, 'Task not found');
            const allowed = await canAccessProject(req.user, String(task.projectId));
            if (allowed === null)
                throw new HttpError(404, 'Project not found');
            if (!allowed)
                throw new HttpError(403, 'Forbidden');
            const body = parsed.data;
            if (body.dueDate === null)
                task.dueDate = undefined;
            else if (typeof body.dueDate === 'string')
                task.dueDate = new Date(body.dueDate);
            Object.assign(task, { ...body, dueDate: task.dueDate });
            await task.save();
            res.json({ task });
        }
        catch (err) {
            next(err);
        }
    });
    router.delete('/tasks/:taskId', requireAuth, async (req, res, next) => {
        try {
            const task = await TaskModel.findById(req.params.taskId);
            if (!task)
                throw new HttpError(404, 'Task not found');
            const allowed = await canAccessProject(req.user, String(task.projectId));
            if (allowed === null)
                throw new HttpError(404, 'Project not found');
            if (!allowed)
                throw new HttpError(403, 'Forbidden');
            await task.deleteOne();
            res.status(204).send();
        }
        catch (err) {
            next(err);
        }
    });
    router.post('/:id/reviews', requireAuth, requireRole(['leader', 'admin']), async (req, res, next) => {
        try {
            const schema = z.object({
                stage: z.enum(['plan', 'intermediate', 'final']),
                comment: z.string().min(1),
                decision: z.enum(['advice', 'approved', 'changes-requested'])
            });
            const parsed = schema.safeParse(req.body);
            if (!parsed.success)
                throw new HttpError(400, parsed.error.message);
            const project = await ProjectModel.findById(req.params.id);
            if (!project)
                throw new HttpError(404, 'Project not found');
            if (req.user.role !== 'admin') {
                const isReviewer = (project.reviewers ?? []).some((r) => String(r) === req.user._id);
                if (!isReviewer)
                    throw new HttpError(403, 'Forbidden');
            }
            const review = await ReviewModel.create({
                projectId: project._id,
                reviewerId: new mongoose.Types.ObjectId(req.user._id),
                stage: parsed.data.stage,
                comment: parsed.data.comment,
                decision: parsed.data.decision
            });
            if (parsed.data.decision === 'changes-requested') {
                project.status = 'in-progress';
            }
            else if (parsed.data.decision === 'approved' && parsed.data.stage === 'final') {
                project.status = 'approved';
            }
            else {
                project.status = 'under-review';
            }
            await project.save();
            res.status(201).json({ review, project });
        }
        catch (err) {
            next(err);
        }
    });
    router.get('/:id/reviews', requireAuth, async (req, res, next) => {
        try {
            const allowed = await canAccessProject(req.user, req.params.id);
            if (allowed === null)
                throw new HttpError(404, 'Project not found');
            if (!allowed)
                throw new HttpError(403, 'Forbidden');
            const reviews = await ReviewModel.find({ projectId: req.params.id }).sort({ createdAt: -1 }).lean();
            res.json({ reviews });
        }
        catch (err) {
            next(err);
        }
    });
    router.patch('/reviews/:id', requireAuth, requireRole(['leader', 'admin']), async (req, res, next) => {
        try {
            const schema = z
                .object({
                comment: z.string().min(1).optional(),
                decision: z.enum(['advice', 'approved', 'changes-requested']).optional()
            })
                .refine((v) => Object.keys(v).length > 0);
            const parsed = schema.safeParse(req.body);
            if (!parsed.success)
                throw new HttpError(400, parsed.error.message);
            const review = await ReviewModel.findById(req.params.id);
            if (!review)
                throw new HttpError(404, 'Review not found');
            const project = await ProjectModel.findById(review.projectId);
            if (!project)
                throw new HttpError(404, 'Project not found');
            if (req.user.role !== 'admin') {
                const isReviewer = (project.reviewers ?? []).some((r) => String(r) === req.user._id);
                if (!isReviewer)
                    throw new HttpError(403, 'Forbidden');
            }
            Object.assign(review, parsed.data);
            await review.save();
            res.json({ review });
        }
        catch (err) {
            next(err);
        }
    });
    router.post('/:id/delays', requireAuth, async (req, res, next) => {
        try {
            const allowed = await canAccessProject(req.user, req.params.id);
            if (allowed === null)
                throw new HttpError(404, 'Project not found');
            if (!allowed)
                throw new HttpError(403, 'Forbidden');
            const schema = z.object({
                daysDelayed: z.number().min(0),
                percentage: z.number().min(0),
                reason: z.string().min(1),
                countermeasureNextMonth: z.string().min(1),
                recordedAt: z.string().datetime().optional()
            });
            const parsed = schema.safeParse(req.body);
            if (!parsed.success)
                throw new HttpError(400, parsed.error.message);
            const delay = await DelayModel.create({
                projectId: new mongoose.Types.ObjectId(req.params.id),
                daysDelayed: parsed.data.daysDelayed,
                percentage: parsed.data.percentage,
                reason: parsed.data.reason,
                countermeasureNextMonth: parsed.data.countermeasureNextMonth,
                recordedAt: parsed.data.recordedAt ? new Date(parsed.data.recordedAt) : new Date()
            });
            res.status(201).json({ delay });
        }
        catch (err) {
            next(err);
        }
    });
    router.get('/:id/delays', requireAuth, async (req, res, next) => {
        try {
            const allowed = await canAccessProject(req.user, req.params.id);
            if (allowed === null)
                throw new HttpError(404, 'Project not found');
            if (!allowed)
                throw new HttpError(403, 'Forbidden');
            const delays = await DelayModel.find({ projectId: req.params.id }).sort({ recordedAt: -1 }).lean();
            res.json({ delays });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
