import Database from 'better-sqlite3';
import { AppError } from '../../middleware/error.middleware';
import { EventRecord } from '../../types';
import { BookingsService, BookingWithEvent } from '../bookings/bookings.service';
import { EventsService } from '../events/events.service';

export interface ChatResponse {
  reply: string;
  suggestedEvents: EventRecord[];
  source: 'local-assistant';
}

const KNOWN_CATEGORIES = ['concert', 'conference', 'sports', 'theatre', 'comedy', 'workshop'];

const KEYWORD_STOP_WORDS = new Set([
  'the',
  'any',
  'for',
  'and',
  'show',
  'events',
  'event',
  'find',
  'list',
  'upcoming',
  'tickets',
  'book',
  'what',
  'are',
]);

const BUDGET_REGEX = /(?:under|below|less than|max|budget|<=?)\s*(?:rs\.?|inr|₹|\$)?\s*(\d+)/i;
const GENERAL_EVENTS_REGEX = /(upcoming|all|available|recommend|suggest|what.*on|events)/i;
const BOOKING_INTENT_REGEX =
  /(my booking|my ticket|my seat|seat number|ticket id|booking reference|booked|reservation|history)/i;
const CANCEL_INTENT_REGEX = /(cancel|refund)/i;
const HOW_TO_BOOK_REGEX = /(how.*book|buy ticket|reserve)/i;
const FILTER_CRITERIA_REGEX =
  /(under|below|less than|concert|conference|sports|theatre|comedy|workshop)/i;

export class ChatService {
  private readonly eventsService: EventsService;
  private readonly bookingsService: BookingsService;

  constructor(db: Database.Database) {
    this.eventsService = new EventsService(db);
    this.bookingsService = new BookingsService(db);
  }

  public async handleMessage(userId: number, rawMessage: unknown): Promise<ChatResponse> {
    if (typeof rawMessage !== 'string' || !rawMessage.trim()) {
      throw new AppError('Message is required', 400);
    }

    const message = rawMessage.trim();
    if (message.length > 2000) {
      throw new AppError('Message must be at most 2000 characters', 400);
    }

    const upcomingEvents = this.eventsService.listUpcoming(false);
    const userBookings = this.bookingsService.getUserBookings(userId);
    const suggestedEvents = this.matchRelevantEvents(message, upcomingEvents);

    return {
      reply: this.buildLocalReply(message, upcomingEvents, suggestedEvents, userBookings),
      suggestedEvents: suggestedEvents.slice(0, 4),
      source: 'local-assistant',
    };
  }

  private matchRelevantEvents(message: string, events: EventRecord[]): EventRecord[] {
    const lower = message.toLowerCase();
    let filtered = [...events];
    let appliedFilter = false;

    const matchedCategory = KNOWN_CATEGORIES.find((cat) => lower.includes(cat));
    if (matchedCategory) {
      filtered = filtered.filter((event) => event.category.toLowerCase() === matchedCategory);
      appliedFilter = true;
    }

    const budgetMatch = lower.match(BUDGET_REGEX);
    if (budgetMatch) {
      const maxPrice = Number(budgetMatch[1]);
      if (!Number.isNaN(maxPrice)) {
        filtered = filtered.filter((event) => event.ticket_price <= maxPrice);
        appliedFilter = true;
      }
    }

    if (!appliedFilter) {
      const keywords = lower
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((word) => word.length >= 3 && !KEYWORD_STOP_WORDS.has(word));

      if (keywords.length > 0) {
        const keywordMatches = filtered.filter((event) =>
          keywords.some(
            (kw) =>
              event.name.toLowerCase().includes(kw) ||
              event.venue.toLowerCase().includes(kw) ||
              event.category.toLowerCase().includes(kw) ||
              event.event_code.toLowerCase().includes(kw)
          )
        );

        if (keywordMatches.length > 0) {
          filtered = keywordMatches;
          appliedFilter = true;
        }
      }
    }

    if (!appliedFilter && GENERAL_EVENTS_REGEX.test(lower)) {
      return events.slice(0, 4);
    }

    return appliedFilter ? filtered : [];
  }

  private buildLocalReply(
    message: string,
    upcomingEvents: EventRecord[],
    suggestedEvents: EventRecord[],
    userBookings: BookingWithEvent[]
  ): string {
    const lower = message.toLowerCase();

    if (BOOKING_INTENT_REGEX.test(lower)) {
      if (userBookings.length === 0) {
        return 'You do not have any bookings yet. Browse upcoming events on the Dashboard to reserve your first ticket!';
      }

      const activeBookings = userBookings.filter((booking) => booking.status === 'confirmed');
      const lines = userBookings.slice(0, 5).map((booking) => {
        const seatList = booking.seat_tickets
          .slice(0, 8)
          .map((ticket) => ticket.seat_number)
          .join(', ');
        const extraSeatsNote =
          booking.seat_tickets.length > 8 ? ' (see My bookings for all)' : '';

        return `• ${booking.event_name} (${booking.event_code}) — ${booking.tickets} ticket(s), ₹${booking.total_price} [${booking.status.toUpperCase()}] · Ref ${booking.booking_reference} · Admission ${seatList}${extraSeatsNote}`;
      });

      return `You have ${userBookings.length} booking(s) (${activeBookings.length} active):\n${lines.join('\n')}`;
    }

    if (CANCEL_INTENT_REGEX.test(lower)) {
      return 'You can cancel any confirmed booking before the event starts from the "My Bookings" page. Cancelled tickets are immediately returned to the event’s available seats.';
    }

    if (HOW_TO_BOOK_REGEX.test(lower)) {
      return 'To book tickets, pick an upcoming event on the Dashboard, open its details and choose your ticket quantity, and click "Book Tickets".';
    }

    if (suggestedEvents.length > 0) {
      const lines = suggestedEvents.slice(0, 4).map(
        (event) =>
          `• ${event.name} (${event.category}) at ${event.venue} — ₹${event.ticket_price} (${event.seats_available} seats left)`
      );

      return `Here are matching upcoming events:\n${lines.join('\n')}`;
    }

    if (FILTER_CRITERIA_REGEX.test(lower)) {
      return 'I could not find any upcoming events matching those exact criteria right now. Try broadening your category or budget!';
    }

    if (upcomingEvents.length === 0) {
      return 'There are no upcoming events listed at the moment. Check back soon!';
    }

    return `Hi! I'm the Eventora Assistant. We currently have ${upcomingEvents.length} upcoming event(s). Try asking "Show concerts", "Find events under 1500", or "Show my bookings".`;
  }
}