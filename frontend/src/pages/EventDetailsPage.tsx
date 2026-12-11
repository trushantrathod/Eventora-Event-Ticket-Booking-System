import { useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock,
  MapPin,
  Minus,
  Plus,
  Ticket,
} from 'lucide-react';
import type { BookingItem, EventItem } from '../api/client';
import { EventPoster } from '../components/EventPoster';
import { TicketIdentity } from '../components/TicketIdentity';
import { eventDate, eventTime, money } from '../utils/eventFormat';

interface EventDetailsPageProps {
  event: EventItem;
  now: number;
  onBack: () => void;
  onBook: (id: number, quantity: number) => Promise<BookingItem>;
  onBookings: () => void;
}

export function EventDetailsPage({
  event,
  now,
  onBack,
  onBook,
  onBookings,
}: EventDetailsPageProps) {
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<BookingItem | null>(null);

  const started = new Date(event.date_time).getTime() <= now;
  const soldOut = event.seats_available <= 0;
  const count = Math.min(quantity, Math.max(event.seats_available, 1));
  const disabled = busy || soldOut || started;

  let availabilityText = `${event.seats_available} tickets available`;
  if (started) {
    availabilityText = 'This event has started';
  } else if (soldOut) {
    availabilityText = 'Sold out';
  }

  let submitLabel = 'Confirm booking';
  if (busy) {
    submitLabel = 'Reserving…';
  } else if (started) {
    submitLabel = 'Event started';
  } else if (soldOut) {
    submitLabel = 'Sold out';
  }

  const handleQuantityChange = (rawValue: string) => {
    const parsed = Math.floor(Number(rawValue)) || 1;
    const clamped = Math.max(1, Math.min(event.seats_available, parsed));
    setQuantity(clamped);
  };

  async function reserve() {
    if (disabled || new Date(event.date_time).getTime() <= Date.now()) {
      return;
    }

    setBusy(true);
    setError('');

    try {
      const booking = await onBook(event.id, count);
      setReceipt(booking);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Booking failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="market-details">
      <button className="btn btn-ghost market-back" disabled={busy} onClick={onBack}>
        <ArrowLeft size={17} /> All events
      </button>

      {receipt ? (
        <div className="market-receipt" role="status">
          <CheckCircle2 size={50} />
          <h1>Booking confirmed</h1>
          <p>Your tickets for {event.name} have been reserved.</p>

          <div className="market-receipt-data">
            <span>
              Tickets <strong>{receipt.tickets}</strong>
            </span>
            <span>
              Booking total <strong>{money(receipt.total_price)}</strong>
            </span>
          </div>

          <TicketIdentity booking={receipt} />

          <button className="btn btn-primary market-receipt-action" onClick={onBookings}>
            View my bookings
          </button>
        </div>
      ) : (
        <>
          <div className="market-detail-banner">
            <EventPoster category={event.category} name={event.name} wide />
          </div>

          <div className="market-detail-grid">
            <div className="market-event-info">
              <p className="market-category">{event.category}</p>
              <h1>{event.name}</h1>

              <div className="market-facts">
                <p>
                  <CalendarDays size={21} />
                  <span>
                    <small>Date</small>
                    {eventDate(event.date_time)}
                  </span>
                </p>
                <p>
                  <Clock size={21} />
                  <span>
                    <small>Time</small>
                    {eventTime(event.date_time)}
                  </span>
                </p>
                <p>
                  <MapPin size={21} />
                  <span>
                    <small>Venue</small>
                    {event.venue}
                  </span>
                </p>
              </div>

              <hr />

              <h2>Event information</h2>
              <p>
                Event code: <strong>{event.event_code}</strong>. Select the number of general
                admission tickets you need. Unique numbered admission passes are automatically
                assigned after confirmation; they do not represent a physical venue seating chart.
              </p>

              <h2>Cancellation policy</h2>
              <p>
                You can cancel a confirmed booking before the event starts. Cancelled tickets are
                returned to availability. This application reserves tickets; it does not process
                online payments.
              </p>
            </div>

            <aside className="market-checkout">
              <h2>Book tickets</h2>
              <p className="market-checkout-price">
                {money(event.ticket_price)} <small>/ ticket</small>
              </p>
              <p className="market-availability">{availabilityText}</p>

              <div className="quantity-line flex items-center justify-between gap-3">
                <strong>General admission</strong>

                <div className="qty-stepper">
                  <button
                    className="qty-btn"
                    aria-label="Decrease tickets"
                    disabled={disabled || count <= 1}
                    onClick={() => setQuantity(count - 1)}
                  >
                    <Minus size={16} />
                  </button>

                  <input
                    type="number"
                    className="qty-input"
                    aria-label="Ticket quantity"
                    min={1}
                    max={Math.max(1, event.seats_available)}
                    value={count}
                    disabled={disabled}
                    onChange={(e) => handleQuantityChange(e.target.value)}
                  />

                  <button
                    className="qty-btn"
                    aria-label="Increase tickets"
                    disabled={disabled || count >= event.seats_available}
                    onClick={() => setQuantity(count + 1)}
                  >
                    <Plus size={16} />
                  </button>
                </div>
              </div>

              <div className="booking-total flex justify-between">
                <span>Total ({count} tickets)</span>
                <strong>{money(event.ticket_price * count)}</strong>
              </div>

              {error && (
                <p className="alert alert-error" role="alert">
                  {error}
                </p>
              )}

              <button
                className="btn btn-primary btn-full"
                disabled={disabled}
                onClick={() => void reserve()}
              >
                <Ticket size={17} />
                {submitLabel}
              </button>

              <p className="booking-note">
                Admission numbers are assigned automatically. No payment is collected online.
              </p>
            </aside>
          </div>
        </>
      )}
    </section>
  );
}