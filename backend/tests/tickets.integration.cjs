const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const Database = require('better-sqlite3');
const { createApp } = require('../dist/app');
const { createDatabase } = require('../dist/db/database');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-only-secret-not-for-deployment-123456789';
process.env.VITEST = 'true';
process.env.CORS_ORIGINS = 'http://localhost:5173';

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eventora-tickets-'));
  const filename = path.join(dir, 'eventora.db');
  const db = createDatabase(filename);
  const app = createApp(db);

  t.after(() => {
    if (db.open) {
      db.close();
    }
    fs.rmSync(dir, { recursive: true, force: true });
  });

  function user(name, role = 'user') {
    const email = `${name}@example.com`;
    const passwordHash = bcrypt.hashSync('Password123!', 4);
    const result = db
      .prepare('INSERT INTO users(name, email, password_hash, role) VALUES (?, ?, ?, ?)')
      .run(name, email, passwordHash, role);

    const id = Number(result.lastInsertRowid);
    const token = jwt.sign(
      { userId: id, email, role, tokenVersion: 0 },
      process.env.JWT_SECRET,
      { expiresIn: '1h', algorithm: 'HS256' }
    );

    return { id, token };
  }

  function event(code = 'EVT-1', seats = 5) {
    const tomorrow = new Date(Date.now() + 86400000).toISOString();
    const result = db
      .prepare(
        'INSERT INTO events(event_code, name, venue, category, date_time, ticket_price, seats_available) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(code, code, 'Mumbai', 'concert', tomorrow, 19.99, seats);

    return Number(result.lastInsertRowid);
  }

  const auth = (method, url, u) =>
    request(app)[method](url).set('Authorization', `Bearer ${u.token}`);

  const book = (u, id, tickets) => auth('post', `/api/events/${id}/book`, u).send({ tickets });
  const cancel = (u, id) => auth('post', `/api/bookings/${id}/cancel`, u);
  const list = (u) => auth('get', '/api/bookings/me', u);

  return { db, filename, user, event, book, cancel, list, auth };
}

test('booking issues a unique reference and one persistent ticket and seat per attendee', async (t) => {
  const f = fixture(t);
  const u = f.user('one');
  const eventId = f.event();

  const result = await f.book(u, eventId, 2);
  assert.equal(result.status, 201);

  const booking = result.body.booking;
  assert.match(booking.booking_reference, /^EV-[A-F0-9]{20}$/);
  assert.equal(booking.seat_tickets.length, 2);
  assert.deepEqual(
    booking.seat_tickets.map((seat) => seat.seat_number),
    ['S-0001', 'S-0002']
  );
  assert.equal(new Set(booking.seat_tickets.map((seat) => seat.ticket_id)).size, 2);
  assert.ok(
    booking.seat_tickets.every(
      (seat) => /^TKT-[A-F0-9]{32}$/.test(seat.ticket_id) && seat.status === 'confirmed'
    )
  );

  const listedBooking = (await f.list(u)).body.bookings[0];
  assert.deepEqual(listedBooking.seat_tickets, booking.seat_tickets);
  assert.equal(listedBooking.booking_reference, booking.booking_reference);

  f.db.close();
  const reopened = createDatabase(f.filename);

  try {
    const ticketCount = reopened.prepare('SELECT COUNT(*) AS n FROM booking_tickets').get().n;
    const savedRef = reopened
      .prepare('SELECT booking_reference FROM bookings WHERE id = ?')
      .get(booking.id).booking_reference;

    assert.equal(ticketCount, 2);
    assert.equal(savedRef, booking.booking_reference);
  } finally {
    reopened.close();
  }
});

