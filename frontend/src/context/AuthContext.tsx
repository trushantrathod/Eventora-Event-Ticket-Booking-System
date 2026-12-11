import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { api } from '../api/client';
import type { AuthResponse, User } from '../api/client';

interface AuthContextValue {
  user: User | null;
  token: string | null;
  isAdmin: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  updateProfile: (name: string) => Promise<void>;
}

interface StoredSession {
  token: string | null;
  user: User | null;
}

interface AuthProviderProps {
  children: ReactNode;
}

const STORAGE_KEY = 'eventora_auth_session';

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function loadStoredSession(): StoredSession {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { token: null, user: null };
    }

    const parsed = JSON.parse(raw) as AuthResponse;

    if (parsed.token && parsed.user) {
      return { token: parsed.token, user: parsed.user };
    }
  } catch {
    localStorage.removeItem(STORAGE_KEY);
  }

  return { token: null, user: null };
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [session, setSession] = useState<StoredSession>(loadStoredSession);
  const { token, user } = session;

  const sessionToken = useRef(token);

  const persistSession = (nextSession: AuthResponse) => {
    sessionToken.current = nextSession.token;

    setSession({
      token: nextSession.token,
      user: nextSession.user,
    });

    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextSession));
  };

  const login = async (email: string, password: string) => {
    const nextSession = await api.login({ email, password });
    persistSession(nextSession);
  };

  const register = async (name: string, email: string, password: string) => {
    const nextSession = await api.register({ name, email, password });
    persistSession(nextSession);
  };

  const updateProfile = async (name: string) => {
    if (!token) {
      throw new Error('Please sign in again');
    }

    const { user: updatedUser } = await api.updateProfile(token, name);

    if (sessionToken.current !== token) {
      return;
    }

    persistSession({ token, user: updatedUser });
  };

  const logout = () => {
    sessionToken.current = null;
    setSession({ token: null, user: null });
    localStorage.removeItem(STORAGE_KEY);
  };

  useEffect(() => {
    const handleSessionExpired = (event: Event) => {
      const expiredToken = (event as CustomEvent<string>).detail;

      if (expiredToken !== sessionToken.current) {
        return;
      }

      sessionToken.current = null;
      setSession({ token: null, user: null });
      localStorage.removeItem(STORAGE_KEY);
    };

    window.addEventListener('eventora:session-expired', handleSessionExpired);

    return () => {
      window.removeEventListener('eventora:session-expired', handleSessionExpired);
    };
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAdmin: user?.role === 'admin',
        login,
        register,
        logout,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);

  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }

  return ctx;
}