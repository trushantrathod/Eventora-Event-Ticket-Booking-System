import Database from 'better-sqlite3';
import { AppError } from '../../middleware/error.middleware';
import { EventRecord } from '../../types';

export interface CreateEventInput {
  event_code?: string;
  name?: string;
  venue?: string;
  category?: string;
  date_time?: string;
  ticket_price?: number;
  seats_available?: number;
}

export interface UpdateEventInput {
  event_code?: string;
  name?: string;
  venue?: string;
  category?: string;
  date_time?: string;
  ticket_price?: number;
  seats_available?: number;
}

export interface SearchEventsQuery {
  name?: string;
  venue?: string;
  category?: string;
  startDate?: string;
  endDate?: string;
  minPrice?: string;
  maxPrice?: string;
}

const EVENT_FIELD_MAX_LENGTHS = {
  event_code: 64,
  name: 200,
  venue: 250,
  category: 80,
  date_time: 64,
} as const;

const ISO_DATE_PREFIX_REGEX = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/;
const ISO_DATE_FULL_REGEX =
  /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;

export class EventsService {
  constructor(private readonly db: Database.Database) {}

  public createEvent(input: CreateEventInput): EventRecord {
    validateEventFields(input);
    return this.db.transaction(() => this.createValidatedEvent(input)).immediate();
  }

