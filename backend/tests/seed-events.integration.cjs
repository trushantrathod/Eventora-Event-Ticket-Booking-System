const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createDatabase } = require('../dist/db/database');
const { EventsService } = require('../dist/modules/events/events.service');
const { BookingsService } = require('../dist/modules/bookings/bookings.service');
const { seedEvents } = require('../dist/db/seed-events');

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eventora-seed-'));
  const filename = path.join(dir, 'events.db');
  const db = createDatabase(filename);

  t.after(() => {
    if (db.open) {
      db.close();
    }
    fs.rmSync(dir, { recursive: true, force: true });
  });

  return { db, filename };
}

function countRows(db, table) {
  return db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
}

test('seeds 24 labeled future events, four per category, without creating any accounts or bookings', (t) => {
  const { db } = fixture(t);

  assert.deepEqual(seedEvents(db), { inserted: 24, skipped: 0 });

  const events = new EventsService(db).listUpcoming();
  assert.equal(events.length, 24);
  assert.equal(new Set(events.map((event) => event.event_code)).size, 24);

  const allValid = events.every(
    (event) =>
      event.name.startsWith('Sample: ') &&
      event.event_code.startsWith('SAMPLE-') &&
      Date.parse(event.date_time) > Date.now() &&
      event.ticket_price >= 0 &&
      Number.isInteger(event.seats_available) &&
      event.seats_available > 0
  );
  assert.ok(allValid);

  const categoryCounts = db
    .prepare('SELECT category, COUNT(*) AS n FROM events GROUP BY category ORDER BY category')
    .all();

  const expectedCategories = [
    'comedy',
    'concert',
    'conference',
    'sports',
    'theatre',
    'workshop',
  ].map((category) => ({ category, n: 4 }));

  assert.deepEqual(categoryCounts, expectedCategories);

  for (const table of ['users', 'bookings', 'booking_tickets']) {
    assert.equal(countRows(db, table), 0);
  }
});

test('rerun is idempotent and preserves admin edits, seats, booking references and ticket IDs after restart', (t) => {
  const { db, filename } = fixture(t);
  seedEvents(db);

  const service = new EventsService(db);
  const event = service.listUpcoming()[0];

  const userInsert = db
    .prepare(
      "INSERT INTO users (name, email, password_hash, role) VALUES ('Test', 'test@example.com', 'test-only', 'user')"
    )
    .run();
  const userId = Number(userInsert.lastInsertRowid);

  new BookingsService(db).bookTickets(userId, event.id, 2);
  service.updateEvent(event.id, { ticket_price: 321, name: 'Admin-edited sample' });

  const tables = ['events', 'users', 'bookings', 'booking_tickets'];
  const snapshots = Object.fromEntries(
    tables.map((table) => [table, db.prepare(`SELECT * FROM ${table} ORDER BY id`).all()])
  );

  db.close();
  const reopened = createDatabase(filename);

  try {
    assert.deepEqual(seedEvents(reopened), { inserted: 0, skipped: 24 });

    for (const [table, rows] of Object.entries(snapshots)) {
      const currentRows = reopened.prepare(`SELECT * FROM ${table} ORDER BY id`).all();
      assert.deepEqual(currentRows, rows);
    }
  } finally {
    reopened.close();
  }
});

test('existing custom events and soft-deleted samples remain untouched', (t) => {
  const { db } = fixture(t);
  const service = new EventsService(db);

  const custom = service.createEvent({
    event_code: 'CUSTOM-1',
    name: 'Custom',
    venue: 'Mumbai',
    category: 'concert',
    date_time: new Date(Date.now() + 86400000).toISOString(),
    ticket_price: 123,
    seats_available: 7,
  });

  seedEvents(db);

  const sample = service.listUpcoming().find((event) => event.event_code.startsWith('SAMPLE-'));
  service.deleteEvent(sample.id);

  const before = db.prepare('SELECT * FROM events ORDER BY id').all();

  assert.deepEqual(seedEvents(db), { inserted: 0, skipped: 24 });
  assert.deepEqual(db.prepare('SELECT * FROM events ORDER BY id').all(), before);
  assert.deepEqual(service.getById(custom.id), custom);
  assert.equal(service.listUpcoming().length, 24);
});

test('catalog insertion is atomic when an event insert fails', (t) => {
  const { db } = fixture(t);

  db.exec(`
    CREATE TRIGGER fail_seed
    BEFORE INSERT ON events
    WHEN (SELECT COUNT(*) FROM events) >= 3
    BEGIN
      SELECT RAISE(ABORT, 'test failure');
    END;
  `);

  assert.throws(() => seedEvents(db), /test failure/);
  assert.equal(countRows(db, 'events'), 0);
});

test('sample events are discoverable through real service filters', (t) => {
  const { db } = fixture(t);
  seedEvents(db);

  const service = new EventsService(db);

  assert.equal(service.searchEvents({ category: 'concert' }).length, 4);

  const affordable = service.searchEvents({ maxPrice: '500' });
  assert.ok(affordable.length > 0 && affordable.every((event) => event.ticket_price <= 500));

  assert.equal(service.searchEvents({ name: 'Sample:' }).length, 24);
  assert.equal(service.searchEvents({ venue: 'Mumbai' }).length, 24);
});