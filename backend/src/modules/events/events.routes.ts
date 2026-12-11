import Database from 'better-sqlite3';
import { Router } from 'express';
import { authenticate, requireAdmin } from '../../middleware/auth.middleware';
import { parseIdParam } from '../../middleware/validation';
import { EventsService, SearchEventsQuery } from './events.service';

export function createEventsRouter(db: Database.Database): Router {
  const router = Router();
  const eventsService = new EventsService(db);

  router.use(authenticate(db));

  router.get('/', (req, res, next) => {
    try {
      const includePast =
        req.query.includePast === 'true' && req.user?.role === 'admin';
      const events = eventsService.listUpcoming(includePast);
      res.status(200).json({ events });
    } catch (err) {
      next(err);
    }
  });

  router.get('/search', (req, res, next) => {
    try {
      const query: SearchEventsQuery = {
        name: req.query.name as string | undefined,
        venue: req.query.venue as string | undefined,
        category: req.query.category as string | undefined,
        startDate: req.query.startDate as string | undefined,
        endDate: req.query.endDate as string | undefined,
        minPrice: req.query.minPrice as string | undefined,
        maxPrice: req.query.maxPrice as string | undefined,
      };
      const events = eventsService.searchEvents(query);
      res.status(200).json({ events });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', requireAdmin, (req, res, next) => {
    try {
      const event = eventsService.createEvent(req.body);
      res.status(201).json({ event });
    } catch (err) {
      next(err);
    }
  });

  router.put('/:id', requireAdmin, (req, res, next) => {
    try {
      const id = parseIdParam(req.params.id, 'event');
      const event = eventsService.updateEvent(id, req.body);
      res.status(200).json({ event });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', requireAdmin, (req, res, next) => {
    try {
      const id = parseIdParam(req.params.id, 'event');
      eventsService.deleteEvent(id);
      res.status(200).json({ message: 'Event deleted successfully' });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