  private createValidatedEvent(input: CreateEventInput): EventRecord {
    const eventCode = input.event_code?.trim().toUpperCase();
    const name = input.name?.trim();
    const venue = input.venue?.trim();
    const category = input.category?.trim().toLowerCase();
    const parsedDate = this.parseIsoDate(input.date_time, 'date_time');

    if (!eventCode || !name || !venue || !category) {
      throw new AppError(
        'event_code, name, venue, category, date_time, ticket_price, and seats_available are required',
        400
      );
    }

    const ticketPrice = this.validatePrice(input.ticket_price);
    const seatsAvailable = this.validateSeats(input.seats_available);

    this.ensureUniqueEventCode(eventCode);

    const result = this.db
      .prepare(
        `INSERT INTO events (event_code, name, venue, category, date_time, ticket_price, seats_available)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(eventCode, name, venue, category, parsedDate, ticketPrice, seatsAvailable);

    return this.getById(Number(result.lastInsertRowid));
  }

  public listUpcoming(includePast = false): EventRecord[] {
    if (includePast) {
      return this.db
        .prepare('SELECT * FROM events WHERE deleted_at IS NULL ORDER BY date_time ASC')
        .all() as EventRecord[];
    }

    const nowIso = new Date().toISOString();
    return this.db
      .prepare(
        'SELECT * FROM events WHERE deleted_at IS NULL AND date_time > ? ORDER BY date_time ASC'
      )
      .all(nowIso) as EventRecord[];
  }

  public searchEvents(query: SearchEventsQuery): EventRecord[] {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && (typeof value !== 'string' || value.length > 250)) {
        throw new AppError(`${key} must be a single string`, 400);
      }
    }

    if (query.startDate?.trim() && query.endDate?.trim()) {
      const start = this.parseIsoDate(query.startDate, 'startDate');
      const endInput =
        query.endDate.length === 10 ? `${query.endDate}T23:59:59.999Z` : query.endDate;
      const end = this.parseIsoDate(endInput, 'endDate');

      if (start > end) {
        throw new AppError('startDate must not exceed endDate', 400);
      }
    }

    if (
      query.minPrice?.trim() &&
      query.maxPrice?.trim() &&
      Number(query.minPrice) > Number(query.maxPrice)
    ) {
      throw new AppError('minPrice must not exceed maxPrice', 400);
    }

    const conditions: string[] = ['deleted_at IS NULL', 'date_time > ?'];
    const params: (string | number)[] = [new Date().toISOString()];

    if (query.name?.trim()) {
      const name = query.name.trim().toLowerCase();
      conditions.push('INSTR(LOWER(name), ?) > 0');
      params.push(name);
    }

    if (query.venue?.trim()) {
      const venue = query.venue.trim().toLowerCase();
      conditions.push('INSTR(LOWER(venue), ?) > 0');
      params.push(venue);
    }

    if (query.category?.trim()) {
      conditions.push('LOWER(category) = ?');
      params.push(query.category.trim().toLowerCase());
    }

    if (query.startDate?.trim()) {
      const startIso = this.parseIsoDate(query.startDate, 'startDate');
      conditions.push('date_time >= ?');
      params.push(startIso);
    }

    if (query.endDate?.trim()) {
      const rawEnd = query.endDate.trim();
      const endIso =
        rawEnd.length === 10
          ? this.parseIsoDate(`${rawEnd}T23:59:59.999Z`, 'endDate')
          : this.parseIsoDate(rawEnd, 'endDate');
      conditions.push('date_time <= ?');
      params.push(endIso);
    }

    if (query.minPrice !== undefined && query.minPrice !== '') {
      const minPrice = Number(query.minPrice);
      if (!Number.isFinite(minPrice) || minPrice < 0) {
        throw new AppError('minPrice must be a valid non-negative number', 400);
      }
      conditions.push('ticket_price >= ?');
      params.push(minPrice);
    }

    if (query.maxPrice !== undefined && query.maxPrice !== '') {
      const maxPrice = Number(query.maxPrice);
      if (!Number.isFinite(maxPrice) || maxPrice < 0) {
        throw new AppError('maxPrice must be a valid non-negative number', 400);
      }
      conditions.push('ticket_price <= ?');
      params.push(maxPrice);
    }

    const sql = `SELECT * FROM events WHERE ${conditions.join(' AND ')} ORDER BY date_time ASC`;
    return this.db.prepare(sql).all(...params) as EventRecord[];
  }

  public getById(id: number): EventRecord {
    const event = this.db
      .prepare('SELECT * FROM events WHERE id = ? AND deleted_at IS NULL')
      .get(id) as EventRecord | undefined;

    if (!event) {
      throw new AppError('Event not found', 404);
    }

    return event;
  }

  public updateEvent(id: number, input: UpdateEventInput): EventRecord {
    validateEventFields(input);
    return this.db.transaction(() => this.updateValidatedEvent(id, input)).immediate();
  }

  private updateValidatedEvent(id: number, input: UpdateEventInput): EventRecord {
    const existing = this.getById(id);

    const eventCode =
      input.event_code !== undefined
        ? input.event_code.trim().toUpperCase()
        : existing.event_code;
    const name = input.name !== undefined ? input.name.trim() : existing.name;
    const venue = input.venue !== undefined ? input.venue.trim() : existing.venue;
    const category =
      input.category !== undefined ? input.category.trim().toLowerCase() : existing.category;
    const dateTime =
      input.date_time !== undefined
        ? this.parseIsoDate(input.date_time, 'date_time')
        : existing.date_time;
    const ticketPrice =
      input.ticket_price !== undefined
        ? this.validatePrice(input.ticket_price)
        : existing.ticket_price;
    const seatsAvailable =
      input.seats_available !== undefined
        ? this.validateSeats(input.seats_available)
        : existing.seats_available;

    if (!eventCode || !name || !venue || !category) {
      throw new AppError('Event fields cannot be empty', 400);
    }

    const reservedRow = this.db
      .prepare(
        "SELECT COALESCE(SUM(tickets), 0) AS n FROM bookings WHERE event_id = ? AND status = 'confirmed'"
      )
      .get(id) as { n: number };

    if (seatsAvailable + reservedRow.n > 1_000_000) {
      throw new AppError('Total event capacity cannot exceed 1,000,000', 400);
    }

    this.ensureUniqueEventCode(eventCode, id);

    this.db
      .prepare(
        `UPDATE events
         SET event_code = ?, name = ?, venue = ?, category = ?, date_time = ?,
             ticket_price = ?, seats_available = ?, updated_at = datetime('now')
         WHERE id = ?`
      )
      .run(eventCode, name, venue, category, dateTime, ticketPrice, seatsAvailable, id);

    return this.getById(id);
  }

  public deleteEvent(id: number): void {
    this.db
      .transaction(() => {
        const existing = this.getById(id);
        const hasActiveBooking = this.db
          .prepare("SELECT 1 FROM bookings WHERE event_id = ? AND status = 'confirmed' LIMIT 1")
          .get(id);

        if (hasActiveBooking && new Date(existing.date_time).getTime() > Date.now()) {
          throw new AppError('Cannot delete an upcoming event with confirmed bookings', 409);
        }

        this.db
          .prepare("UPDATE events SET deleted_at = ?, updated_at = datetime('now') WHERE id = ?")
          .run(new Date().toISOString(), id);
      })
      .immediate();
  }

  private ensureUniqueEventCode(eventCode: string, excludeId?: number): void {
    const conflict = excludeId
      ? (this.db
          .prepare('SELECT id FROM events WHERE UPPER(event_code) = ? AND id != ?')
          .get(eventCode, excludeId) as { id: number } | undefined)
      : (this.db
          .prepare('SELECT id FROM events WHERE UPPER(event_code) = ?')
          .get(eventCode) as { id: number } | undefined);

    if (conflict) {
      throw new AppError(`Event code "${eventCode}" already exists`, 409);
    }
  }

  private parseIsoDate(value: string | undefined, fieldName: string): string {
    if (typeof value !== 'string' || !value.trim()) {
      throw new AppError(`${fieldName} is required`, 400);
    }

    const datePart = ISO_DATE_PREFIX_REGEX.exec(value);
    if (!datePart || !ISO_DATE_FULL_REGEX.test(value)) {
      throw new AppError(`${fieldName} must be a valid ISO date`, 400);
    }

    const calendarDate = new Date(`${datePart[1]}-${datePart[2]}-${datePart[3]}T00:00:00.000Z`);
    const calendarMatches =
      Number.isFinite(calendarDate.getTime()) &&
      calendarDate.toISOString().slice(0, 10) === datePart[0].slice(0, 10);

    if (!calendarMatches) {
      throw new AppError(`${fieldName} must be a valid calendar date`, 400);
    }

    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      throw new AppError(`${fieldName} must be a valid date`, 400);
    }

    return parsed.toISOString();
  }

  private validatePrice(price: number | undefined): number {
    if (typeof price !== 'number' || !Number.isFinite(price) || price < 0 || price > 10_000_000) {
      throw new AppError('ticket_price must be between 0 and 10,000,000', 400);
    }

    return Math.round(price * 100) / 100;
  }

  private validateSeats(seats: number | undefined): number {
    if (typeof seats !== 'number' || !Number.isSafeInteger(seats) || seats < 0 || seats > 1_000_000) {
      throw new AppError('seats_available must be a whole number between 0 and 1,000,000', 400);
    }

    return seats;
  }
}

function validateEventFields(input: CreateEventInput): void {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new AppError('Event body must be an object', 400);
  }

  const keys = Object.keys(EVENT_FIELD_MAX_LENGTHS) as (keyof typeof EVENT_FIELD_MAX_LENGTHS)[];

  for (const key of keys) {
    const value = input[key];
    const maxLength = EVENT_FIELD_MAX_LENGTHS[key];

    if (
      value !== undefined &&
      (typeof value !== 'string' || !value.trim() || value.trim().length > maxLength)
    ) {
      throw new AppError(
        `${key} must be a non-empty string of at most ${maxLength} characters`,
        400
      );
    }
  }
}