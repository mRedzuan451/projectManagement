import { HttpError } from './httpError.js';
export function validateBody(schema) {
    return (req, _res, next) => {
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
            return next(new HttpError(400, parsed.error.message, 'VALIDATION_ERROR'));
        }
        req.body = parsed.data;
        next();
    };
}
