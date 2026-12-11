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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eventora-test-'));
  const filename = path.join(dir, 'events.db');
  const db = createDatabase(filename);
  const app = createApp(db);

  t.after(() => {
    if (db.open) {
      db.close();
    }
    fs.rmSync(dir, { recursive: true, force: true });
  });

  function user(role = 'user', name = 'member') {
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

    return { id, email, token };
  }

  function event(code = 'EVT-01', seats = 1) {
    const tomorrow = new Date(Date.now() + 86400000).toISOString();
    const result = db
      .prepare(
        'INSERT INTO events(event_code, name, venue, category, date_time, ticket_price, seats_available) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(code, code, 'Mumbai', 'concert', tomorrow, 19.99, seats);

    return Number(result.lastInsertRowid);
  }

  const auth = (verb, url, u) =>
    request(app)[verb](url).set('Authorization', `Bearer ${u.token}`);

  return { db, app, filename, user, event, auth };
}

test('malformed registration, event and search fields return 400, not 500', async (t) => {
  const f = fixture(t);
  const admin = f.user('admin');

  const registerRes = await request(f.app)
    .post('/api/auth/register')
    .send({ name: 42, email: 'new@example.com', password: 'Password123!' });
  assert.equal(registerRes.status, 400);

  const createRes = await f.auth('post', '/api/events', admin).send({ event_code: 42 });
  assert.equal(createRes.status, 400);

  const id = f.event();

  const updateRes = await f.auth('put', `/api/events/${id}`, admin).send({ name: null });
  assert.equal(updateRes.status, 400);

  assert.equal((await f.auth('get', '/api/events/search?name=a&name=b', admin)).status, 400);
  assert.equal((await f.auth('get', '/api/events/search?minPrice=10&maxPrice=2', admin)).status, 400);
  assert.equal((await f.auth('get', '/api/events/search?minPrice=Infinity', admin)).status, 400);
  assert.equal((await f.auth('get', '/api/events/search?startDate=2027-02-30', admin)).status, 400);
});

test('JWT identity is verified against database; expired, missing-user and forged-role tokens fail', async (t) => {
  const f = fixture(t);
  const u = f.user();

  const sign = (payload, expiresIn = '1h') =>
    jwt.sign(payload, process.env.JWT_SECRET, { expiresIn });

  const invalidTokens = [
    'garbage',
    sign({ userId: u.id, role: 'user', tokenVersion: 0 }, '-1s'),
    sign({ userId: 999, role: 'admin', tokenVersion: 0 }),
    sign({ userId: '1', role: 'admin', tokenVersion: 0 }),
  ];

  for (const token of invalidTokens) {
    const res = await f.auth('get', '/api/events', { token });
    assert.equal(res.status, 401);
  }

  const forgedAdminToken = sign({ userId: u.id, role: 'admin', tokenVersion: 0 });
  const forgedRes = await f.auth('post', '/api/events', { token: forgedAdminToken }).send({});
  assert.equal(forgedRes.status, 403);
});

test('password change revokes all previously issued tokens', async (t) => {
  const f = fixture(t);
  const u = f.user();

  const login = (password = 'Password123!') =>
    request(f.app).post('/api/auth/login').send({ email: u.email, password });

  const otherToken = (await login()).body.token;

  const changeRes = await f
    .auth('post', '/api/auth/change-password', u)
    .send({ currentPassword: 'Password123!', newPassword: 'Changed123!' });
  assert.equal(changeRes.status, 200);

  for (const token of [u.token, otherToken]) {
    const res = await f.auth('get', '/api/events', { token });
    assert.equal(res.status, 401);
  }

  const freshLogin = await login('Changed123!');
  assert.equal(freshLogin.status, 200);

  const eventsRes = await f.auth('get', '/api/events', { token: freshLogin.body.token });
  assert.equal(eventsRes.status, 200);
});

test('last-seat requests cannot oversell, and price remains a historical snapshot', async (t) => {
  const f = fixture(t);
  const userA = f.user('user', 'a');
  const userB = f.user('user', 'b');
  const admin = f.user('admin', 'admin');
  const id = f.event();

  const results = await Promise.all(
    [userA, userB].map((u) => f.auth('post', `/api/events/${id}/book`, u).send({ tickets: 1 }))
  );

  assert.deepEqual(
    results.map((r) => r.status).sort(),
    [201, 400]
  );
  assert.equal(
    f.db.prepare('SELECT seats_available FROM events WHERE id = ?').get(id).seats_available,
    0
  );

  const priceUpdateRes = await f
    .auth('put', `/api/events/${id}`, admin)
    .send({ ticket_price: 999 });
  assert.equal(priceUpdateRes.status, 200);

  const winner = results[0].status === 201 ? userA : userB;
  const bookingsRes = await f.auth('get', '/api/bookings/me', winner);
  assert.equal(bookingsRes.body.bookings[0].total_price, 19.99);
});

