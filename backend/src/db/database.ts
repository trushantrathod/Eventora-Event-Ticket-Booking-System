import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { migrateSeatTickets } from './ticket-store';

export function createDatabase(dbPath: string): Database.Database {
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');

  try {
    initializeSchema(db);
    migrateSchema(db);
  } catch (err) {
    db.close();
    throw err;
  }

  return db;
}

function initializeSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user', 'admin')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      venue TEXT NOT NULL,
      category TEXT NOT NULL,
      date_time TEXT NOT NULL,
      ticket_price REAL NOT NULL CHECK(ticket_price >= 0),
      seats_available INTEGER NOT NULL CHECK(seats_available >= 0),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      event_id INTEGER NOT NULL,
      tickets INTEGER NOT NULL CHECK(tickets >= 1),
      total_price REAL NOT NULL CHECK(total_price >= 0),
      booked_at TEXT NOT NULL DEFAULT (datetime('now')),
      status TEXT NOT NULL DEFAULT 'confirmed' CHECK(status IN ('confirmed', 'cancelled')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_events_date_time ON events(date_time);
    CREATE INDEX IF NOT EXISTS idx_events_category ON events(category);
    CREATE INDEX IF NOT EXISTS idx_bookings_user_id ON bookings(user_id);
  `);
}

function getColumnNames(db: Database.Database, table: 'users' | 'events'): string[] {
  const rows = db.pragma(`table_info(${table})`) as { name: string }[];
  return rows.map((col) => col.name);
}

function migrateSchema(db: Database.Database): void {
  db.transaction(() => {
    const userColumns = getColumnNames(db, 'users');
    const eventColumns = getColumnNames(db, 'events');

    if (!userColumns.includes('firebase_uid')) {
      db.exec('ALTER TABLE users ADD COLUMN firebase_uid TEXT');
    }

    db.exec(
      'CREATE UNIQUE INDEX IF NOT EXISTS idx_users_firebase_uid ON users(firebase_uid) WHERE firebase_uid IS NOT NULL'
    );

    if (!userColumns.includes('token_version')) {
      db.exec('ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0');
    }

    if (!eventColumns.includes('deleted_at')) {
      db.exec('ALTER TABLE events ADD COLUMN deleted_at TEXT');
    }

    db.exec('CREATE INDEX IF NOT EXISTS idx_bookings_event_status ON bookings(event_id, status)');

    migrateSeatTickets(db);
  }).immediate();
}