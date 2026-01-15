import type { ErrorRequestHandler } from 'express';
import { HttpError } from '../utils/httpError.js';

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const status = err instanceof HttpError ? err.status : 500;
  const message = err instanceof Error ? err.message : 'Unknown error';
  const code = err instanceof HttpError ? err.code : undefined;

  res.status(status).json({
    error: {
      message,
      status,
      code
    }
  });
};
