import { AppError } from '../../middleware/error.middleware';

export type AuthProvider = 'local' | 'firebase';

export interface FirebaseIdentity {
  localId: string;
  email: string;
  idToken: string;
  displayName?: string;
}

const INVALID_CREDENTIAL_CODES = [
  'INVALID_PASSWORD',
  'EMAIL_NOT_FOUND',
  'INVALID_LOGIN_CREDENTIALS',
];

const EXPIRED_SESSION_CODES = [
  'INVALID_ID_TOKEN',
  'TOKEN_EXPIRED',
  'CREDENTIAL_TOO_OLD_LOGIN_AGAIN',
];

const VALIDATION_ERROR_CODES = [
  'WEAK_PASSWORD',
  'PASSWORD_DOES_NOT_MEET_REQUIREMENTS',
  'INVALID_EMAIL',
  'MISSING_PASSWORD',
];

export function authProvider(): AuthProvider {
  const defaultMode = process.env.NODE_ENV === 'test' ? 'local' : 'firebase';
  const mode = process.env.AUTH_PROVIDER || defaultMode;

  if (mode !== 'local' && mode !== 'firebase') {
    throw new Error('AUTH_PROVIDER must be local or firebase');
  }

  if (mode === 'local' && process.env.NODE_ENV === 'production') {
    throw new Error('Production requires Firebase authentication');
  }

  if (mode === 'firebase' && !process.env.FIREBASE_API_KEY?.trim()) {
    throw new Error('FIREBASE_API_KEY is required for Firebase authentication');
  }

  return mode;
}

export class FirebaseAuthClient {
  private async call(action: string, body: object): Promise<FirebaseIdentity> {
    const apiKey = process.env.FIREBASE_API_KEY?.trim();
    if (!apiKey) {
      throw new Error('FIREBASE_API_KEY is required');
    }

    const url = `https://identitytoolkit.googleapis.com/v1/accounts:${action}?key=${encodeURIComponent(apiKey)}`;
    let response: Response;

    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
        redirect: 'error',
      });
    } catch {
      throw new AppError('Authentication service unavailable. Please try again.', 503);
    }

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      const code =
        typeof data?.error?.message === 'string'
          ? data.error.message.split(' : ')[0]
          : '';

      if (code === 'EMAIL_EXISTS') {
        throw new AppError('An account with this email already exists', 409);
      }

      if (INVALID_CREDENTIAL_CODES.includes(code)) {
        throw new AppError('Invalid email or password.', 401);
      }

      if (code === 'USER_DISABLED') {
        throw new AppError('Your account has been disabled. Please contact support.', 403);
      }

      if (EXPIRED_SESSION_CODES.includes(code)) {
        throw new AppError('Your session has expired. Please sign in again.', 401);
      }

      if (VALIDATION_ERROR_CODES.includes(code)) {
        throw new AppError('Email or password does not meet authentication requirements', 400);
      }

      if (response.status === 429 || code === 'TOO_MANY_ATTEMPTS_TRY_LATER') {
        throw new AppError('Too many attempts. Please try again later.', 429);
      }

      throw new AppError('Authentication service unavailable. Please try again.', 503);
    }

    const isValidResponse =
      data &&
      typeof data.localId === 'string' &&
      Boolean(data.localId) &&
      typeof data.email === 'string' &&
      typeof data.idToken === 'string' &&
      Boolean(data.idToken);

    if (!isValidResponse) {
      throw new AppError('Invalid authentication service response', 503);
    }

    return data as FirebaseIdentity;
  }

  register(email: string, password: string): Promise<FirebaseIdentity> {
    return this.call('signUp', {
      email,
      password,
      returnSecureToken: true,
    });
  }

  async login(
    email: string,
    password: string,
    credentialError = 'Invalid email or password.'
  ): Promise<FirebaseIdentity> {
    try {
      return await this.call('signInWithPassword', {
        email,
        password,
        returnSecureToken: true,
      });
    } catch (error) {
      if (
        error instanceof AppError &&
        error.statusCode === 401 &&
        error.message === 'Invalid credentials or session. Please sign in again.'
      ) {
        throw new AppError(credentialError, 401);
      }

      throw error;
    }
  }

  changePassword(idToken: string, password: string): Promise<FirebaseIdentity> {
    return this.call('update', {
      idToken,
      password,
      returnSecureToken: true,
    });
  }
}

export function firebaseRole(uid: string): 'admin' | 'user' {
  return process.env.FIREBASE_ADMIN_UID?.trim() === uid ? 'admin' : 'user';
}