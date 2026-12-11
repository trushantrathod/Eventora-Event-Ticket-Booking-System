import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, seedUserAndToken, TestContext } from './helpers';

const DAY_MS = 24 * 60 * 60 * 1000;

describe('Bookings & Seats API', () => {
  let ctx: TestContext;
  let adminToken: string;
  let userOneToken: string;
  let userTwoToken: string;

  const futureDate = (daysFromNow: number): string =>
    new Date(Date.now() + daysFromNow * DAY_MS).toISOString();

  const pastDate = (daysAgo: number): string =>
    new Date(Date.now() - daysAgo * DAY_MS).toISOString();

  const createEvent = async (overrides: Record<string, unknown> = {}) => {
    const res = await request(ctx.app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        event_code: `EVT-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        name: 'Symphony Under The Stars',
        venue: 'Royal Opera House',
        category: 'concert',
        date_time: futureDate(7),
        ticket_price: 1200,
        seats_available: 10,
        ...overrides,
      });

    return res.body.event;
  };

  const bookEvent = (eventId: number, token: string, tickets: unknown) =>
    request(ctx.app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${token}`)
      .send({ tickets });

  const addSeatsToEvent = (eventId: number, token: string, seats: unknown) =>
    request(ctx.app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${token}`)
      .send({ seats });

  const getMyBookings = (token: string) =>
    request(ctx.app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${token}`);

  const cancelBooking = (bookingId: number, token: string) =>
    request(ctx.app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${token}`);

  beforeEach(() => {
    ctx = createTestContext();

    adminToken = seedUserAndToken(ctx.db, {
      name: 'Admin',
      email: 'admin@eventora.com',
      role: 'admin',
    }).token;

    userOneToken = seedUserAndToken(ctx.db, {
      name: 'Riya',
      email: 'riya@eventora.com',
      role: 'user',
    }).token;

    userTwoToken = seedUserAndToken(ctx.db, {
      name: 'Kabir',
      email: 'kabir@eventora.com',
      role: 'user',
    }).token;
  });

  afterEach(() => {
    ctx.cleanup();
  });

  describe('POST /api/events/:id/book', () => {
    it('books tickets, reduces seats_available, and snapshots total_price', async () => {
      const event = await createEvent({ ticket_price: 1250, seats_available: 10 });

      const bookRes = await bookEvent(event.id, userOneToken, 3);

      expect(bookRes.status).toBe(201);
      expect(bookRes.body.booking).toMatchObject({
        event_id: event.id,
        tickets: 3,
        total_price: 3750,
        status: 'confirmed',
      });
      expect(bookRes.body.booking.booked_at).toBeTypeOf('string');
      expect(bookRes.body.seats_available).toBe(7);

      await request(ctx.app)
        .put(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ticket_price: 2000 });

      const myBookings = await getMyBookings(userOneToken);

      expect(myBookings.status).toBe(200);
      expect(myBookings.body.bookings[0].total_price).toBe(3750);
    });

    it('rejects 0, negative, decimal, or excessive ticket counts without changing seats', async () => {
      const event = await createEvent({ seats_available: 5 });
      const invalidCounts = [0, -2, 1.5, 6, '2', null];

      for (const badTickets of invalidCounts) {
        const res = await bookEvent(event.id, userOneToken, badTickets);
        expect(res.status).toBe(400);
      }

      const listRes = await request(ctx.app)
        .get('/api/events')
        .set('Authorization', `Bearer ${userOneToken}`);

      expect(listRes.body.events[0].seats_available).toBe(5);
    });

    it('rejects booking an event whose date and time have already passed', async () => {
      const pastEvent = await createEvent({
        event_code: 'PAST-EVT-1',
        date_time: pastDate(1),
        seats_available: 20,
      });

      const res = await bookEvent(pastEvent.id, userOneToken, 2);

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/past|already started/i);
    });

    it('returns 404 when booking a non-existent event', async () => {
      const res = await bookEvent(99999, userOneToken, 1);

      expect(res.status).toBe(404);
    });
  });

  describe('POST /api/events/:id/add-seats', () => {
    it('allows an admin to add seats to an event', async () => {
      const event = await createEvent({ seats_available: 15 });

      const res = await addSeatsToEvent(event.id, adminToken, 35);

      expect(res.status).toBe(200);
      expect(res.body.event.seats_available).toBe(50);
    });

      it('rejects adding seats to a past event', async () => {
    const event = await createEvent({
      date_time: pastDate(1),
      seats_available: 10,
    });

    const res = await addSeatsToEvent(
      event.id,
      adminToken,
      5
    );

    expect(res.status).toBe(400);
    expect(res.body.error).toBe(
      'Cannot add seats to an event that has already started or passed'
    );

    const updatedEvent = ctx.db
      .prepare('SELECT seats_available FROM events WHERE id = ?')
      .get(event.id) as { seats_available: number };

    expect(updatedEvent.seats_available).toBe(10);
  });

    it('rejects non-admin users with 403 and invalid seat values with 400', async () => {
      const event = await createEvent({ seats_available: 15 });

      const forbiddenRes = await addSeatsToEvent(event.id, userOneToken, 20);
      expect(forbiddenRes.status).toBe(403);

      const zeroSeatsRes = await addSeatsToEvent(event.id, adminToken, 0);
      expect(zeroSeatsRes.status).toBe(400);

      const floatSeatsRes = await addSeatsToEvent(event.id, adminToken, 5.5);
      expect(floatSeatsRes.status).toBe(400);
    });
  });

  describe('GET /api/bookings/me', () => {
    it('returns only the logged-in user bookings with event details', async () => {
      const eventA = await createEvent({ event_code: 'EVT-A', name: 'Jazz Night' });
      const eventB = await createEvent({ event_code: 'EVT-B', name: 'Tech Conf' });

      await bookEvent(eventA.id, userOneToken, 2);
      await bookEvent(eventB.id, userTwoToken, 1);

      const res = await getMyBookings(userOneToken);

      expect(res.status).toBe(200);
      expect(res.body.bookings).toHaveLength(1);
      expect(res.body.bookings[0]).toMatchObject({
        event_id: eventA.id,
        event_name: 'Jazz Night',
        event_code: 'EVT-A',
        tickets: 2,
        status: 'confirmed',
      });
    });
  });

  describe('POST /api/bookings/:id/cancel', () => {
    it('cancels a booking, restores seats, and blocks cancelling twice', async () => {
      const event = await createEvent({ seats_available: 10 });
      const bookRes = await bookEvent(event.id, userOneToken, 4);
      const bookingId = bookRes.body.booking.id;

      const cancelRes = await cancelBooking(bookingId, userOneToken);

      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.booking.status).toBe('cancelled');
      expect(cancelRes.body.seats_available).toBe(10);

      const cancelAgainRes = await cancelBooking(bookingId, userOneToken);

      expect(cancelAgainRes.status).toBe(400);
      expect(cancelAgainRes.body.error).toMatch(/already.*cancelled/i);

      const eventsRes = await request(ctx.app)
        .get('/api/events')
        .set('Authorization', `Bearer ${userOneToken}`);

      expect(eventsRes.body.events[0].seats_available).toBe(10);
    });

    it('forbids another user from cancelling someone else booking (403)', async () => {
      const event = await createEvent({ seats_available: 10 });
      const bookRes = await bookEvent(event.id, userOneToken, 2);

      const cancelRes = await cancelBooking(bookRes.body.booking.id, userTwoToken);

      expect(cancelRes.status).toBe(403);
    });

    it('rejects cancelling a booking after the event has already started', async () => {
      const event = await createEvent({ seats_available: 10, date_time: futureDate(5) });
      const bookRes = await bookEvent(event.id, userOneToken, 2);

      ctx.db
        .prepare('UPDATE events SET date_time = ? WHERE id = ?')
        .run(pastDate(1), event.id);

      const cancelRes = await cancelBooking(bookRes.body.booking.id, userOneToken);

      expect(cancelRes.status).toBe(400);
      expect(cancelRes.body.error).toMatch(/already started/i);
    });
  });
});