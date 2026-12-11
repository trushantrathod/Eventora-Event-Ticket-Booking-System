import Database from 'better-sqlite3';
import { AppError } from '../../middleware/error.middleware';
import { BookingRecord, EventRecord, SeatTicket } from '../../types';
import {
  issueSeatTickets,
  newBookingReference,
  readSeatTickets,
  readUserSeatTickets,
} from '../../db/ticket-store';

export interface BookingWithEvent extends BookingRecord {
  seat_tickets: SeatTicket[];
  event_code: string;
  event_name: string;
  venue: string;
  category: string;
  event_date_time: string;
}

const BOOKING_SELECT = `
  SELECT b.*,
         e.event_code,
         e.name AS event_name,
         e.venue,
         e.category,
         e.date_time AS event_date_time
  FROM bookings b
  INNER JOIN events e ON e.id = b.event_id
`;

type BookingRow = Omit<BookingWithEvent, 'seat_tickets'>;

export class BookingsService {
  constructor(private readonly db: Database.Database) {}

  public bookTickets(
    userId: number,
    eventId: number,
    tickets: unknown
  ): { booking: BookingWithEvent; seats_available: number } {
    if (
      typeof tickets !== 'number' ||
      !Number.isSafeInteger(tickets) ||
      tickets < 1 ||
      tickets > 1_000_000
    ) {
      throw new AppError(
        'tickets must be a whole number of at least 1',
        400
      );
    }

    const executeBooking = this.db.transaction(
      (uid: number, eid: number, count: number) => {
        const event = this.db
          .prepare(
            'SELECT * FROM events WHERE id = ? AND deleted_at IS NULL'
          )
          .get(eid) as EventRecord | undefined;

        if (!event) {
          throw new AppError('Event not found', 404);
        }

        if (this.hasEventStarted(event)) {
          throw new AppError(
            'Cannot book tickets for an event that has already started or passed',
            400
          );
        }

        if (count > event.seats_available) {
          throw new AppError(
            `Only ${event.seats_available} seat(s) available for this event`,
            400
          );
        }

        const remainingSeats = event.seats_available - count;

        const totalCents =
          Math.round(event.ticket_price * 100) * count;

        if (
          !Number.isSafeInteger(totalCents) ||
          totalCents < 0
        ) {
          throw new AppError(
            'Booking total exceeds the supported price range',
            400
          );
        }

        const totalPrice = totalCents / 100;
        const bookedAt = new Date().toISOString();

        this.db
          .prepare(`
            UPDATE events
            SET seats_available = ?,
                updated_at = datetime('now')
            WHERE id = ?
          `)
          .run(remainingSeats, eid);

        const insert = this.db
          .prepare(`
            INSERT INTO bookings (
              user_id,
              event_id,
              tickets,
              total_price,
              booked_at,
              status,
              booking_reference
            )
            VALUES (?, ?, ?, ?, ?, 'confirmed', ?)
          `)
          .run(
            uid,
            eid,
            count,
            totalPrice,
            bookedAt,
            newBookingReference()
          );

        const bookingId = Number(insert.lastInsertRowid);

        issueSeatTickets(this.db, bookingId, eid, count);

        const booking = this.readBooking(bookingId);

        return {
          booking,
          seats_available: remainingSeats,
        };
      }
    );

    return executeBooking.immediate(
      userId,
      eventId,
      tickets
    );
  }

