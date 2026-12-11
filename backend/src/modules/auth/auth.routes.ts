import Database from 'better-sqlite3';
import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { ipKey, rateLimit, userKey } from '../../middleware/security.middleware';
import { AuthService } from './auth.service';

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

export function createAuthRouter(db: Database.Database): Router {
  const router = Router();
  const authService = new AuthService(db);
  const requireAuth = authenticate(db);

  router.post(
    '/register',
    rateLimit(5, FIFTEEN_MINUTES_MS, ipKey),
    async (req, res, next) => {
      try {
        const result = await authService.register(req.body);
        res.status(201).json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/login',
    rateLimit(10, FIFTEEN_MINUTES_MS, ipKey),
    async (req, res, next) => {
      try {
        const result = await authService.login(req.body);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch('/me', requireAuth, (req, res, next) => {
    try {
      const user = authService.updateProfile(req.user!.userId, req.body?.name);
      res.json({ user });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/change-password',
    requireAuth,
    rateLimit(10, FIFTEEN_MINUTES_MS, userKey),
    async (req, res, next) => {
      try {
        await authService.changePassword(
          req.user!.userId,
          req.body?.currentPassword,
          req.body?.newPassword
        );
        res.json({ message: 'Password changed successfully' });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}