import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  Edit3,
  Plus,
  PlusCircle,
  Search,
  Shield,
  Trash2,
  TrendingUp,
  Users,
} from 'lucide-react';
import { api } from '../api/client';
import type { EventItem, EventPayload } from '../api/client';
import { AdminEventModal } from '../components/AdminEventModal';
import { useAuth } from '../context/AuthContext';

interface AdminPageProps {
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const KNOWN_BADGES = new Set([
  'concert',
  'conference',
  'sports',
  'theatre',
  'comedy',
  'workshop',
]);

function getSeatPillClass(seatsAvailable: number): string {
  if (seatsAvailable === 0) {
    return 'seats-out';
  }
  if (seatsAvailable <= 15) {
    return 'seats-low';
  }
  return 'seats-ok';
}

export function AdminPage({ onNotify }: AdminPageProps) {
  const { token } = useAuth();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);
  const [seatInputs, setSeatInputs] = useState<Record<number, string>>({});
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!token) return;

    let active = true;

    void api
      .getEvents(token, true)
      .then((res) => {
        if (active) {
          setEvents(res.events);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          onNotify('error', err instanceof Error ? err.message : 'Failed to load events');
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

  const openCreateModal = () => {
    setEditingEvent(null);
    setModalOpen(true);
  };

  const openEditModal = (event: EventItem) => {
    setEditingEvent(event);
    setModalOpen(true);
  };

  const handleSave = async (payload: EventPayload, editingId?: number) => {
    if (!token) return;

    if (editingId) {
      const res = await api.updateEvent(token, editingId, payload);
      setEvents((prev) => prev.map((ev) => (ev.id === editingId ? res.event : ev)));
      onNotify('success', `Updated "${res.event.name}"`);
    } else {
      const res = await api.createEvent(token, payload);
      setEvents((prev) => [...prev, res.event]);
      onNotify('success', `Published "${res.event.name}"`);
    }
  };

  const handleDelete = async (event: EventItem) => {
    if (!token) return;

    const confirmed = window.confirm(`Delete "${event.name}" (${event.event_code})?`);
    if (!confirmed) return;

    try {
      await api.deleteEvent(token, event.id);
      setEvents((prev) => prev.filter((ev) => ev.id !== event.id));
      onNotify('success', `Deleted "${event.name}"`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleAddSeats = async (eventId: number, preset?: number) => {
    if (!token) return;

    const count = preset ?? Number(seatInputs[eventId] || '25');
    if (!Number.isInteger(count) || count < 1) {
      onNotify('error', 'Enter a whole number of at least 1 seat to add');
      return;
    }

    try {
      const res = await api.addSeats(token, eventId, count);
      setEvents((prev) => prev.map((ev) => (ev.id === eventId ? res.event : ev)));
      setSeatInputs((prev) => ({ ...prev, [eventId]: '' }));
      onNotify('success', `Added +${count} seats to "${res.event.name}"`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to add seats');
    }
  };

  const totalSeats = events.reduce((sum, event) => sum + event.seats_available, 0);
  const avgPrice =
    events.length > 0
      ? Math.round(
          events.reduce((sum, event) => sum + event.ticket_price, 0) / events.length
        )
      : 0;
  const lowSeatCount = events.filter((event) => event.seats_available <= 15).length;

  const trimmedQuery = query.trim().toLowerCase();
  const filteredEvents = trimmedQuery
    ? events.filter(
        (ev) =>
          ev.name.toLowerCase().includes(trimmedQuery) ||
          ev.event_code.toLowerCase().includes(trimmedQuery) ||
          ev.venue.toLowerCase().includes(trimmedQuery) ||
          ev.category.toLowerCase().includes(trimmedQuery)
      )
    : events;

  return (
    <>
      <section className="page-hero">
        <div>
          <div className="page-hero-eyebrow">
            <Shield size={14} />
            Operations & Inventory
          </div>
          <h1>Manage events</h1>
          <p>
            Publish new events, edit pricing or schedules, remove listings, and release additional
            seat batches in real time.
          </p>
        </div>

        <button type="button" className="btn btn-primary" onClick={openCreateModal}>
          <Plus size={18} />
          <span>Create New Event</span>
        </button>
      </section>

      <section className="admin-kpi-grid">
        <div className="kpi-card">
          <div className="kpi-icon kpi-purple">
            <CalendarDays size={21} />
          </div>
          <div>
            <div className="stat-value">{events.length}</div>
            <div className="stat-label">Total Events</div>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-icon kpi-green">
            <Users size={21} />
          </div>
          <div>
            <div className="stat-value">{totalSeats.toLocaleString('en-IN')}</div>
            <div className="stat-label">Seats Available</div>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-icon kpi-blue">
            <TrendingUp size={21} />
          </div>
          <div>
            <div className="stat-value">₹{avgPrice.toLocaleString('en-IN')}</div>
            <div className="stat-label">Avg Ticket Price</div>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-icon kpi-amber">
            <AlertCircle size={21} />
          </div>
          <div>
            <div className="stat-value">{lowSeatCount}</div>
            <div className="stat-label">Low-Seat Alerts</div>
          </div>
        </div>
      </section>

      <div className="admin-toolbar">
        <div className="input-wrap" style={{ maxWidth: 360, width: '100%' }}>
          <span className="input-icon-left">
            <Search size={16} />
          </span>
          <input
            className="input input-has-left"
            type="text"
            placeholder="Filter inventory by code, name, or venue..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <span style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
          Showing <strong>{filteredEvents.length}</strong> of {events.length} listings
        </span>
      </div>

      {loading ? (
        <div
          className="table-wrap"
          style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 12 }}
        >
          {[0, 1, 2, 3].map((n) => (
            <div key={n} className="skeleton-shimmer" style={{ height: 42, width: '100%' }} />
          ))}
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">
            <CalendarDays size={30} />
          </div>
          <h3>{events.length === 0 ? 'No events in database' : 'No matching listings'}</h3>
          <p>
            {events.length === 0
              ? 'Click "Create New Event" to publish your first event.'
              : 'Try a different search keyword.'}
          </p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Event & Venue</th>
                <th>Category</th>
                <th>Date & Time</th>
                <th>Price</th>
                <th>Capacity</th>
                <th>Release Seats</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredEvents.map((ev) => {
                const lowerCategory = ev.category.toLowerCase();
                const catKey = KNOWN_BADGES.has(lowerCategory) ? lowerCategory : 'default';
                const seatPillClass = getSeatPillClass(ev.seats_available);

                return (
                  <tr key={ev.id}>
                    <td
                      className="mono"
                      style={{ fontWeight: 600, color: 'var(--text-primary)' }}
                    >
                      {ev.event_code}
                    </td>
                    <td>
                      <div style={{ fontWeight: 700 }}>{ev.name}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        {ev.venue}
                      </div>
                    </td>
                    <td>
                      <span className={`badge badge-${catKey}`}>{ev.category}</span>
                    </td>
                    <td style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                      {new Date(ev.date_time).toLocaleString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="mono" style={{ fontWeight: 700 }}>
                      ₹{ev.ticket_price.toLocaleString('en-IN')}
                    </td>
                    <td>
                      <span className={`seats-pill ${seatPillClass}`}>
                        <span className="seats-dot" />
                        {ev.seats_available}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <input
                          className="input mono"
                          style={{ width: 68, padding: '6px 8px', fontSize: '0.8rem' }}
                          type="number"
                          min={1}
                          placeholder="+25"
                          value={seatInputs[ev.id] ?? ''}
                          onChange={(e) =>
                            setSeatInputs((prev) => ({
                              ...prev,
                              [ev.id]: e.target.value,
                            }))
                          }
                        />
                        <button
                          type="button"
                          className="btn btn-success btn-xs"
                          onClick={() => void handleAddSeats(ev.id)}
                          title="Add entered seats (default 25)"
                        >
                          <PlusCircle size={14} />
                          Add
                        </button>
                      </div>
                    </td>
                    <td>
                      <div className="table-actions">
                        <button
                          type="button"
                          className="btn btn-secondary btn-xs"
                          onClick={() => openEditModal(ev)}
                        >
                          <Edit3 size={13} />
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-xs"
                          onClick={() => void handleDelete(ev)}
                          aria-label={`Delete ${ev.name}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {modalOpen && (
        <AdminEventModal
          isOpen={modalOpen}
          editingEvent={editingEvent}
          onClose={() => setModalOpen(false)}
          onSave={handleSave}
        />
      )}
    </>
  );
}