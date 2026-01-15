import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { HttpError } from '../utils/httpError.js';
import { UserModel } from '../models/User.js';

export type AuthUser = {
  _id: string;
  role: 'engineer' | 'leader' | 'admin';
  email: string;
  name: string;
};

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export const requireAuth: RequestHandler = async (req, _res, next) => {
  try {
    const token = req.cookies?.token as string | undefined;
    if (!token) throw new HttpError(401, 'Unauthorized');

    const payload = jwt.verify(token, env.JWT_SECRET) as { sub: string };
    const user = await UserModel.findById(payload.sub).lean();
    if (!user || !user.isActive) throw new HttpError(401, 'Unauthorized');

    req.user = {
      _id: String(user._id),
      role: user.role,
      email: user.email,
      name: user.name
    };

    next();
  } catch (err) {
    next(err);
  }
};

export function requireRole(roles: Array<AuthUser['role']>): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) return next(new HttpError(401, 'Unauthorized'));
    if (!roles.includes(req.user.role)) return next(new HttpError(403, 'Forbidden'));
    next();
  };
}