test('parallel bookings never share active seats or ticket IDs; different events may reuse seat labels', async (t) => {
  const f = fixture(t);
  const userA = f.user('a');
  const userB = f.user('b');
  const eventId = f.event('EVT-1', 4);
  const otherEventId = f.event('EVT-2', 1);

  const results = await Promise.all([f.book(userA, eventId, 2), f.book(userB, eventId, 2)]);
  assert.ok(results.every((res) => res.status === 201));

  const bookings = results.map((res) => res.body.booking);
  const references = new Set(bookings.map((b) => b.booking_reference));
  const seatNumbers = new Set(
    bookings.flatMap((b) => b.seat_tickets.map((seat) => seat.seat_number))
  );
  const ticketIds = new Set(
    bookings.flatMap((b) => b.seat_tickets.map((seat) => seat.ticket_id))
  );

  assert.equal(references.size, 2);
  assert.equal(seatNumbers.size, 4);
  assert.equal(ticketIds.size, 4);

  const soldOutRes = await f.book(userA, eventId, 1);
  assert.equal(soldOutRes.status, 400);

  const otherEventRes = await f.book(userA, otherEventId, 1);
  assert.equal(otherEventRes.body.booking.seat_tickets[0].seat_number, 'S-0001');
});

test('cancel releases seat numbers but preserves cancelled ticket IDs; ownership is enforced', async (t) => {
  const f = fixture(t);
  const userA = f.user('a');
  const userB = f.user('b');
  const eventId = f.event('EVT-1', 1);

  const first = (await f.book(userA, eventId, 1)).body.booking;

  assert.equal((await f.cancel(userB, first.id)).status, 403);
  assert.equal((await f.list(userB)).body.bookings.length, 0);

  const cancelled = await f.cancel(userA, first.id);
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.booking.seat_tickets[0].status, 'cancelled');
  assert.equal((await f.cancel(userA, first.id)).status, 400);

  const next = (await f.book(userB, eventId, 1)).body.booking;
  assert.equal(next.seat_tickets[0].seat_number, first.seat_tickets[0].seat_number);
  assert.notEqual(next.seat_tickets[0].ticket_id, first.seat_tickets[0].ticket_id);

  const oldBooking = (await f.list(userA)).body.bookings[0];
  assert.equal(oldBooking.booking_reference, first.booking_reference);
  assert.equal(oldBooking.seat_tickets[0].ticket_id, first.seat_tickets[0].ticket_id);
  assert.equal(oldBooking.seat_tickets[0].status, 'cancelled');
});

test('failure inserting an individual ticket rolls back booking and seat count', async (t) => {
  const f = fixture(t);
  const u = f.user('a');
  const eventId = f.event();

  f.db.exec(
    "CREATE TRIGGER fail_ticket BEFORE INSERT ON booking_tickets BEGIN SELECT RAISE(ABORT, 'test-only failure'); END"
  );

  const res = await f.book(u, eventId, 2);
  assert.equal(res.status, 500);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM bookings').get().n, 0);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM booking_tickets').get().n, 0);
  assert.equal(
    f.db.prepare('SELECT seats_available FROM events WHERE id = ?').get(eventId).seats_available,
    5
  );
});

