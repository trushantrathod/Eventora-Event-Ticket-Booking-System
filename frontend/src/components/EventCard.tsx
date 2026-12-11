import { CalendarDays, MapPin, Ticket } from 'lucide-react';
import type { EventItem } from '../api/client';
import { EventPoster } from './EventPoster';
import { money, eventDate, eventTime } from '../utils/eventFormat';
export function EventCard({ event, index = 0, now, onOpen }: { event: EventItem; index?: number; now: number; onOpen: (id: number) => void }) {
  const started = new Date(event.date_time).getTime() <= now;
  const soldOut = event.seats_available <= 0;
  return <article className="market-card min-w-0" id={`event-${event.id}`} style={{ animationDelay: `${Math.min(index * 45, 240)}ms` }}>
    <button type="button" className="market-card-image" onClick={() => onOpen(event.id)} aria-label={`View ${event.name}`}>
      <EventPoster category={event.category} name={event.name}/>
      {(soldOut || started) && <span className="market-status">{started ? 'Event started' : 'Sold out'}</span>}
    </button>
    <div className="market-card-body flex flex-col gap-2">
      <div className="market-date"><CalendarDays size={14}/>{eventDate(event.date_time)} · {eventTime(event.date_time)}</div>
      <button type="button" className="market-title" onClick={() => onOpen(event.id)}>{event.name}</button>
      <p className="event-meta-row"><MapPin size={15}/>{event.venue}</p>
      <p className="market-category">{event.category}</p>
      <div className="market-card-bottom"><div><strong>{money(event.ticket_price)}</strong><small> per ticket</small></div><button className="btn btn-primary btn-sm" disabled={started || soldOut} onClick={() => onOpen(event.id)}><Ticket size={15}/>{started ? 'Started' : soldOut ? 'Sold out' : 'Book now'}</button></div>
    </div>
  </article>;
}
