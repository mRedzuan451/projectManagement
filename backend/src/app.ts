import express, { type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { env } from './config/env.js';
import { apiRouter } from './routes/index.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFound } from './middleware/notFound.js';
import { logger } from './utils/logger.js';

export function createApp() {
  const app = express();

  const pinoHttpMw = pinoHttp as unknown as (opts: { logger: typeof logger }) => ReturnType<typeof express.json>;

  app.use(
    cors({
      origin: env.CORS_ORIGIN,
      credentials: true
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(pinoHttpMw({ logger }));

  app.get('/healthz', (_req: Request, res: Response) => {
    res.status(200).json({ ok: true });
  });

  app.use('/api', apiRouter());

  app.get('/api/openapi.json', (_req: Request, res: Response) => {
    try {
      const p = resolve(process.cwd(), 'openapi', 'generated.json');
      const raw = readFileSync(p, 'utf-8');
      res.type('application/json').status(200).send(raw);
    } catch {
      res.status(404).json({ error: { message: 'OpenAPI not generated', status: 404 } });
    }
  });

  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(undefined, { swaggerUrl: '/api/openapi.json' }));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