test('legacy confirmed and cancelled bookings are backfilled once without changing totals or availability', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eventora-legacy-tickets-'));
  const filename = path.join(dir, 'legacy.db');

  t.after(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const legacyDb = new Database(filename);
  legacyDb.exec(`
    CREATE TABLE users(
      id INTEGER PRIMARY KEY,
      name TEXT,
      email TEXT UNIQUE,
      password_hash TEXT,
      role TEXT,
      created_at TEXT
    );
    CREATE TABLE events(
      id INTEGER PRIMARY KEY,
      event_code TEXT UNIQUE,
      name TEXT,
      venue TEXT,
      category TEXT,
      date_time TEXT,
      ticket_price REAL,
      seats_available INTEGER,
      created_at TEXT,
      updated_at TEXT
    );
    CREATE TABLE bookings(
      id INTEGER PRIMARY KEY,
      user_id INTEGER,
      event_id INTEGER,
      tickets INTEGER,
      total_price REAL,
      booked_at TEXT,
      status TEXT
    );

    INSERT INTO users VALUES (1, 'Legacy', 'legacy@example.com', 'hash', 'user', '2026-01-01');
    INSERT INTO events VALUES (1, 'EVT-LEG', 'Legacy', 'Mumbai', 'concert', '2099-01-01', 20, 2, '2026-01-01', '2026-01-01');
    INSERT INTO bookings VALUES
      (1, 1, 1, 2, 39.98, '2026-01-01', 'confirmed'),
      (2, 1, 1, 1, 20, '2026-01-02', 'cancelled'),
      (3, 1, 1, 1, 20, '2026-01-03', 'confirmed');
  `);
  legacyDb.close();

  let db = createDatabase(filename);
  let firstRunTickets;

  try {
    firstRunTickets = db.prepare('SELECT * FROM booking_tickets ORDER BY id').all();
    const activeSeatNumbers = new Set(
      firstRunTickets.filter((row) => !row.released_at).map((row) => row.seat_number)
    );
    const seatsAvailable = db
      .prepare('SELECT seats_available FROM events WHERE id = 1')
      .get().seats_available;
    const totalPrice = db
      .prepare('SELECT total_price FROM bookings WHERE id = 1')
      .get().total_price;

    assert.equal(firstRunTickets.length, 4);
    assert.equal(activeSeatNumbers.size, 3);
    assert.equal(seatsAvailable, 2);
    assert.equal(totalPrice, 39.98);
  } finally {
    db.close();
  }

  db = createDatabase(filename);

  try {
    const secondRunTickets = db.prepare('SELECT * FROM booking_tickets ORDER BY id').all();
    const references = new Set(
      db
        .prepare('SELECT booking_reference FROM bookings')
        .all()
        .map((row) => row.booking_reference)
    );

    assert.deepEqual(secondRunTickets, firstRunTickets);
    assert.equal(references.size, 3);
  } finally {
    db.close();
  }
});

test('database rejects duplicate active seats and ticket IDs; added seats can be booked', async (t) => {
  const f = fixture(t);
  const userA = f.user('a');
  const admin = f.user('admin', 'admin');
  const eventId = f.event('EVT-1', 1);

  const first = (await f.book(userA, eventId, 1)).body.booking;

  const addSeatsRes = await f
    .auth('post', `/api/events/${eventId}/add-seats`, admin)
    .send({ seats: 2 });
  assert.equal(addSeatsRes.status, 200);

  const second = (await f.book(userA, eventId, 2)).body.booking;
  assert.deepEqual(
    second.seat_tickets.map((seat) => seat.seat_number),
    ['S-0002', 'S-0003']
  );

  const insertTicket = f.db.prepare(
    'INSERT INTO booking_tickets(booking_id, event_id, seat_number, ticket_id) VALUES (?, ?, ?, ?)'
  );

  assert.throws(
    () => insertTicket.run(second.id, eventId, 1, 'TKT-DUPLICATE-SEAT'),
    /UNIQUE constraint failed/
  );
  assert.throws(
    () => insertTicket.run(second.id, eventId, 99, first.seat_tickets[0].ticket_id),
    /UNIQUE constraint failed/
  );
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM booking_tickets').get().n, 3);
});

test('chatbot displays only the authenticated user admission numbers and reference', async (t) => {
  const f = fixture(t);
  const userA = f.user('a');
  const userB = f.user('b');
  const eventId = f.event();

  const first = (await f.book(userA, eventId, 1)).body.booking;
  const second = (await f.book(userB, eventId, 1)).body.booking;

  const ask = async (u) => {
    const res = await f
      .auth('post', '/api/chat', u)
      .send({ message: 'Show my seat numbers and booking reference' });
    return res.body;
  };

  const reply = await ask(userA);

  assert.equal(reply.source, 'local-assistant');
  assert.ok(reply.reply.includes(first.booking_reference));
  assert.ok(reply.reply.includes(first.seat_tickets[0].seat_number));
  assert.ok(!reply.reply.includes(second.booking_reference));
});