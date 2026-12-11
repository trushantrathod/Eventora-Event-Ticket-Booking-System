import { useEffect, useState } from 'react';
import { ArrowRight, Calendar, MapPin, Ticket, XCircle } from 'lucide-react';
import { api } from '../api/client';
import type { BookingItem } from '../api/client';
import { EventPoster } from '../components/EventPoster';
import { TicketIdentity } from '../components/TicketIdentity';
import { useAuth } from '../context/AuthContext';

interface MyBookingsPageProps {
  onNotify: (type: 'success' | 'error', text: string) => void;
  onExplore?: () => void;
}

type StatusFilter = 'all' | 'confirmed' | 'cancelled';

function BookingCardSkeleton() {
  return (
    <div className="skeleton-card" style={{ padding: 22, gap: 14 }}>
      <div className="skeleton-shimmer" style={{ height: 22, width: '65%' }} />
      <div className="skeleton-shimmer" style={{ height: 15, width: '45%' }} />
      <div className="skeleton-shimmer" style={{ height: 68, width: '100%' }} />
      <div className="skeleton-shimmer" style={{ height: 34, width: '100%' }} />
    </div>
  );
}

export function MyBookingsPage({ onNotify, onExplore }: MyBookingsPageProps) {
  const { token } = useAuth();
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(Date.now);
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!token) return;

    let active = true;

    void api
      .getMyBookings(token)
      .then((res) => {
        if (active) {
          setBookings(res.bookings);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          onNotify('error', err instanceof Error ? err.message : 'Failed to load bookings');
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [token, onNotify]);

  const handleCancel = async (booking: BookingItem) => {
    if (!token) return;

    const confirmed = window.confirm(
      `Cancel ${booking.tickets} ticket(s) for "${booking.event_name}"? Seats will be released immediately.`
    );
    if (!confirmed) return;

    setCancellingId(booking.id);

    try {
      const result = await api.cancelBooking(token, booking.id);
      setBookings((prev) =>
        prev.map((item) => (item.id === booking.id ? result.booking : item))
      );
      onNotify('success', 'Booking cancelled and seats have been returned to the event.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Cancellation failed');
    } finally {
      setCancellingId(null);
    }
  };

  const confirmedBookings = bookings.filter((booking) => booking.status === 'confirmed');
  const cancelledCount = bookings.length - confirmedBookings.length;
  const totalTickets = confirmedBookings.reduce((sum, booking) => sum + booking.tickets, 0);
  const totalReservedValue = confirmedBookings.reduce(
    (sum, booking) => sum + booking.total_price,
    0
  );

  const visibleBookings =
    statusFilter === 'all'
      ? bookings
      : bookings.filter((booking) => booking.status === statusFilter);

  return (
    <>
      <section className="page-hero">
        <div>
          <div className="page-hero-eyebrow">
            <Ticket size={14} />
            Reservations
          </div>
          <h1>My bookings</h1>
          <p>
            Your plans, all in one place. View your reservations or cancel before the event begins.
          </p>
        </div>

        <div className="stats-row">
          <div className="stat-card">
            <div className="stat-value">{confirmedBookings.length}</div>
            <div className="stat-label">Confirmed bookings</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">{totalTickets}</div>
            <div className="stat-label">Total Seats</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">₹{totalReservedValue.toLocaleString('en-IN')}</div>
            <div className="stat-label">Booking value</div>
          </div>
        </div>
      </section>

      {bookings.length > 0 && (
        <div className="filter-tabs-row">
          <button
            type="button"
            className={`category-pill ${statusFilter === 'all' ? 'active' : ''}`}
            onClick={() => setStatusFilter('all')}
          >
            All ({bookings.length})
          </button>
          <button
            type="button"
            className={`category-pill ${statusFilter === 'confirmed' ? 'active' : ''}`}
            onClick={() => setStatusFilter('confirmed')}
          >
            Confirmed ({confirmedBookings.length})
          </button>
          <button
            type="button"
            className={`category-pill ${statusFilter === 'cancelled' ? 'active' : ''}`}
            onClick={() => setStatusFilter('cancelled')}
          >
            Cancelled ({cancelledCount})
          </button>
        </div>
      )}

      {loading ? (
        <section className="bookings-list">
          {[0, 1].map((n) => (
            <BookingCardSkeleton key={n} />
          ))}
        </section>
      ) : visibleBookings.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">
            <Ticket size={30} />
          </div>
          <h3>{bookings.length === 0 ? 'No bookings yet' : 'No bookings in this filter'}</h3>
          <p>
            {bookings.length === 0
              ? 'Head to Discover to reserve seats for your next live experience.'
              : 'Switch tabs above to view your other bookings.'}
          </p>
          {bookings.length === 0 && onExplore && (
            <button type="button" className="btn btn-primary btn-sm" onClick={onExplore}>
              <span>Browse Upcoming Events</span>
              <ArrowRight size={15} />
            </button>
          )}
        </div>
      ) : (
        <section className="bookings-list">
          {visibleBookings.map((booking, idx) => {
            const eventDate = new Date(booking.event_date_time);
            const bookedAt = new Date(booking.booked_at);
            const hasStarted = eventDate.getTime() <= now;
            const canCancel = booking.status === 'confirmed' && !hasStarted;

            return (
              <article
                key={booking.id}
                className={`ticket-pass ${booking.status === 'cancelled' ? 'cancelled' : ''}`}
                style={{ animationDelay: `${Math.min(idx * 55, 320)}ms` }}
              >
                <div className="ticket-pass-accent" />

                <div className="ticket-pass-header">
                  <div className="market-ticket-thumb">
                    <EventPoster category={booking.category} />
                  </div>
                  <div>
                    <div
                      className="mono"
                      style={{
                        fontSize: '0.73rem',
                        color: 'var(--text-muted)',
                        fontWeight: 600,
                      }}
                    >
                      E-TICKET · {booking.event_code}
                    </div>
                    <h3 style={{ marginTop: 5, fontSize: '1.16rem' }}>{booking.event_name}</h3>
                  </div>
                  <span
                    className={`badge ${
                      booking.status === 'confirmed' ? 'badge-confirmed' : 'badge-cancelled'
                    }`}
                  >
                    {booking.status}
                  </span>
                </div>

                <div className="ticket-divider" />

                <div className="ticket-pass-body">
                  <div className="event-meta">
                    <div className="event-meta-row">
                      <MapPin size={15} />
                      <span>{booking.venue}</span>
                    </div>
                    <div className="event-meta-row">
                      <Calendar size={15} />
                      <span>
                        {eventDate.toLocaleString('en-IN', {
                          weekday: 'short',
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>

                  <div className="ticket-metrics">
                    <div>
                      <div className="ticket-metric-label">Admit</div>
                      <div className="ticket-metric-val">
                        {booking.tickets} Guest{booking.tickets > 1 ? 's' : ''}
                      </div>
                    </div>
                    <div>
                      <div className="ticket-metric-label">Booking total</div>
                      <div className="ticket-metric-val">
                        ₹{booking.total_price.toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div>
                      <div className="ticket-metric-label">Category</div>
                      <div
                        className="ticket-metric-val"
                        style={{ textTransform: 'capitalize' }}
                      >
                        {booking.category}
                      </div>
                    </div>
                  </div>

                  <TicketIdentity booking={booking} />
                </div>

                <div className="ticket-pass-footer">
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    Booked{' '}
                    {bookedAt.toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>

                  {canCancel ? (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={cancellingId === booking.id}
                      onClick={() => void handleCancel(booking)}
                    >
                      <XCircle size={15} />
                      <span>
                        {cancellingId === booking.id ? 'Cancelling...' : 'Cancel booking'}
                      </span>
                    </button>
                  ) : (
                    <span
                      style={{
                        fontSize: '0.78rem',
                        color: 'var(--text-muted)',
                        fontWeight: 600,
                      }}
                    >
                      {booking.status === 'cancelled' ? 'Cancelled' : 'Showtime passed'}
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}
    </>
  );
}