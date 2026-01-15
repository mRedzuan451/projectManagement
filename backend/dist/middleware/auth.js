import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { HttpError } from '../utils/httpError.js';
import { UserModel } from '../models/User.js';
export const requireAuth = async (req, _res, next) => {
    try {
        const token = req.cookies?.token;
        if (!token)
            throw new HttpError(401, 'Unauthorized');
        const payload = jwt.verify(token, env.JWT_SECRET);
        const user = await UserModel.findById(payload.sub).lean();
        if (!user || !user.isActive)
            throw new HttpError(401, 'Unauthorized');
        req.user = {
            _id: String(user._id),
            role: user.role,
            email: user.email,
            name: user.name
        };
        next();
    }
    catch (err) {
        next(err);
    }
};
export function requireRole(roles) {
    return (req, _res, next) => {
        if (!req.user)
            return next(new HttpError(401, 'Unauthorized'));
        if (!roles.includes(req.user.role))
            return next(new HttpError(403, 'Forbidden'));
        next();
    };
}
