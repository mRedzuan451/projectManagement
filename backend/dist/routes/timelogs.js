import { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../utils/httpError.js';
import { TimeLogModel } from '../models/TimeLog.js';
export function timeLogsRouter() {
    const router = Router();
    router.post('/', requireAuth, async (req, res, next) => {
        try {
            const schema = z.object({
                userId: z.string().optional(),
                projectId: z.string().optional(),
                date: z.string().datetime(),
                start: z.string().regex(/^\d{2}:\d{2}$/),
                end: z.string().regex(/^\d{2}:\d{2}$/),
                remarks: z.string().optional()
            });
            const parsed = schema.safeParse(req.body);
            if (!parsed.success)
                throw new HttpError(400, parsed.error.message);
            const userId = parsed.data.userId ?? req.user._id;
            if (req.user.role !== 'admin' && userId !== req.user._id)
                throw new HttpError(403, 'Forbidden');
            const timeLog = await TimeLogModel.create({
                userId: new mongoose.Types.ObjectId(userId),
                projectId: parsed.data.projectId ? new mongoose.Types.ObjectId(parsed.data.projectId) : undefined,
                date: new Date(parsed.data.date),
                start: parsed.data.start,
                end: parsed.data.end,
                hours: 0,
                remarks: parsed.data.remarks
            });
            res.status(201).json({ timeLog });
        }
        catch (err) {
            next(err);
        }
    });
    router.get('/', requireAuth, async (req, res, next) => {
        try {
            const schema = z.object({
                userId: z.string().optional(),
                projectId: z.string().optional(),
                from: z.string().datetime().optional(),
                to: z.string().datetime().optional()
            });
            const parsed = schema.safeParse({
                userId: req.query.userId,
                projectId: req.query.projectId,
                from: req.query.from,
                to: req.query.to
            });
            if (!parsed.success)
                throw new HttpError(400, parsed.error.message);
            const userId = parsed.data.userId ?? req.user._id;
            if (req.user.role !== 'admin' && userId !== req.user._id)
                throw new HttpError(403, 'Forbidden');
            const filter = { userId };
            if (parsed.data.projectId)
                filter.projectId = parsed.data.projectId;
            if (parsed.data.from || parsed.data.to) {
                filter.date = {};
                if (parsed.data.from)
                    filter.date.$gte = new Date(parsed.data.from);
                if (parsed.data.to)
                    filter.date.$lte = new Date(parsed.data.to);
            }
            const timeLogs = await TimeLogModel.find(filter).sort({ date: -1 }).lean();
            res.json({ timeLogs });
        }
        catch (err) {
            next(err);
        }
    });
    router.patch('/:id', requireAuth, async (req, res, next) => {
        try {
            const schema = z
                .object({
                projectId: z.string().nullable().optional(),
                date: z.string().datetime().optional(),
                start: z.string().regex(/^\d{2}:\d{2}$/).optional(),
                end: z.string().regex(/^\d{2}:\d{2}$/).optional(),
                remarks: z.string().optional()
            })
                .refine((v) => Object.keys(v).length > 0);
            const parsed = schema.safeParse(req.body);
            if (!parsed.success)
                throw new HttpError(400, parsed.error.message);
            const timeLog = await TimeLogModel.findById(req.params.id);
            if (!timeLog)
                throw new HttpError(404, 'TimeLog not found');
            if (req.user.role !== 'admin' && String(timeLog.userId) !== req.user._id)
                throw new HttpError(403, 'Forbidden');
            const body = parsed.data;
            if (body.projectId === null)
                timeLog.projectId = undefined;
            else if (typeof body.projectId === 'string')
                timeLog.projectId = new mongoose.Types.ObjectId(body.projectId);
            if (body.date)
                timeLog.date = new Date(body.date);
            if (body.start)
                timeLog.start = body.start;
            if (body.end)
                timeLog.end = body.end;
            if (typeof body.remarks === 'string')
                timeLog.remarks = body.remarks;
            await timeLog.save();
            res.json({ timeLog });
        }
        catch (err) {
            next(err);
        }
    });
    router.delete('/:id', requireAuth, async (req, res, next) => {
        try {
            const timeLog = await TimeLogModel.findById(req.params.id);
            if (!timeLog)
                throw new HttpError(404, 'TimeLog not found');
            if (req.user.role !== 'admin' && String(timeLog.userId) !== req.user._id)
                throw new HttpError(403, 'Forbidden');
            await timeLog.deleteOne();
            res.status(204).send();
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
