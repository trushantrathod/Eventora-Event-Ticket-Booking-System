import bcrypt from 'bcryptjs';
import Database from 'better-sqlite3';
import jwt from 'jsonwebtoken';
import { getJwtSecret } from '../../middleware/auth.middleware';
import { AppError } from '../../middleware/error.middleware';
import { PublicUser, User } from '../../types';
import {
  authProvider,
  FirebaseAuthClient,
  FirebaseIdentity,
  firebaseRole,
} from './auth-provider';

interface RegisterInput {
  name?: string;
  email?: string;
  password?: string;
}

interface LoginInput {
  email?: string;
  password?: string;
}

interface AuthResult {
  token: string;
  user: PublicUser;
}

const DUMMY_HASH = bcrypt.hashSync('unused-dummy-password', 10);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_NAME_LENGTH = 100;
const MAX_EMAIL_LENGTH = 254;

export class AuthService {
  private readonly firebase = new FirebaseAuthClient();

  constructor(private readonly db: Database.Database) {}

  public async register(input: RegisterInput): Promise<AuthResult> {
    if (
      !input ||
      typeof input.name !== 'string' ||
      typeof input.email !== 'string' ||
      typeof input.password !== 'string'
    ) {
      throw new AppError('Name, email, and password are required.', 400);
    }

    const name = input.name.trim();
    const email = input.email.trim().toLowerCase();
    const password = input.password;

    if (!name || !email || !password) {
      throw new AppError('Name, email, and password are required.', 400);
    }

    if (name.length > MAX_NAME_LENGTH) {
      throw new AppError(
        'Please enter a name between 1 and 100 characters.',
        400
      );
    }

    if (email.length > MAX_EMAIL_LENGTH || !EMAIL_REGEX.test(email)) {
      throw new AppError('Please enter a valid email address.', 400);
    }

    this.validatePassword(password);

    const existing = this.db
      .prepare('SELECT id FROM users WHERE email = ?')
      .get(email) as { id: number } | undefined;

    if (existing) {
      throw new AppError('An account with this email already exists.', 409);
    }

    if (authProvider() === 'firebase') {
      const identity = await this.firebase.register(email, password);
      return this.firebaseSession(identity, name);
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const insertResult = this.db
      .transaction(() => {
        const existingUser = this.db
          .prepare('SELECT id FROM users WHERE email = ?')
          .get(email);

        if (existingUser) {
          throw new AppError('An account with this email already exists.', 409);
        }

        return this.db
          .prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
          .run(name, email, passwordHash, 'user');
      })
      .immediate();

    const createdUser = this.db
      .prepare('SELECT id, name, email, role, created_at FROM users WHERE id = ?')
      .get(Number(insertResult.lastInsertRowid)) as PublicUser;

    return {
      token: this.signToken(createdUser, 0),
      user: createdUser,
    };
  }

  public async login(input: LoginInput): Promise<AuthResult> {
    if (!input || typeof input.email !== 'string' || typeof input.password !== 'string') {
      throw new AppError('Email and password are required.', 400);
    }

    const email = input.email.trim().toLowerCase();
    const password = input.password;

    if (!email || email.length > MAX_EMAIL_LENGTH || !password) {
      throw new AppError('Email and password are required.', 400);
    }

    if (Buffer.byteLength(password, 'utf8') > 72) {
      throw new AppError('Invalid email or password.', 401);
    }

    if (authProvider() === 'firebase') {
      const identity = await this.firebase.login(email, password);
      return this.firebaseSession(identity);
    }

    const user = this.db
      .prepare('SELECT * FROM users WHERE email = ? AND firebase_uid IS NULL')
      .get(email) as (User & { token_version: number }) | undefined;

    const valid = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);

    if (!user || !valid) {
      throw new AppError('Invalid email or password.', 401);
    }

    const publicUser: PublicUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      created_at: user.created_at,
    };

