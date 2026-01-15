import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { validateBody } from '../utils/validate.js';
import { UserModel } from '../models/User.js';
import { HttpError } from '../utils/httpError.js';
import { signAuthToken } from '../services/jwt.js';
import { requireAuth } from '../middleware/auth.js';
const registerSchema = z.object({
    name: z.string().min(1),
    email: z.string().email(),
    password: z.string().min(8),
    role: z.enum(['engineer', 'leader', 'admin']).optional(),
    department: z.string().optional()
});
const loginSchema = z.object({
    email: z.string().email(),
    password: z.string().min(1)
});
function setAuthCookie(res, token) {
    res.cookie('token', token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/'
    });
}
export function authRouter() {
    const router = Router();
    const authLimiter = rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 50,
        standardHeaders: true,
        legacyHeaders: false
    });
    router.post('/register', authLimiter, validateBody(registerSchema), async (req, res, next) => {
        try {
            const { name, email, password, role, department } = req.body;
            const existing = await UserModel.findOne({ email: email.toLowerCase() });
            if (existing)
                throw new HttpError(409, 'Email already registered');
            const passwordHash = await bcrypt.hash(password, 10);
            const user = await UserModel.create({
                name,
                email: email.toLowerCase(),
                role: role ?? 'engineer',
                department,
                passwordHash,
                isActive: true
            });
            const token = signAuthToken(String(user._id));
            setAuthCookie(res, token);
            res.status(201).json({
                user: { _id: String(user._id), name: user.name, email: user.email, role: user.role, department: user.department }
            });
        }
        catch (err) {
            next(err);
        }
    });
    router.post('/login', authLimiter, validateBody(loginSchema), async (req, res, next) => {
        try {
            const { email, password } = req.body;
            const user = await UserModel.findOne({ email: email.toLowerCase() });
            if (!user || !user.isActive)
                throw new HttpError(401, 'Invalid credentials');
            const ok = await bcrypt.compare(password, user.passwordHash);
            if (!ok)
                throw new HttpError(401, 'Invalid credentials');
            const token = signAuthToken(String(user._id));
            setAuthCookie(res, token);
            res.json({
                user: { _id: String(user._id), name: user.name, email: user.email, role: user.role, department: user.department }
            });
        }
        catch (err) {
            next(err);
        }
    });
    router.get('/me', requireAuth, async (req, res) => {
        res.json({ user: req.user });
    });
    router.post('/logout', (_req, res) => {
        res.clearCookie('token', { path: '/' });
        res.status(200).json({ ok: true });
    });
    return router;
}
