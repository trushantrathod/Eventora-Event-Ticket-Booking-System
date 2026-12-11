import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, seedUserAndToken, TestContext } from './helpers';

describe('AI Chatbot API (/api/chat)', () => {
  let ctx: TestContext;
  let adminToken: string;
  let userToken: string;

  const futureDate = (daysFromNow: number): string =>
    new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000).toISOString();

  beforeEach(async () => {
    ctx = createTestContext();
    adminToken = seedUserAndToken(ctx.db, {
      name: 'Admin',
      email: 'admin@eventora.com',
      role: 'admin',
    }).token;
    userToken = seedUserAndToken(ctx.db, {
      name: 'Ananya',
      email: 'ananya@eventora.com',
      role: 'user',
    }).token;

    await request(ctx.app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        event_code: 'CHAT-CON-01',
        name: 'Neon Pulse Concert',
        venue: 'Jio World Garden, Mumbai',
        category: 'concert',
        date_time: futureDate(6),
        ticket_price: 900,
        seats_available: 40,
      });

    await request(ctx.app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        event_code: 'CHAT-CONF-02',
        name: 'Cloud Native Conf',
        venue: 'BKC Convention Center',
        category: 'conference',
        date_time: futureDate(14),
        ticket_price: 3500,
        seats_available: 100,
      });
  });

  afterEach(() => {
    ctx.cleanup();
  });

  it('rejects unauthenticated chat requests with 401', async () => {
    const res = await request(ctx.app)
      .post('/api/chat')
      .send({ message: 'Show upcoming events' });

    expect(res.status).toBe(401);
  });

  it('rejects empty or missing message with 400', async () => {
    const empty = await request(ctx.app)
      .post('/api/chat')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ message: '   ' });
    expect(empty.status).toBe(400);

    const missing = await request(ctx.app)
      .post('/api/chat')
      .set('Authorization', `Bearer ${userToken}`)
      .send({});
    expect(missing.status).toBe(400);
  });

  it('recommends matching events by category and returns suggestedEvents', async () => {
    const res = await request(ctx.app)
      .post('/api/chat')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ message: 'Any upcoming concert events?' });

    expect(res.status).toBe(200);
    expect(res.body.reply).toMatch(/Neon Pulse Concert/i);
    expect(res.body.suggestedEvents).toHaveLength(1);
    expect(res.body.suggestedEvents[0].event_code).toBe('CHAT-CON-01');
  });

  it('filters recommendations by budget when the user mentions a price', async () => {
    const res = await request(ctx.app)
      .post('/api/chat')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ message: 'Find events under 1500' });

    expect(res.status).toBe(200);
    expect(res.body.reply).toMatch(/Neon Pulse Concert/i);
    expect(res.body.reply).not.toMatch(/Cloud Native Conf/i);
    expect(res.body.suggestedEvents).toHaveLength(1);
  });

  it('answers questions about the logged-in user bookings', async () => {
    const eventsRes = await request(ctx.app)
      .get('/api/events')
      .set('Authorization', `Bearer ${userToken}`);
    const concertId = eventsRes.body.events[0].id;

    await request(ctx.app)
      .post(`/api/events/${concertId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 2 });

    const res = await request(ctx.app)
      .post('/api/chat')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ message: 'Show my bookings' });

    expect(res.status).toBe(200);
    expect(res.body.reply).toMatch(/Neon Pulse Concert/i);
    expect(res.body.reply).toMatch(/2 ticket/i);
  });
});