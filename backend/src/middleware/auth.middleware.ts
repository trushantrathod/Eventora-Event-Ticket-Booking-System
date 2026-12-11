import { NextFunction, Request, Response, RequestHandler } from 'express';
import Database from 'better-sqlite3';
import jwt from 'jsonwebtoken';
import { UserRole } from '../types';
import { authProvider, firebaseRole } from '../modules/auth/auth-provider';
import { AppError } from './error.middleware';

interface AuthUserRow {
  id: number;
  email: string;
  role: UserRole;
  token_version: number;
  firebase_uid: string | null;
}

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  const isInvalidSecret =
    !secret ||
    Buffer.byteLength(secret, 'utf8') < 32 ||
    (process.env.NODE_ENV === 'production' &&
      /eventora.*(?:dev|secret)|change.me|replace.me|test.only/i.test(secret));

  if (isInvalidSecret) {
    throw new Error('JWT_SECRET must be a strong, unique secret of at least 32 bytes');
  }

  return secret;
}

export function authenticate(db: Database.Database): RequestHandler {
  const findUser = db.prepare(
    'SELECT id, email, role, token_version, firebase_uid FROM users WHERE id = ?'
  );

  return (req, _res, next) => {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (!token) {
      return next(new AppError('Authentication token is required', 401));
    }

    let decoded: jwt.JwtPayload;

    try {
      const payload = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });

      if (
        typeof payload !== 'object' ||
        !Number.isSafeInteger(payload.userId) ||
        payload.userId <= 0 ||
        !Number.isSafeInteger(payload.tokenVersion) ||
        typeof payload.exp !== 'number'
      ) {
        throw new Error('Invalid claims');
      }

      decoded = payload;
    } catch {
      return next(new AppError('Invalid or expired authentication token', 401));
    }

    try {
      const user = findUser.get(decoded.userId) as AuthUserRow | undefined;

      if (!user || user.token_version !== decoded.tokenVersion) {
        return next(new AppError('Session expired. Please sign in again.', 401));
      }

      const isFirebaseAuth = authProvider() === 'firebase';
      if (isFirebaseAuth !== Boolean(user.firebase_uid)) {
        return next(new AppError('Session expired. Please sign in again.', 401));
      }

      req.user = {
        userId: user.id,
        email: user.email,
        role: user.firebase_uid ? firebaseRole(user.firebase_uid) : user.role,
      };

      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (req.user?.role !== 'admin') {
    return next(new AppError('Admin access required', 403));
  }

  next();
}