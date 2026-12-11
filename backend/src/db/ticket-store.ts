import { randomBytes } from 'node:crypto';
import Database from 'better-sqlite3';
import { SeatTicket } from '../types';

interface SeatRow {
  booking_id: number;
  seat_number: number;
  ticket_id: string;
  released_at: string | null;
}

interface LegacyBookingRow {
  id: number;
  event_id: number;
  tickets: number;
  status: string;
}

export function newBookingReference(): string {
  return `EV-${randomBytes(10).toString('hex').toUpperCase()}`;
}

export function issueSeatTickets(
  db: Database.Database,
  bookingId: number,
  eventId: number,
  count: number,
  releasedAt: string | null = null
): void {
  let occupied: { seat_number: number }[] = [];

  if (!releasedAt) {
    occupied = db
      .prepare(
        'SELECT seat_number FROM booking_tickets WHERE event_id = ? AND released_at IS NULL ORDER BY seat_number'
      )
      .all(eventId) as { seat_number: number }[];
  }

  const insertTicket = db.prepare(
    'INSERT INTO booking_tickets (booking_id, event_id, seat_number, ticket_id, released_at) VALUES (?, ?, ?, ?, ?)'
  );

  let candidate = 1;
  let occupiedIndex = 0;

  for (let i = 0; i < count; i++) {
    while (
      occupiedIndex < occupied.length &&
      occupied[occupiedIndex].seat_number === candidate
    ) {
      candidate++;
      occupiedIndex++;
    }

    const ticketId = `TKT-${randomBytes(16).toString('hex').toUpperCase()}`;
    insertTicket.run(bookingId, eventId, candidate, ticketId, releasedAt);
    candidate++;
  }
}

export function toSeatTicket(row: SeatRow): SeatTicket {
  return {
    seat_number: `S-${String(row.seat_number).padStart(4, '0')}`,
    ticket_id: row.ticket_id,
    status: row.released_at === null ? 'confirmed' : 'cancelled',
  };
}

export function readSeatTickets(db: Database.Database, bookingId: number): SeatTicket[] {
  const rows = db
    .prepare(
      'SELECT booking_id, seat_number, ticket_id, released_at FROM booking_tickets WHERE booking_id = ? ORDER BY seat_number'
    )
    .all(bookingId) as SeatRow[];

  return rows.map(toSeatTicket);
}

export function readUserSeatTickets(
  db: Database.Database,
  userId: number
): Map<number, SeatTicket[]> {
  const rows = db
    .prepare(
      `
      SELECT t.booking_id, t.seat_number, t.ticket_id, t.released_at
      FROM booking_tickets t
      JOIN bookings b ON b.id = t.booking_id
      WHERE b.user_id = ?
      ORDER BY t.booking_id, t.seat_number
      `
    )
    .all(userId) as SeatRow[];

  const grouped = new Map<number, SeatTicket[]>();

  for (const row of rows) {
    let tickets = grouped.get(row.booking_id);
    if (!tickets) {
      tickets = [];
      grouped.set(row.booking_id, tickets);
    }
    tickets.push(toSeatTicket(row));
  }

  return grouped;
}

export function migrateSeatTickets(db: Database.Database): void {
  const columns = db.pragma('table_info(bookings)') as { name: string }[];
  const hasBookingReference = columns.some((col) => col.name === 'booking_reference');

  if (!hasBookingReference) {
    db.exec('ALTER TABLE bookings ADD COLUMN booking_reference TEXT');
  }

  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_booking_reference
      ON bookings(booking_reference);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_booking_event_pair
      ON bookings(id, event_id);

    CREATE TABLE IF NOT EXISTS booking_tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_id INTEGER NOT NULL,
      event_id INTEGER NOT NULL,
      seat_number INTEGER NOT NULL CHECK(seat_number >= 1),
      ticket_id TEXT NOT NULL UNIQUE,
      released_at TEXT,
      FOREIGN KEY (booking_id, event_id) REFERENCES bookings(id, event_id) ON DELETE CASCADE,
      UNIQUE(booking_id, seat_number)
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_active_event_seat
      ON booking_tickets(event_id, seat_number)
      WHERE released_at IS NULL;

    CREATE INDEX IF NOT EXISTS idx_tickets_booking
      ON booking_tickets(booking_id);
  `);

  const legacyBookings = db
    .prepare(
      'SELECT id, event_id, tickets, status FROM bookings WHERE booking_reference IS NULL ORDER BY id'
    )
    .all() as LegacyBookingRow[];

  const updateReference = db.prepare('UPDATE bookings SET booking_reference = ? WHERE id = ?');
  const migratedAt = new Date().toISOString();

  for (const booking of legacyBookings) {
    updateReference.run(newBookingReference(), booking.id);
    const releasedAt = booking.status === 'cancelled' ? migratedAt : null;
    issueSeatTickets(db, booking.id, booking.event_id, booking.tickets, releasedAt);
  }

  db.exec(`
    CREATE TRIGGER IF NOT EXISTS require_booking_reference
    BEFORE INSERT ON bookings
    WHEN NEW.booking_reference IS NULL OR length(NEW.booking_reference) = 0
    BEGIN
      SELECT RAISE(ABORT, 'Booking reference required');
    END;
  `);
}