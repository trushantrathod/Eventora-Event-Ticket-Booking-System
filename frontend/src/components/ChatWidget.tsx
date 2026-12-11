import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Bot, MessageSquare, Send, Sparkles, X } from 'lucide-react';
import { api } from '../api/client';
import type { EventItem } from '../api/client';
import { useAuth } from '../context/AuthContext';

interface ChatMessage {
  id: string;
  sender: 'user' | 'bot';
  text: string;
  suggestedEvents?: EventItem[];
}

const QUICK_PROMPTS = [
  'Show upcoming concerts',
  'Events under 1500',
  'Show my bookings',
  'How do I cancel?',
];

export function ChatWidget() {
  const { token } = useAuth();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'bot',
      text: "Hi! I'm the Eventora Booking Assistant. Ask me about upcoming concerts, events within your budget, or your current bookings.",
    },
  ]);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || !token || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: trimmed,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);

    try {
      const res = await api.sendChat(token, trimmed);
      setMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          sender: 'bot',
          text: res.reply,
          suggestedEvents: res.suggestedEvents,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          sender: 'bot',
          text: err instanceof Error ? err.message : 'Unable to reach assistant right now.',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  return (
    <>
      {open && (
        <aside className="chat-panel" aria-label="Eventora Booking Assistant">
          <div className="chat-header">
            <div className="chat-header-title">
              <div className="brand-icon" style={{ width: 32, height: 32 }}>
                <Bot size={18} />
              </div>
              <div>
                <div>Booking Assistant</div>
                <div className="chat-subtitle">Event and booking help</div>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setOpen(false)}
              aria-label="Close chat"
            >
              <X size={15} />
            </button>
          </div>

          <div className="chat-messages">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`chat-bubble ${
                  msg.sender === 'user' ? 'chat-bubble-user' : 'chat-bubble-bot'
                }`}
              >
                <div>{msg.text}</div>

                {msg.suggestedEvents && msg.suggestedEvents.length > 0 && (
                  <div className="chat-suggestions">
                    {msg.suggestedEvents.map((ev) => (
                      <div key={ev.id} className="chat-event-mini">
                        <div>
                          <strong>{ev.name}</strong>
                          <div style={{ color: 'var(--text-secondary)', fontSize: '0.72rem' }}>
                            {ev.venue} · {ev.seats_available} seats
                          </div>
                        </div>
                        <span className="mono" style={{ color: 'var(--success)', fontWeight: 700 }}>
                          ₹{ev.ticket_price}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {sending && <div className="chat-bubble chat-bubble-bot">Thinking...</div>}
            <div ref={bottomRef} />
          </div>

          <div className="chat-quick-prompts">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                className="prompt-chip"
                onClick={() => void sendMessage(q)}
                disabled={sending}
              >
                {q}
              </button>
            ))}
          </div>

          <form className="chat-input-bar" onSubmit={handleSubmit}>
            <input
              className="input"
              style={{ padding: '9px 12px' }}
              type="text"
              placeholder="Ask about events or bookings..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={sending}
            />
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={sending || !input.trim()}
              aria-label="Send message"
            >
              <Send size={15} />
            </button>
          </form>
        </aside>
      )}

      <button type="button" className="chat-fab" aria-expanded={open} onClick={() => setOpen((prev) => !prev)}>
        {open ? <X size={18} /> : <Sparkles size={18} />}
        <span>{open ? 'Close help' : 'Need help?'}</span>
        {!open && <MessageSquare size={16} />}
      </button>
    </>
  );
}