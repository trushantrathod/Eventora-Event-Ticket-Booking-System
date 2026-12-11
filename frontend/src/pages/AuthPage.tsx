import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User as UserIcon,
} from 'lucide-react';
import { EventPoster } from '../components/EventPoster';
import { useAuth } from '../context/AuthContext';

interface AuthPageProps {
  themeControl: ReactNode;
  initialMode?: 'login' | 'register';
  onBack: () => void;
  notice?: string;
}

export function AuthPage({
  themeControl,
  initialMode = 'login',
  onBack,
  notice,
}: AuthPageProps) {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const switchMode = (nextMode: 'login' | 'register') => {
    setMode(nextMode);
    setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register(name, email, password);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-shell">
      <section className="auth-hero">
        <div className="auth-brand">
          eventora<span>.</span>
        </div>

        <div className="market-auth-photo" aria-hidden="true">
          <EventPoster category="concert" wide />
        </div>

        <div className="auth-hero-copy">
          <h1>Your tickets to live events.</h1>
          <p>
            Discover upcoming events, reserve tickets and manage your bookings in one place.
          </p>
        </div>
      </section>

      <section className="auth-card w-full">
        <div className="auth-theme-row auth-top-actions">
          <button className="btn btn-ghost" onClick={onBack}>
            <ArrowLeft size={17} /> Back to Eventora
          </button>
          {themeControl}
        </div>

        <div className="auth-card-header">
          <h2>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
          <p>
            {mode === 'login'
              ? 'Sign in to discover events and manage your bookings.'
              : 'Create an account to browse events and reserve tickets.'}
          </p>
        </div>

        <div className="auth-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={`auth-tab ${mode === 'login' ? 'active' : ''}`}
            onClick={() => switchMode('login')}
          >
            Sign In
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            className={`auth-tab ${mode === 'register' ? 'active' : ''}`}
            onClick={() => switchMode('register')}
          >
            Create Account
          </button>
        </div>

        {notice && (
          <div className="alert alert-success" role="status">
            {notice}
          </div>
        )}

        {error && (
          <div className="alert alert-error">
            <AlertCircle size={17} />
            <span>{error}</span>
          </div>
        )}

        <form className="auth-form flex flex-col gap-5" onSubmit={handleSubmit}>
          {mode === 'register' && (
            <div className="field">
              <label htmlFor="auth-name">Full Name</label>
              <div className="input-wrap">
                <span className="input-icon-left">
                  <UserIcon size={16} />
                </span>
                <input
                  id="auth-name"
                  className="input input-has-left"
                  type="text"
                  placeholder="Aarav Mehta"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
            </div>
          )}

          <div className="field">
            <label htmlFor="auth-email">Email Address</label>
            <div className="input-wrap">
              <span className="input-icon-left">
                <Mail size={16} />
              </span>
              <input
                id="auth-email"
                className="input input-has-left"
                type="email"
                placeholder="you@eventora.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="auth-password">Password</label>
            <div className="input-wrap">
              <span className="input-icon-left">
                <Lock size={16} />
              </span>
              <input
                id="auth-password"
                className="input input-has-left input-has-right"
                type={showPassword ? 'text' : 'password'}
                placeholder={
                  mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={mode === 'register' ? 8 : 6}
                required
              />
              <button
                type="button"
                className="input-icon-right"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <button className="btn btn-primary btn-full" type="submit" disabled={loading}>
            <span>
              {loading
                ? 'Authenticating...'
                : mode === 'login'
                  ? 'Sign In to Eventora'
                  : 'Create Free Account'}
            </span>
            {!loading && <ArrowRight size={16} />}
          </button>
        </form>
      </section>
    </div>
  );
}