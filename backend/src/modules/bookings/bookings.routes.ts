import Database from 'better-sqlite3';
import { Router } from 'express';
import { authenticate, requireAdmin } from '../../middleware/auth.middleware';
import { parseIdParam } from '../../middleware/validation';
import { BookingsService } from './bookings.service';

export function createEventBookingRouter(db: Database.Database): Router {
  const router = Router();
  const bookingsService = new BookingsService(db);

  router.use(authenticate(db));

  router.post('/:id/book', (req, res, next) => {
    try {
      const eventId = parseIdParam(req.params.id, 'event');
      const result = bookingsService.bookTickets(
        req.user!.userId,
        eventId,
        req.body?.tickets
      );
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/add-seats', requireAdmin, (req, res, next) => {
    try {
      const eventId = parseIdParam(req.params.id, 'event');
      const event = bookingsService.addSeats(eventId, req.body?.seats);
      res.status(200).json({ event });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

export function createBookingsRouter(db: Database.Database): Router {
  const router = Router();
  const bookingsService = new BookingsService(db);

  router.use(authenticate(db));

  router.get('/me', (req, res, next) => {
    try {
      const bookings = bookingsService.getUserBookings(req.user!.userId);
      res.status(200).json({ bookings });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/cancel', (req, res, next) => {
    try {
      const bookingId = parseIdParam(req.params.id, 'booking');
      const result = bookingsService.cancelBooking(req.user!.userId, bookingId);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
