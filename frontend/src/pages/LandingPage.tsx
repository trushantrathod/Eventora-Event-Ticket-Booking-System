import type { ReactNode } from 'react';
import {
  ArrowRight,
  CalendarDays,
  Mic,
  Music,
  Palette,
  Search,
  Theater,
  Ticket,
  Trophy,
  Users,
} from 'lucide-react';
import { EventPoster } from '../components/EventPoster';
import { SiteFooter } from '../components/SiteFooter';

interface LandingPageProps {
  themeControl: ReactNode;
  onAuth: (mode: 'login' | 'register') => void;
}

const categories = [
  { key: 'concert', name: 'Concerts', Icon: Music },
  { key: 'comedy', name: 'Comedy shows', Icon: Mic },
  { key: 'sports', name: 'Sports', Icon: Trophy },
  { key: 'theatre', name: 'Theatre', Icon: Theater },
  { key: 'conference', name: 'Conferences', Icon: Users },
  { key: 'workshop', name: 'Workshops', Icon: Palette },
];

const steps = [
  {
    Icon: Search,
    title: 'Discover events',
    text: 'Find events by name, venue, category, date and price.',
  },
  {
    Icon: Ticket,
    title: 'Reserve tickets',
    text: 'Select your quantity and confirm your reservation.',
  },
  {
    Icon: CalendarDays,
    title: 'Manage bookings',
    text: 'View confirmed tickets and cancel eligible bookings before the event.',
  },
];

export function LandingPage({ themeControl, onAuth }: LandingPageProps) {
  return (
    <div className="landing-shell">
      <header className="navbar">
        <div className="navbar-inner landing-nav">
          <a className="brand-logo" href="#top">
            eventora<span className="brand-period">.</span>
          </a>

          <nav className="landing-links" aria-label="Public navigation">
            <a href="#experiences">Events</a>
            <a href="#how-it-works">How it works</a>
          </nav>

          <div className="landing-actions">
            {themeControl}
            <button className="btn btn-secondary" onClick={() => onAuth('login')}>
              Sign in
            </button>
            <button
              className="btn btn-primary landing-register"
              onClick={() => onAuth('register')}
            >
              Create account
            </button>
          </div>
        </div>
      </header>

      <main className="landing-main market-landing" id="top">
        <section className="market-public-banner">
          <EventPoster category="concert" wide />
          <div className="market-public-copy">
            <span className="market-feature-label">EVENT TICKET BOOKING</span>
            <h1>Book tickets to live events.</h1>
            <p>
              Explore concerts, comedy shows, sports, theatre and more. Reserve your tickets and
              manage all your bookings with Eventora.
            </p>
            <button className="btn btn-primary" onClick={() => onAuth('login')}>
              Browse events <ArrowRight size={18} />
            </button>
          </div>
        </section>

        <section id="experiences" className="market-landing-section">
          <div className="market-section-heading">
            <h2>Explore events by category</h2>
            <p>Sign in to see upcoming events, prices and ticket availability.</p>
          </div>

          <div className="market-category-grid">
            {categories.map(({ key, name, Icon }) => (
              <button
                className="market-category-card"
                key={key}
                onClick={() => onAuth('login')}
              >
                <EventPoster category={key} />
                <span>
                  <Icon size={17} />
                  {name}
                  <ArrowRight size={16} />
                </span>
              </button>
            ))}
          </div>
        </section>

        <section id="how-it-works" className="market-landing-section">
          <div className="market-section-heading">
            <h2>How Eventora works</h2>
            <p>From finding an event to managing your tickets.</p>
          </div>

          <div className="market-steps">
            {steps.map(({ Icon, title, text }, index) => (
              <article key={title}>
                <div className="market-step-icon">
                  <Icon size={25} />
                  <span>0{index + 1}</span>
                </div>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="market-join">
          <div>
            <h2>Ready to book your next event?</h2>
            <p>Create your free Eventora account to get started.</p>
          </div>
          <button className="btn btn-primary" onClick={() => onAuth('register')}>
            Create account <ArrowRight size={17} />
          </button>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}