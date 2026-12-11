import { useState } from 'react';
import type { FormEvent } from 'react';
import { AlertCircle, X } from 'lucide-react';
import type { EventItem, EventPayload } from '../api/client';

interface AdminEventModalProps {
  isOpen: boolean;
  editingEvent: EventItem | null;
  onClose: () => void;
  onSave: (payload: EventPayload, editingId?: number) => Promise<void>;
}

const CATEGORIES = ['concert', 'conference', 'sports', 'theatre', 'comedy', 'workshop'];

function toLocalDateTimeInput(isoString?: string): string {
  const date = isoString ? new Date(isoString) : new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function AdminEventModal({
  isOpen,
  editingEvent,
  onClose,
  onSave,
}: AdminEventModalProps) {
  const [eventCode, setEventCode] = useState(() => editingEvent?.event_code ?? `EVT-${Math.floor(100 + Math.random() * 900)}`);
  const [name, setName] = useState(editingEvent?.name ?? '');
  const [venue, setVenue] = useState(editingEvent?.venue ?? '');
  const [category, setCategory] = useState(editingEvent?.category ?? 'concert');
  const [dateTime, setDateTime] = useState(() => toLocalDateTimeInput(editingEvent?.date_time));
  const [ticketPrice, setTicketPrice] = useState(String(editingEvent?.ticket_price ?? 1200));
  const [seatsAvailable, setSeatsAvailable] = useState(String(editingEvent?.seats_available ?? 100));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload: EventPayload = {
        event_code: eventCode.trim().toUpperCase(),
        name: name.trim(),
        venue: venue.trim(),
        category,
        date_time: new Date(dateTime).toISOString(),
        ticket_price: Number(ticketPrice),
        seats_available: Number(seatsAvailable),
      };
      await onSave(payload, editingEvent?.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save event');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{editingEvent ? 'Edit Event' : 'Create New Event'}</h2>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose} aria-label="Close modal">
            <X size={16} />
          </button>
        </div>

        {error && (
          <div className="alert alert-error">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="modal-grid">
            <div className="field">
              <label htmlFor="ev-code">Event Code (Unique)</label>
              <input
                id="ev-code"
                className="input mono"
                type="text"
                value={eventCode}
                onChange={(e) => setEventCode(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="ev-cat">Category</label>
              <select
                id="ev-cat"
                className="select"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c.charAt(0).toUpperCase() + c.slice(1)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor="ev-name">Event Name</label>
            <input
              id="ev-name"
              className="input"
              type="text"
              placeholder="e.g. Coldplay World Tour Mumbai"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="ev-venue">Venue</label>
            <input
              id="ev-venue"
              className="input"
              type="text"
              placeholder="e.g. DY Patil Stadium, Navi Mumbai"
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="ev-date">Date & Time</label>
            <input
              id="ev-date"
              className="input"
              type="datetime-local"
              value={dateTime}
              onChange={(e) => setDateTime(e.target.value)}
              required
            />
          </div>

          <div className="modal-grid">
            <div className="field">
              <label htmlFor="ev-price">Ticket Price (₹)</label>
              <input
                id="ev-price"
                className="input"
                type="number"
                min="0"
                step="0.01"
                value={ticketPrice}
                onChange={(e) => setTicketPrice(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="ev-seats">Seats Available</label>
              <input
                id="ev-seats"
                className="input"
                type="number"
                min="0"
                step="1"
                value={seatsAvailable}
                onChange={(e) => setSeatsAvailable(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : editingEvent ? 'Save Changes' : 'Create Event'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}