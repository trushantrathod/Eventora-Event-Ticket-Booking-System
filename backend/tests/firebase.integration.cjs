const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const request = require('supertest');
const { createApp } = require('../dist/app');
const { createDatabase } = require('../dist/db/database');

process.env.NODE_ENV = 'test';
process.env.AUTH_PROVIDER = 'firebase';
process.env.FIREBASE_API_KEY = 'mock-firebase-key';
process.env.FIREBASE_ADMIN_UID = 'uid-admin';
process.env.JWT_SECRET = 'test-only-secret-not-for-deployment-123456789';
process.env.CORS_ORIGINS = 'http://localhost:5173';

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eventora-firebase-'));
  const db = createDatabase(path.join(dir, 'test.db'));
  const originalFetch = global.fetch;
  const accounts = new Map();
  const calls = [];

  const ok = (account) =>
    new Response(
      JSON.stringify({
        localId: account.uid,
        email: account.email,
        idToken: `id-${account.uid}`,
      }),
      { status: 200 }
    );

  const fail = (message, status = 400) =>
    new Response(JSON.stringify({ error: { message } }), { status });

  global.fetch = async (url, options) => {
    assert.match(
      String(url),
      /^https:\/\/identitytoolkit\.googleapis\.com\/v1\/accounts:/
    );

    const action = new URL(url).pathname.split(':')[1];
    const body = JSON.parse(options.body);
    calls.push(action);

    if (action === 'signUp') {
      if (accounts.has(body.email)) {
        return fail('EMAIL_EXISTS');
      }

      const account = {
        uid: `uid-${body.email.split('@')[0]}`,
        email: body.email,
        password: body.password,
      };
      accounts.set(account.email, account);
      return ok(account);
    }

    if (action === 'signInWithPassword') {
      const account = accounts.get(body.email);
      if (account && account.password === body.password) {
        return ok(account);
      }
      return fail('INVALID_LOGIN_CREDENTIALS');
    }

    if (action === 'update') {
      const account = [...accounts.values()].find(
        (item) => `id-${item.uid}` === body.idToken
      );

      if (!account) {
        return fail('INVALID_ID_TOKEN');
      }

      account.password = body.password;
      return ok(account);
    }

    throw new Error('Unexpected Firebase request');
  };

  const app = createApp(db);

  t.after(() => {
    global.fetch = originalFetch;
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const register = (email = 'member@example.com') =>
    request(app).post('/api/auth/register').send({
      name: 'Member',
      email,
      password: 'Password123!',
      role: 'admin',
    });

  const login = (email = 'member@example.com', password = 'Password123!') =>
    request(app).post('/api/auth/login').send({ email, password });

  const auth = (method, url, token) =>
    request(app)[method](url).set('Authorization', `Bearer ${token}`);

  return { app, db, accounts, calls, register, login, auth };
}

test('Firebase registration persists UID without a local password and authenticates protected routes', async (t) => {
  const f = fixture(t);

  const registerRes = await f.register();
  assert.equal(registerRes.status, 201);
  assert.equal(registerRes.body.user.role, 'user');

  const user = f.db.prepare('SELECT * FROM users').get();
  assert.equal(user.firebase_uid, 'uid-member');
  assert.equal(user.password_hash, 'FIREBASE_MANAGED');

  const eventsRes = await f.auth('get', '/api/events', registerRes.body.token);
  assert.equal(eventsRes.status, 200);

  const loginRes = await f.login();
  assert.equal(loginRes.status, 200);
  assert.equal(loginRes.body.user.id, registerRes.body.user.id);

  const userCount = f.db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  assert.equal(userCount, 1);

  const badLoginRes = await f.login('member@example.com', 'wrong-password');
  assert.equal(badLoginRes.status, 401);

  const duplicateRes = await f.register();
  assert.equal(duplicateRes.status, 409);
});

test('administrator access is granted by configured Firebase UID, not email or submitted role', async (t) => {
  const f = fixture(t);

  const member = await f.register();
  const admin = await f.register('admin@example.com');
  assert.equal(admin.body.user.role, 'admin');

  const event = {
    event_code: 'SEC-001',
    name: 'Test event',
    venue: 'Mumbai',
    category: 'concert',
    date_time: new Date(Date.now() + 86400000).toISOString(),
    ticket_price: 100,
    seats_available: 2,
  };

  const memberCreateRes = await f.auth('post', '/api/events', member.body.token).send(event);
  assert.equal(memberCreateRes.status, 403);

  const adminCreateRes = await f.auth('post', '/api/events', admin.body.token).send(event);
  assert.equal(adminCreateRes.status, 201);

  process.env.FIREBASE_ADMIN_UID = 'different-uid';
  try {
    const revokedAdminRes = await f
      .auth('post', '/api/events', admin.body.token)
      .send({ ...event, event_code: 'SEC-002' });
    assert.equal(revokedAdminRes.status, 403);
  } finally {
    process.env.FIREBASE_ADMIN_UID = 'uid-admin';
  }
});

test('Firebase password change reauthenticates, revokes Eventora sessions and accepts only the new password', async (t) => {
  const f = fixture(t);

  const registered = await f.register();
  const anotherSession = await f.login();

  const failedChangeRes = await f
    .auth('post', '/api/auth/change-password', registered.body.token)
    .send({
      currentPassword: 'incorrect!',
      newPassword: 'NewPassword123!',
    });
  assert.equal(failedChangeRes.status, 400);

  const stillActiveRes = await f.auth('get', '/api/events', registered.body.token);
  assert.equal(stillActiveRes.status, 200);

  const changeRes = await f
    .auth('post', '/api/auth/change-password', registered.body.token)
    .send({
      currentPassword: 'Password123!',
      newPassword: 'NewPassword123!',
    });
  assert.equal(changeRes.status, 200);

  for (const token of [registered.body.token, anotherSession.body.token]) {
    const res = await f.auth('get', '/api/events', token);
    assert.equal(res.status, 401);
  }

  const oldPasswordLogin = await f.login();
  assert.equal(oldPasswordLogin.status, 401);

  const newPasswordLogin = await f.login('member@example.com', 'NewPassword123!');
  assert.equal(newPasswordLogin.status, 200);
});

test('legacy account email is never automatically linked or promoted', async (t) => {
  const f = fixture(t);

  f.db
    .prepare(
      "INSERT INTO users(name,email,password_hash,role) VALUES('Old','member@example.com','legacy','admin')"
    )
    .run();

  f.accounts.set('member@example.com', {
    uid: 'uid-member',
    email: 'member@example.com',
    password: 'Password123!',
  });

  const loginRes = await f.login();
  assert.equal(loginRes.status, 409);

  const row = f.db.prepare('SELECT firebase_uid FROM users').get();
  assert.equal(row.firebase_uid, null);
});

test('network failures return a safe 503 and local assistant makes no external calls', async (t) => {
  const f = fixture(t);

  const registered = await f.register();
  const callsBeforeChat = f.calls.length;

  const reply = await f
    .auth('post', '/api/chat', registered.body.token)
    .send({ message: 'Show my bookings' });

  assert.equal(reply.status, 200);
  assert.equal(reply.body.source, 'local-assistant');
  assert.equal(f.calls.length, callsBeforeChat);

  global.fetch = async () => {
    throw new Error('network failure');
  };

  const failedLogin = await f.login();
  assert.equal(failedLogin.status, 503);
});