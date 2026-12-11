import Database from 'better-sqlite3';
import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { rateLimit, userKey } from '../../middleware/security.middleware';
import { ChatService } from './chat.service';

export function createChatRouter(db: Database.Database): Router {
  const router = Router();
  const chatService = new ChatService(db);

  router.use(authenticate(db));

  router.post('/', rateLimit(20, 60_000, userKey), async (req, res, next) => {
    try {
      const result = await chatService.handleMessage(req.user!.userId, req.body?.message);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}