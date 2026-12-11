import cors from 'cors';
import Database from 'better-sqlite3';
import express, { Express } from 'express';
import { authProvider } from './modules/auth/auth-provider';
import { getJwtSecret } from './middleware/auth.middleware';
import { allowedOrigins, securityHeaders } from './middleware/security.middleware';
import { AppError, errorHandler } from './middleware/error.middleware';
import { createAuthRouter } from './modules/auth/auth.routes';
import {
  createBookingsRouter,
  createEventBookingRouter,
} from './modules/bookings/bookings.routes';
import { createChatRouter } from './modules/chat/chat.routes';
import { createEventsRouter } from './modules/events/events.routes';

export function createApp(db: Database.Database): Express {
  const app = express();

  getJwtSecret();
  const origins = allowedOrigins();
  authProvider();

  app.disable('x-powered-by');

  const proxyHops = process.env.TRUST_PROXY_HOPS;
  if (proxyHops !== undefined && proxyHops !== '') {
    if (!/^[0-9]+$/.test(proxyHops) || Number(proxyHops) > 5) {
      throw new Error('Invalid TRUST_PROXY_HOPS');
    }

    app.set('trust proxy', Number(proxyHops));
  }

  app.use(securityHeaders);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || origins.has(origin)) {
          return callback(null, true);
        }

        callback(new AppError('Origin not allowed', 403));
      },
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Authorization', 'Content-Type'],
    })
  );

  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', app: 'Eventora API' });
  });

  app.use('/api/auth', createAuthRouter(db));
  app.use('/api/events', createEventsRouter(db));
  app.use('/api/events', createEventBookingRouter(db));
  app.use('/api/bookings', createBookingsRouter(db));
  app.use('/api/chat', createChatRouter(db));

  app.use((_req, res) => {
    res.status(404).json({ error: 'Route not found' });
  });

  app.use(errorHandler);

  return app;
}