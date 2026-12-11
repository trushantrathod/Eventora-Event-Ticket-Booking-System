export type UserRole = 'user' | 'admin';

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  created_at: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface EventItem {
  id: number;
  event_code: string;
  name: string;
  venue: string;
  category: string;
  date_time: string;
  ticket_price: number;
  seats_available: number;
  created_at: string;
  updated_at: string;
}

export interface SeatTicket {
  seat_number: string;
  ticket_id: string;
  status: 'confirmed' | 'cancelled';
}

export interface BookingItem {
  booking_reference: string;
  seat_tickets: SeatTicket[];
  id: number;
  user_id: number;
  event_id: number;
  tickets: number;
  total_price: number;
  booked_at: string;
  status: 'confirmed' | 'cancelled';
  event_code: string;
  event_name: string;
  venue: string;
  category: string;
  event_date_time: string;
}

export interface SearchEventParams {
  name?: string;
  venue?: string;
  category?: string;
  startDate?: string;
  endDate?: string;
  minPrice?: string;
  maxPrice?: string;
}

export interface EventPayload {
  event_code: string;
  name: string;
  venue: string;
  category: string;
  date_time: string;
  ticket_price: number;
  seats_available: number;
}

export interface ChatResponse {
  reply: string;
  suggestedEvents: EventItem[];
  source: 'local-assistant';
}

const API_BASE = import.meta.env.VITE_API_URL || '/api';

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    if (res.status === 401 && token && path !== '/auth/change-password') window.dispatchEvent(new CustomEvent('eventora:session-expired', { detail: token }));
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }

  return data as T;
}

export const api = {
  register(payload: { name: string; email: string; password: string }) {
    return request<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: { email: string; password: string }) {
    return request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateProfile(token: string, name: string) {
    return request<{ user: User }>('/auth/me', { method: 'PATCH', body: JSON.stringify({ name }) }, token);
  },
  changePassword(token: string, payload: { currentPassword: string; newPassword: string }) {
    return request<{ message: string }>('/auth/change-password', { method: 'POST', body: JSON.stringify(payload) }, token);
  },
  getEvents(token: string, includePast = false) {
    const query = includePast ? '?includePast=true' : '';
    return request<{ events: EventItem[] }>(`/events${query}`, { method: 'GET' }, token);
  },

  searchEvents(token: string, params: SearchEventParams) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value && value.trim()) {
        qs.set(key, value.trim());
      }
    });
    const queryString = qs.toString();
    const path = queryString ? `/events/search?${queryString}` : '/events';
    return request<{ events: EventItem[] }>(path, { method: 'GET' }, token);
  },

  createEvent(token: string, payload: EventPayload) {
    return request<{ event: EventItem }>(
      '/events',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    );
  },

  updateEvent(token: string, eventId: number, payload: Partial<EventPayload>) {
    return request<{ event: EventItem }>(
      `/events/${eventId}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      token
    );
  },

  deleteEvent(token: string, eventId: number) {
    return request<{ message: string }>(`/events/${eventId}`, { method: 'DELETE' }, token);
  },

  bookTickets(token: string, eventId: number, tickets: number) {
    return request<{ booking: BookingItem; seats_available: number }>(
      `/events/${eventId}/book`,
      { method: 'POST', body: JSON.stringify({ tickets }) },
      token
    );
  },

  addSeats(token: string, eventId: number, seats: number) {
    return request<{ event: EventItem }>(
      `/events/${eventId}/add-seats`,
      { method: 'POST', body: JSON.stringify({ seats }) },
      token
    );
  },

  getMyBookings(token: string) {
    return request<{ bookings: BookingItem[] }>('/bookings/me', { method: 'GET' }, token);
  },

  cancelBooking(token: string, bookingId: number) {
    return request<{ booking: BookingItem; seats_available: number }>(
      `/bookings/${bookingId}/cancel`,
      { method: 'POST' },
      token
    );
  },

  sendChat(token: string, message: string) {
    return request<ChatResponse>(
      '/chat',
      { method: 'POST', body: JSON.stringify({ message }) },
      token
    );
  },
};