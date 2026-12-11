import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, seedUserAndToken, TestContext } from './helpers';

describe('Events API (/api/events)', () => {
  let ctx: TestContext;
  let adminToken: string;
  let userToken: string;

  const futureDate = (daysFromNow: number): string =>
    new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000).toISOString();

  const pastDate = (daysAgo: number): string =>
    new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString();

  const sampleEvent = (overrides: Record<string, unknown> = {}) => ({
    event_code: 'EVT-CONCERT-01',
    name: 'Midnight Synth Live',
    venue: 'NSCI Dome, Mumbai',
    category: 'concert',
    date_time: futureDate(10),
    ticket_price: 1500,
    seats_available: 120,
    ...overrides,
  });

  beforeEach(() => {
    ctx = createTestContext();
    adminToken = seedUserAndToken(ctx.db, {
      name: 'Admin User',
      email: 'admin@eventora.com',
      role: 'admin',
    }).token;
    userToken = seedUserAndToken(ctx.db, {
      name: 'Regular User',
      email: 'user@eventora.com',
      role: 'user',
    }).token;
  });

  afterEach(() => {
    ctx.cleanup();
  });

  describe('Authentication & Authorization', () => {
    it('rejects unauthenticated requests to GET /api/events with 401', async () => {
      const res = await request(ctx.app).get('/api/events');
      expect(res.status).toBe(401);
    });

    it('rejects non-admin users from creating, updating, or deleting events with 403', async () => {
      const createRes = await request(ctx.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${userToken}`)
        .send(sampleEvent());
      expect(createRes.status).toBe(403);

      const updateRes = await request(ctx.app)
        .put('/api/events/1')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ name: 'Hacked Name' });
      expect(updateRes.status).toBe(403);

      const deleteRes = await request(ctx.app)
        .delete('/api/events/1')
        .set('Authorization', `Bearer ${userToken}`);
      expect(deleteRes.status).toBe(403);
    });
  });

  describe('POST /api/events', () => {
    it('allows an admin to create a new event', async () => {
      const res = await request(ctx.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(sampleEvent());

      expect(res.status).toBe(201);
      expect(res.body.event).toMatchObject({
        event_code: 'EVT-CONCERT-01',
        name: 'Midnight Synth Live',
        venue: 'NSCI Dome, Mumbai',
        category: 'concert',
        ticket_price: 1500,
        seats_available: 120,
      });
      expect(res.body.event.id).toBeTypeOf('number');
    });

    it('rejects duplicate event_code with 409 (case-insensitive)', async () => {
      await request(ctx.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(sampleEvent({ event_code: 'EVT-UNIQUE-99' }));

      const dupRes = await request(ctx.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(sampleEvent({ event_code: 'evt-unique-99', name: 'Another Show' }));

      expect(dupRes.status).toBe(409);
      expect(dupRes.body.error).toMatch(/event code/i);
    });

    it('rejects negative price, negative seats, or non-integer seats with 400', async () => {
      const badPrice = await request(ctx.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(sampleEvent({ event_code: 'BAD-1', ticket_price: -50 }));
      expect(badPrice.status).toBe(400);

      const floatSeats = await request(ctx.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(sampleEvent({ event_code: 'BAD-2', seats_available: 12.5 }));
      expect(floatSeats.status).toBe(400);
    });
  });

  describe('GET /api/events', () => {
    it('returns only upcoming events sorted by date ascending', async () => {
      await request(ctx.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(sampleEvent({ event_code: 'PAST-01', name: 'Old Gala', date_time: pastDate(2) }));

      await request(ctx.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(sampleEvent({ event_code: 'UP-02', name: 'Later Event', date_time: futureDate(20) }));

      await request(ctx.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(sampleEvent({ event_code: 'UP-01', name: 'Sooner Event', date_time: futureDate(5) }));

      const res = await request(ctx.app)
        .get('/api/events')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(200);
      expect(res.body.events).toHaveLength(2);
      expect(res.body.events[0].event_code).toBe('UP-01');
      expect(res.body.events[1].event_code).toBe('UP-02');
    });
  });

  describe('GET /api/events/search', () => {
    beforeEach(async () => {
      const events = [
        sampleEvent({
          event_code: 'SRC-1',
          name: 'Indie Rock Night',
          venue: 'Phoenix Arena',
          category: 'concert',
          date_time: futureDate(5),
          ticket_price: 800,
        }),
        sampleEvent({
          event_code: 'SRC-2',
          name: 'AI Developers Summit',
          venue: 'Jio World Convention',
          category: 'conference',
          date_time: futureDate(15),
          ticket_price: 3500,
        }),
        sampleEvent({
          event_code: 'SRC-3',
          name: 'Premier Cricket Finals',
          venue: 'Wankhede Stadium',
          category: 'sports',
          date_time: futureDate(30),
          ticket_price: 2000,
        }),
      ];

      for (const ev of events) {
        await request(ctx.app)
          .post('/api/events')
          .set('Authorization', `Bearer ${adminToken}`)
          .send(ev);
      }
    });

    it('filters events by name, venue, and category', async () => {
      const byName = await request(ctx.app)
        .get('/api/events/search?name=rock')
        .set('Authorization', `Bearer ${userToken}`);
      expect(byName.status).toBe(200);
      expect(byName.body.events).toHaveLength(1);
      expect(byName.body.events[0].event_code).toBe('SRC-1');

      const byVenue = await request(ctx.app)
        .get('/api/events/search?venue=Wankhede')
        .set('Authorization', `Bearer ${userToken}`);
      expect(byVenue.body.events).toHaveLength(1);
      expect(byVenue.body.events[0].event_code).toBe('SRC-3');

      const byCategory = await request(ctx.app)
        .get('/api/events/search?category=conference')
        .set('Authorization', `Bearer ${userToken}`);
      expect(byCategory.body.events).toHaveLength(1);
      expect(byCategory.body.events[0].event_code).toBe('SRC-2');
    });

        it('treats special characters in search as literal text', async () => {
      const created = await request(ctx.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(sampleEvent({
          event_code: 'SRC-SPECIAL',
          name: '100% Live Music',
          venue: 'Hall_One',
        }));

      expect(created.status).toBe(201);

      const byName = await request(ctx.app)
        .get('/api/events/search')
        .query({ name: '%' })
        .set('Authorization', `Bearer ${userToken}`);

      expect(byName.status).toBe(200);
      expect(byName.body.events).toHaveLength(1);
      expect(byName.body.events[0].event_code).toBe('SRC-SPECIAL');

      const byVenue = await request(ctx.app)
        .get('/api/events/search')
        .query({ venue: '_' })
        .set('Authorization', `Bearer ${userToken}`);

      expect(byVenue.status).toBe(200);
      expect(byVenue.body.events).toHaveLength(1);
      expect(byVenue.body.events[0].event_code).toBe('SRC-SPECIAL');
    });

    it('filters events by price range and date range', async () => {
      const byPrice = await request(ctx.app)
        .get('/api/events/search?minPrice=1000&maxPrice=2500')
        .set('Authorization', `Bearer ${userToken}`);
      expect(byPrice.status).toBe(200);
      expect(byPrice.body.events).toHaveLength(1);
      expect(byPrice.body.events[0].event_code).toBe('SRC-3');

      const start = futureDate(10);
      const end = futureDate(20);
      const byDate = await request(ctx.app)
        .get(`/api/events/search?startDate=${encodeURIComponent(start)}&endDate=${encodeURIComponent(end)}`)
        .set('Authorization', `Bearer ${userToken}`);
      expect(byDate.status).toBe(200);
      expect(byDate.body.events).toHaveLength(1);
      expect(byDate.body.events[0].event_code).toBe('SRC-2');
    });
  });

  describe('PUT /api/events/:id & DELETE /api/events/:id', () => {
    it('updates event details and rejects conflicting event_code', async () => {
      const first = await request(ctx.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(sampleEvent({ event_code: 'CODE-A' }));

      const second = await request(ctx.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(sampleEvent({ event_code: 'CODE-B', name: 'Second Show' }));

      const updated = await request(ctx.app)
        .put(`/api/events/${first.body.event.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Updated Show Name', ticket_price: 1999, event_code: 'CODE-A' });

      expect(updated.status).toBe(200);
      expect(updated.body.event.name).toBe('Updated Show Name');
      expect(updated.body.event.ticket_price).toBe(1999);

      const conflict = await request(ctx.app)
        .put(`/api/events/${second.body.event.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ event_code: 'CODE-A' });

      expect(conflict.status).toBe(409);
      expect(conflict.body.error).toMatch(/event code/i);
    });

    it('deletes an event and returns 404 for unknown event IDs', async () => {
      const created = await request(ctx.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(sampleEvent({ event_code: 'DEL-01' }));

      const delRes = await request(ctx.app)
        .delete(`/api/events/${created.body.event.id}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(delRes.status).toBe(200);

      const delAgain = await request(ctx.app)
        .delete(`/api/events/${created.body.event.id}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(delAgain.status).toBe(404);
    });
  });
});