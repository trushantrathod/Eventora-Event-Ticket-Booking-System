import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, CalendarDays, CalendarX2, MapPin } from 'lucide-react';
import { api } from '../api/client';
import type { EventItem, SearchEventParams } from '../api/client';
import { EventCard } from '../components/EventCard';
import { EventPoster } from '../components/EventPoster';
import { SearchFilters } from '../components/SearchFilters';
import { useAuth } from '../context/AuthContext';
import { eventDate, money } from '../utils/eventFormat';
import { EventDetailsPage } from './EventDetailsPage';

interface DashboardPageProps {
  onBookings: () => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const EMPTY_FILTERS: SearchEventParams = {
  name: '',
  venue: '',
  category: '',
  startDate: '',
  endDate: '',
  minPrice: '',
  maxPrice: '',
};

function EventCardSkeleton() {
  return (
    <div className="skeleton-card">
      <div className="skeleton-shimmer" style={{ aspectRatio: '4/5', borderRadius: 0 }} />
      <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="skeleton-shimmer" style={{ height: 24, width: '78%' }} />
        <div className="skeleton-shimmer" style={{ height: 15, width: '60%' }} />
        <div className="skeleton-shimmer" style={{ height: 15, width: '48%' }} />
        <div className="skeleton-shimmer" style={{ height: 64, width: '100%' }} />
        <div className="skeleton-shimmer" style={{ height: 42, width: '100%' }} />
      </div>
    </div>
  );
}

export function DashboardPage({ onNotify, onBookings }: DashboardPageProps) {
  const { token } = useAuth();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [filters, setFilters] = useState<SearchEventParams>(EMPTY_FILTERS);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(Date.now);
  const requestId = useRef(0);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const loadEvents = useCallback(
    async (activeFilters: SearchEventParams) => {
      if (!token) return;

      const currentRequest = ++requestId.current;
      setLoading(true);

      try {
        const res = await api.searchEvents(token, activeFilters);
        if (currentRequest === requestId.current) {
          setEvents(res.events);
        }
      } catch (err) {
        if (currentRequest === requestId.current) {
          onNotify('error', err instanceof Error ? err.message : 'Failed to load events');
        }
      } finally {
        if (currentRequest === requestId.current) {
          setLoading(false);
        }
      }
    },
    [token, onNotify]
  );

  useEffect(() => {
    if (!token) return;

    let active = true;
    const currentRequest = ++requestId.current;

    void api
      .searchEvents(token, EMPTY_FILTERS)
      .then((res) => {
        if (active && currentRequest === requestId.current) {
          setEvents(res.events);
        }
      })
      .catch((err: unknown) => {
        if (active && currentRequest === requestId.current) {
          onNotify('error', err instanceof Error ? err.message : 'Failed to load events');
        }
      })
      .finally(() => {
        if (active && currentRequest === requestId.current) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [token, onNotify]);

  const handleBook = async (eventId: number, tickets: number) => {
    if (!token) {
      throw new Error('Please sign in again.');
    }

    try {
      const res = await api.bookTickets(token, eventId, tickets);

      setEvents((prev) =>
        prev.map((ev) =>
          ev.id === eventId ? { ...ev, seats_available: res.seats_available } : ev
        )
      );

      const ticketLabel = tickets > 1 ? 'tickets' : 'ticket';
      const formattedTotal = res.booking.total_price.toLocaleString('en-IN');

      onNotify('success', `Reserved ${tickets} ${ticketLabel} · Total ₹${formattedTotal}`);

      return res.booking;
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Booking failed');
      throw err;
    }
  };

  const handleReset = () => {
    setFilters(EMPTY_FILTERS);
    void loadEvents(EMPTY_FILTERS);
  };

  const openEvent = (id: number) => {
    setSelectedId(id);
    window.scrollTo(0, 0);
  };

  const closeEvent = () => {
    setSelectedId(null);
    window.scrollTo(0, 0);
  };

  const featured = !loading
    ? events.find(
        (event) =>
          event.seats_available > 0 && new Date(event.date_time).getTime() > now
      )
    : undefined;

  const selected = events.find((event) => event.id === selectedId);

  if (selected) {
    return (
      <EventDetailsPage
        key={selected.id}
        event={selected}
        now={now}
        onBack={closeEvent}
        onBook={handleBook}
        onBookings={onBookings}
      />
    );
  }

  return (
    <>
      <div className="market-page-heading">
        <div>
          <h1>Events</h1>
          <p>Discover and book live events, concerts, sports and more.</p>
        </div>
      </div>

      {featured && (
        <section className="market-feature">
          <EventPoster category={featured.category} name={featured.name} wide />
          <div className="market-feature-info">
            <p className="market-feature-label">Featured event</p>
            <h2>{featured.name}</h2>
            <p>
              <CalendarDays size={17} /> {eventDate(featured.date_time)}
            </p>
            <p>
              <MapPin size={17} /> {featured.venue}
            </p>
            <div className="market-feature-action">
              <span>{money(featured.ticket_price)} / ticket</span>
              <button className="btn btn-primary" onClick={() => openEvent(featured.id)}>
                Book now <ArrowRight size={17} />
              </button>
            </div>
          </div>
        </section>
      )}

      <section className="market-section-heading" id="discover-events">
        <h2>Upcoming events</h2>
        <p>Find an event and reserve your tickets.</p>
      </section>

      <SearchFilters
        filters={filters}
        onChange={setFilters}
        onSearch={(override) => void loadEvents(override ?? filters)}
        onReset={handleReset}
        loading={loading}
        resultCount={events.length}
      />

      {loading ? (
        <section className="events-grid" aria-label="Loading events">
          {[0, 1, 2].map((n) => (
            <EventCardSkeleton key={n} />
          ))}
        </section>
      ) : events.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">
            <CalendarX2 size={30} />
          </div>
          <h3>No matching upcoming events</h3>
          <p style={{ maxWidth: 420 }}>
            Try adjusting your filters or search for another event.
          </p>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleReset}>
            Show All Events
          </button>
        </div>
      ) : (
        <section className="events-grid">
          {events.map((event, idx) => (
            <EventCard
              key={event.id}
              event={event}
              index={idx}
              now={now}
              onOpen={openEvent}
            />
          ))}
        </section>
      )}
    </>
  );
}