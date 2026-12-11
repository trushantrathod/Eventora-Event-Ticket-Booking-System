import { useCallback, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  LogOut,
  Settings,
  Shield,
  Ticket,
  X,
} from 'lucide-react';
import { ChatWidget } from './components/ChatWidget';
import { SiteFooter } from './components/SiteFooter';
import { ThemeToggle } from './components/ThemeToggle';
import { useAuth } from './context/AuthContext';
import { useTheme } from './hooks/useTheme';
import { AccountPage } from './pages/AccountPage';
import { AdminPage } from './pages/AdminPage';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { LandingPage } from './pages/LandingPage';
import { MyBookingsPage } from './pages/MyBookingsPage';

type Tab = 'dashboard' | 'bookings' | 'admin' | 'account';
type PublicView = 'landing' | 'login' | 'register';

interface ToastState {
  id: number;
  type: 'success' | 'error';
  text: string;
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
}

export default function App() {
  const { user, isAdmin, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [catalogKey, setCatalogKey] = useState(0);
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');
  const [publicView, setPublicView] = useState<PublicView>('landing');
  const [authNotice, setAuthNotice] = useState('');
  const [toast, setToast] = useState<ToastState | null>(null);

  const notify = useCallback((type: 'success' | 'error', text: string) => {
    const id = Date.now();
    setToast({ id, type, text });

    window.setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
    }, 4200);
  }, []);

  const openEvents = () => {
    setActiveTab('dashboard');
    setCatalogKey((key) => key + 1);
    window.scrollTo(0, 0);
  };

  const navigateTo = (tab: Tab) => {
    setActiveTab(tab);
    window.scrollTo(0, 0);
  };

  const handleLogout = () => {
    setActiveTab('dashboard');
    setPublicView('landing');
    setAuthNotice('');
    setToast(null);
    logout();
    window.scrollTo(0, 0);
  };

  const handlePasswordChanged = () => {
    setActiveTab('dashboard');
    setToast(null);
    setAuthNotice('Password updated. Sign in with your new password.');
    setPublicView('login');
    logout();
    window.scrollTo(0, 0);
  };

  if (!user) {
    const themeControl = <ThemeToggle theme={theme} onToggle={toggleTheme} />;

    if (publicView === 'landing') {
      return (
        <LandingPage
          themeControl={themeControl}
          onAuth={(mode) => {
            setAuthNotice('');
            setPublicView(mode);
            window.scrollTo(0, 0);
          }}
        />
      );
    }

    return (
      <>
        <AuthPage
          key={publicView}
          initialMode={publicView}
          notice={authNotice}
          themeControl={themeControl}
          onBack={() => {
            setAuthNotice('');
            setPublicView('landing');
            window.scrollTo(0, 0);
          }}
        />
        <SiteFooter />
      </>
    );
  }

  return (
    <div>
      <header className="navbar">
        <div className="navbar-inner">
          <button type="button" className="brand-logo" onClick={openEvents}>
            <span>
              eventora<span className="brand-period">.</span>
            </span>
          </button>

          <nav className="nav-links" aria-label="Primary navigation">
            <button
              type="button"
              className={`nav-btn ${activeTab === 'dashboard' ? 'active' : ''}`}
              onClick={openEvents}
            >
              <CalendarDays size={16} />
              Events
            </button>

            <button
              type="button"
              className={`nav-btn ${activeTab === 'bookings' ? 'active' : ''}`}
              onClick={() => navigateTo('bookings')}
            >
              <Ticket size={16} />
              My bookings
            </button>

            {isAdmin && (
              <button
                type="button"
                className={`nav-btn ${activeTab === 'admin' ? 'active' : ''}`}
                onClick={() => navigateTo('admin')}
              >
                <Shield size={16} />
                Manage events
              </button>
            )}
          </nav>

          <div className="nav-user flex items-center gap-3">
            <ThemeToggle theme={theme} onToggle={toggleTheme} />

            <button
              type="button"
              className={`user-chip account-nav ${activeTab === 'account' ? 'account-active' : ''}`}
              onClick={() => navigateTo('account')}
              aria-label="Account settings"
              title="Account settings"
            >
              <span className="user-avatar">{getInitials(user.name)}</span>
              <span className="user-name-text">{user.name}</span>
              {isAdmin && <span className="badge badge-admin">Admin</span>}
              <Settings size={17} />
            </button>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleLogout}
            >
              <LogOut size={15} />
              Logout
            </button>
          </div>
        </div>
      </header>

      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className={`toast ${toast.type === 'success' ? 'alert-success' : 'alert-error'}`}
        >
          <div className="toast-content">
            {toast.type === 'success' ? (
              <CheckCircle2 size={18} />
            ) : (
              <AlertCircle size={18} />
            )}
            <span>{toast.text}</span>
          </div>

          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            style={{ color: 'inherit', opacity: 0.75, display: 'flex' }}
          >
            <X size={15} />
          </button>

          <div className="toast-progress" />
        </div>
      )}

      <main className="main-container w-full">
        {activeTab === 'dashboard' && (
          <DashboardPage
            key={catalogKey}
            onNotify={notify}
            onBookings={() => navigateTo('bookings')}
          />
        )}

        {activeTab === 'bookings' && (
          <MyBookingsPage
            onNotify={notify}
            onExplore={() => setActiveTab('dashboard')}
          />
        )}

        {activeTab === 'admin' && isAdmin && <AdminPage onNotify={notify} />}

        {activeTab === 'account' && (
          <AccountPage
            onNotify={notify}
            onPasswordChanged={handlePasswordChanged}
          />
        )}
      </main>

      <SiteFooter />
      <ChatWidget />
    </div>
  );
}