  public addSeats(
    eventId: number,
    seats: unknown
  ): EventRecord {
    if (
      typeof seats !== 'number' ||
      !Number.isSafeInteger(seats) ||
      seats < 1 ||
      seats > 1_000_000
    ) {
      throw new AppError(
        'seats must be a whole number of at least 1',
        400
      );
    }

    const executeAddSeats = this.db.transaction(
      (eid: number, addedSeats: number) => {
        const event = this.db
          .prepare(
            'SELECT * FROM events WHERE id = ? AND deleted_at IS NULL'
          )
          .get(eid) as EventRecord | undefined;

        if (!event) {
          throw new AppError('Event not found', 404);
        }

        if (this.hasEventStarted(event)) {
          throw new AppError(
            'Cannot add seats to an event that has already started or passed',
            400
          );
        }

        const reservedRow = this.db
          .prepare(`
            SELECT COALESCE(SUM(tickets), 0) AS n
            FROM bookings
            WHERE event_id = ?
            AND status = 'confirmed'
          `)
          .get(eid) as { n: number };

        const totalCapacity =
          event.seats_available +
          addedSeats +
          reservedRow.n;

        if (totalCapacity > 1_000_000) {
          throw new AppError(
            'Available seats cannot exceed 1,000,000',
            400
          );
        }

        this.db
          .prepare(`
            UPDATE events
            SET seats_available = seats_available + ?,
                updated_at = datetime('now')
            WHERE id = ?
          `)
          .run(addedSeats, eid);

        return this.db
          .prepare(
            'SELECT * FROM events WHERE id = ? AND deleted_at IS NULL'
          )
          .get(eid) as EventRecord;
      }
    );

    return executeAddSeats.immediate(eventId, seats);
  }

  public getUserBookings(
    userId: number
  ): BookingWithEvent[] {
    // Read bookings and their tickets from the same database snapshot.
    return this.db.transaction(() => {
      const rows = this.db
        .prepare(`
          ${BOOKING_SELECT}
          WHERE b.user_id = ?
          ORDER BY b.booked_at DESC, b.id DESC
        `)
        .all(userId) as BookingRow[];

      const grouped = readUserSeatTickets(
        this.db,
        userId
      );

      return rows.map((row) => ({
        ...row,
        seat_tickets: grouped.get(row.id) ?? [],
      }));
    })();
  }

  public cancelBooking(
    userId: number,
    bookingId: number
  ): { booking: BookingWithEvent; seats_available: number } {
    const executeCancel = this.db.transaction(
      (uid: number, bid: number) => {
        const booking = this.db
          .prepare('SELECT * FROM bookings WHERE id = ?')
          .get(bid) as BookingRecord | undefined;

        if (!booking) {
          throw new AppError('Booking not found', 404);
        }

        if (booking.user_id !== uid) {
          throw new AppError(
            'Only the user who made this booking can cancel it',
            403
          );
        }

        if (booking.status === 'cancelled') {
          throw new AppError(
            'Booking has already been cancelled',
            400
          );
        }

        const event = this.db
          .prepare(
            'SELECT * FROM events WHERE id = ? AND deleted_at IS NULL'
          )
          .get(booking.event_id) as EventRecord | undefined;

        if (!event) {
          throw new AppError(
            'Associated event not found',
            404
          );
        }

        if (this.hasEventStarted(event)) {
          throw new AppError(
            'Cannot cancel a booking after the event has already started',
            400
          );
        }

        const updatedSeats =
          event.seats_available + booking.tickets;

        if (!Number.isSafeInteger(updatedSeats)) {
          throw new AppError(
            'Seat count exceeds the supported range',
            409
          );
        }

        this.db
          .prepare(`
            UPDATE bookings
            SET status = 'cancelled'
            WHERE id = ?
          `)
          .run(bid);

        // Release seats without deleting the original ticket records.
        this.db
          .prepare(`
            UPDATE booking_tickets
            SET released_at = ?
            WHERE booking_id = ?
            AND released_at IS NULL
          `)
          .run(new Date().toISOString(), bid);

        this.db
          .prepare(`
            UPDATE events
            SET seats_available = ?,
                updated_at = datetime('now')
            WHERE id = ?
          `)
          .run(updatedSeats, event.id);

        const updatedBooking = this.readBooking(bid);

        return {
          booking: updatedBooking,
          seats_available: updatedSeats,
        };
      }
    );

    return executeCancel.immediate(userId, bookingId);
  }

  private readBooking(
    bookingId: number
  ): BookingWithEvent {
    const row = this.db
      .prepare(`${BOOKING_SELECT} WHERE b.id = ?`)
      .get(bookingId) as BookingRow;

    return {
      ...row,
      seat_tickets: readSeatTickets(this.db, bookingId),
    };
  }

  private hasEventStarted(event: EventRecord): boolean {
    return new Date(event.date_time).getTime() <= Date.now();
  }
}