    return {
      token: this.signToken(publicUser, user.token_version),
      user: publicUser,
    };
  }

  public updateProfile(userId: number, name: unknown): PublicUser {
    if (typeof name !== 'string' || !name.trim() || name.trim().length > MAX_NAME_LENGTH) {
      throw new AppError('Please enter a name between 1 and 100 characters.', 400);
    }

    const result = this.db
      .prepare('UPDATE users SET name = ? WHERE id = ?')
      .run(name.trim(), userId);

    if (result.changes !== 1) {
      throw new AppError('Your account could not be found.', 404);
    }

    return this.db
      .prepare('SELECT id, name, email, role, created_at FROM users WHERE id = ?')
      .get(userId) as PublicUser;
  }

  public async changePassword(
    userId: number,
    currentPassword: unknown,
    newPassword: unknown
  ): Promise<void> {
    if (typeof currentPassword !== 'string' || !currentPassword) {
      throw new AppError('Please enter your current password.', 400);
    }

    if (typeof newPassword !== 'string' || !newPassword) {
      throw new AppError('Please enter your new password.', 400);
    }

    if (Buffer.byteLength(currentPassword, 'utf8') > 72) {
      throw new AppError('Your current password is incorrect.', 400);
    }

    this.validatePassword(newPassword, 'Your new password');

    const user = this.db
      .prepare('SELECT password_hash, email, firebase_uid FROM users WHERE id = ?')
      .get(userId) as
      | { password_hash: string; email: string; firebase_uid: string | null }
      | undefined;

    if (!user) {
      throw new AppError('Your account could not be found.', 404);
    }

    if (authProvider() === 'firebase') {
      if (!user.firebase_uid) {
        throw new AppError(
          'Your account is not linked to Firebase. Please contact support.',
          403
        );
      }

      const identity = await this.verifyCurrentFirebasePassword(user.email, currentPassword);

      if (identity.localId !== user.firebase_uid) {
        throw new AppError('Unable to verify your account. Please sign in again.', 403);
      }

      if (currentPassword === newPassword) {
        throw new AppError(
          'Your new password must be different from your current password.',
          400
        );
      }

      this.db
        .prepare('UPDATE users SET token_version = token_version + 1 WHERE id = ?')
        .run(userId);

      const updated = await this.firebase.changePassword(identity.idToken, newPassword);

      if (updated.localId !== user.firebase_uid) {
        throw new AppError('Unable to verify your account. Please sign in again.', 403);
      }

      this.db
        .prepare('UPDATE users SET token_version = token_version + 1 WHERE id = ?')
        .run(userId);

      return;
    }

    const currentPasswordValid = await bcrypt.compare(currentPassword, user.password_hash);
    if (!currentPasswordValid) {
      throw new AppError('Your current password is incorrect.', 400);
    }

    const samePassword = await bcrypt.compare(newPassword, user.password_hash);
    if (samePassword) {
      throw new AppError(
        'Your new password must be different from your current password.',
        400
      );
    }

    const hash = await bcrypt.hash(newPassword, 10);

    const result = this.db
      .prepare(
        'UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ? AND password_hash = ?'
      )
      .run(hash, userId, user.password_hash);

    if (result.changes !== 1) {
      throw new AppError('Your password has already changed. Please try again.', 409);
    }
  }

  private validatePassword(password: string, label = 'Your password'): void {
    if (password.length < 8) {
      throw new AppError(`${label} must contain at least 8 characters.`, 400);
    }

    if (Buffer.byteLength(password, 'utf8') > 72) {
      throw new AppError(
        `${label} is too long. Please choose a shorter password.`,
        400
      );
    }
  }

  private async verifyCurrentFirebasePassword(
    email: string,
    password: string
  ): Promise<FirebaseIdentity> {
    try {
      return await this.firebase.login(email, password);
    } catch (error) {
      if (error instanceof AppError && error.statusCode === 401) {
        if (error.message === 'Invalid email or password.') {
          throw new AppError('Your current password is incorrect.', 400);
        }

        if (error.message === 'Invalid credentials or session. Please sign in again.') {
          throw new AppError(
            'Unable to verify your current password. Please check it and try again.',
            401
          );
        }
      }

      throw error;
    }
  }

  private firebaseSession(identity: FirebaseIdentity, requestedName?: string): AuthResult {
    const email = identity.email.trim().toLowerCase();
    const uid = identity.localId;
    const role = firebaseRole(uid);

    const row = this.db
      .transaction(() => {
        let existing = this.db
          .prepare('SELECT id FROM users WHERE firebase_uid = ?')
          .get(uid) as { id: number } | undefined;

        const sameEmail = this.db
          .prepare('SELECT id FROM users WHERE email = ?')
          .get(email) as { id: number } | undefined;

        if (sameEmail && sameEmail.id !== existing?.id) {
          throw new AppError(
            'This email belongs to an existing Eventora account. Please contact support.',
            409
          );
        }

        if (!existing) {
          const fallbackName =
            requestedName || identity.displayName || email.split('@')[0] || 'Member';
          const name = fallbackName.trim().slice(0, MAX_NAME_LENGTH) || 'Member';

          const result = this.db
            .prepare(
              'INSERT INTO users (name, email, password_hash, role, firebase_uid) VALUES (?, ?, ?, ?, ?)'
            )
            .run(name, email, 'FIREBASE_MANAGED', role, uid);

          existing = { id: Number(result.lastInsertRowid) };
        } else {
          this.db
            .prepare('UPDATE users SET email = ?, role = ? WHERE id = ?')
            .run(email, role, existing.id);
        }

        return this.db
          .prepare(
            'SELECT id, name, email, role, created_at, token_version FROM users WHERE id = ?'
          )
          .get(existing.id) as PublicUser & { token_version: number };
      })
      .immediate();

    const { token_version, ...user } = row;

    return {
      user,
      token: this.signToken(user, token_version),
    };
  }

  private signToken(user: PublicUser, tokenVersion: number): string {
    return jwt.sign(
      {
        userId: user.id,
        email: user.email,
        role: user.role,
        tokenVersion,
      },
      getJwtSecret(),
      {
        expiresIn: authProvider() === 'firebase' ? '1h' : '24h',
        algorithm: 'HS256',
      }
    );
  }
}