test('event deletion preserves booking history and rejects active upcoming reservations', async (t) => {
  const f = fixture(t);
  const u = f.user();
  const admin = f.user('admin', 'admin');
  const id = f.event();

  const booked = await f.auth('post', `/api/events/${id}/book`, u).send({ tickets: 1 });
  assert.equal(booked.status, 201);

  assert.equal((await f.auth('delete', `/api/events/${id}`, admin)).status, 409);

  const cancelRes = await f.auth('post', `/api/bookings/${booked.body.booking.id}/cancel`, u);
  assert.equal(cancelRes.status, 200);

  assert.equal((await f.auth('delete', `/api/events/${id}`, admin)).status, 200);
  assert.equal((await f.auth('get', '/api/events', u)).body.events.length, 0);
  assert.equal((await f.auth('get', '/api/bookings/me', u)).body.bookings.length, 1);
  assert.equal((await f.auth('post', `/api/events/${id}/book`, u).send({ tickets: 1 })).status, 404);
});

test('CORS, JSON size limit, and security headers are enforced', async (t) => {
  const f = fixture(t);

  const goodRes = await request(f.app)
    .get('/api/health')
    .set('Origin', 'http://localhost:5173');

  assert.equal(goodRes.headers['access-control-allow-origin'], 'http://localhost:5173');
  assert.equal(goodRes.headers['x-content-type-options'], 'nosniff');
  assert.equal(goodRes.headers['x-powered-by'], undefined);

  const badOriginRes = await request(f.app)
    .get('/api/health')
    .set('Origin', 'https://untrusted.example');
  assert.equal(badOriginRes.status, 403);

  const oversizedRes = await request(f.app)
    .post('/api/auth/login')
    .send({ email: 'x'.repeat(40000) });
  assert.equal(oversizedRes.status, 413);
});

test('login throttles repeated attempts with Retry-After', async (t) => {
  const f = fixture(t);
  let res;

  for (let i = 0; i < 11; i++) {
    res = await request(f.app)
      .post('/api/auth/login')
      .send({ email: 'unknown@example.com', password: 'bad-password' });
  }

  assert.equal(res.status, 429);
  assert.ok(Number(res.headers['retry-after']) > 0);
});

test('chat bounds messages and never loads another user booking', async (t) => {
  const f = fixture(t);
  const userA = f.user('user', 'a');
  const userB = f.user('user', 'b');
  const id = f.event('PRIVATE-BOOKING');

  const bookRes = await f.auth('post', `/api/events/${id}/book`, userA).send({ tickets: 1 });
  assert.equal(bookRes.status, 201);

  const otherChatRes = await f
    .auth('post', '/api/chat', userB)
    .send({ message: 'Show my bookings' });

  assert.equal(otherChatRes.status, 200);
  assert.match(otherChatRes.body.reply, /no bookings|do not have any bookings/i);
  assert.doesNotMatch(otherChatRes.body.reply, /PRIVATE-BOOKING/);

  const longMessageRes = await f
    .auth('post', '/api/chat', userB)
    .send({ message: 'x'.repeat(2001) });
  assert.equal(longMessageRes.status, 400);
});

test('booking records and seat counts survive database restart', async (t) => {
  const f = fixture(t);
  const u = f.user();
  const id = f.event('PERSIST', 2);

  const bookRes = await f.auth('post', `/api/events/${id}/book`, u).send({ tickets: 1 });
  assert.equal(bookRes.status, 201);

  f.db.close();
  const reopened = createDatabase(f.filename);

  try {
    const seatsLeft = reopened
      .prepare('SELECT seats_available FROM events WHERE id = ?')
      .get(id).seats_available;
    const bookingCount = reopened.prepare('SELECT COUNT(*) AS n FROM bookings').get().n;

    assert.equal(seatsLeft, 1);
    assert.equal(bookingCount, 1);
  } finally {
    reopened.close();
  }
});

test('migration upgrades an existing database without losing bookings', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eventora-legacy-'));
  const filename = path.join(dir, 'legacy.db');

  t.after(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const legacy = new Database(filename);
  legacy.exec(`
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
    INSERT INTO events VALUES (1, 'OLD', 'Old', 'Mumbai', 'concert', '2027-01-01T00:00:00.000Z', 19.99, 2, '2026-01-01', '2026-01-01');
    INSERT INTO bookings VALUES (1, 1, 1, 2, 39.98, '2026-01-01', 'confirmed');
  `);
  legacy.close();

  for (let i = 0; i < 2; i++) {
    const db = createDatabase(filename);

    try {
      const tokenVersion = db
        .prepare('SELECT token_version FROM users WHERE id = 1')
        .get().token_version;
      const deletedAt = db
        .prepare('SELECT deleted_at FROM events WHERE id = 1')
        .get().deleted_at;
      const totalPrice = db
        .prepare('SELECT total_price FROM bookings WHERE id = 1')
        .get().total_price;

      assert.equal(tokenVersion, 0);
      assert.equal(deletedAt, null);
      assert.equal(totalPrice, 39.98);
    } finally {
      db.close();
    }
  }
});

test('production configuration fails closed without Firebase and rejects local authentication', (t) => {
  const f = fixture(t);
  const priorEnv = { ...process.env };

  try {
    process.env.NODE_ENV = 'production';
    delete process.env.JWT_SECRET;
    assert.throws(() => createApp(f.db), /JWT_SECRET/);

    process.env.JWT_SECRET = 'a-production-example-for-tests-01234567890123456789';
    delete process.env.CORS_ORIGINS;
    assert.throws(() => createApp(f.db), /CORS_ORIGINS/);

    process.env.CORS_ORIGINS = 'https://events.example.com';
    process.env.AUTH_PROVIDER = 'local';
    assert.throws(() => createApp(f.db), /Production requires Firebase/);

    process.env.AUTH_PROVIDER = 'firebase';
    delete process.env.FIREBASE_API_KEY;
    assert.throws(() => createApp(f.db), /FIREBASE_API_KEY/);

    process.env.FIREBASE_API_KEY = 'mock-key';
    assert.doesNotThrow(() => createApp(f.db));
  } finally {
    for (const key of Object.keys(process.env)) {
      if (!(key in priorEnv)) {
        delete process.env[key];
      }
    }
    Object.assign(process.env, priorEnv);
  }
});

test('failed booking insert rolls back seat allocation', async (t) => {
  const f = fixture(t);
  const u = f.user();
  const id = f.event('ROLLBACK', 5);

  f.db.exec(
    "CREATE TRIGGER test_fail_insert BEFORE INSERT ON bookings BEGIN SELECT RAISE(ABORT, 'test-only failure'); END"
  );

  const res = await f.auth('post', `/api/events/${id}/book`, u).send({ tickets: 2 });
  assert.equal(res.status, 500);
  assert.equal(
    f.db.prepare('SELECT seats_available FROM events WHERE id = ?').get(id).seats_available,
    5
  );
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM bookings').get().n, 0);
});

test('concurrent cancellation returns seats exactly once', async (t) => {
  const f = fixture(t);
  const u = f.user();
  const id = f.event('CANCEL', 3);

  const booked = await f.auth('post', `/api/events/${id}/book`, u).send({ tickets: 2 });
  const cancelUrl = `/api/bookings/${booked.body.booking.id}/cancel`;

  const results = await Promise.all([f.auth('post', cancelUrl, u), f.auth('post', cancelUrl, u)]);

  assert.deepEqual(
    results.map((r) => r.status).sort(),
    [200, 400]
  );
  assert.equal(
    f.db.prepare('SELECT seats_available FROM events WHERE id = ?').get(id).seats_available,
    3
  );
});

test('concurrent duplicate registrations yield one account and a clear conflict', async (t) => {
  const f = fixture(t);
  const body = {
    name: 'New Member',
    email: 'new@example.com',
    password: 'Password123!',
  };

  const results = await Promise.all([
    request(f.app).post('/api/auth/register').send(body),
    request(f.app).post('/api/auth/register').send(body),
  ]);

  assert.deepEqual(
    results.map((r) => r.status).sort(),
    [201, 409]
  );
  assert.equal(
    f.db.prepare('SELECT COUNT(*) AS n FROM users WHERE email = ?').get(body.email).n,
    1
  );
});