import bcrypt from 'bcryptjs';
import Database from 'better-sqlite3';
import crypto from 'crypto';
import { Express } from 'express';
import fs from 'fs';
import jwt from 'jsonwebtoken';
import path from 'path';
import { createApp } from '../src/app';
import { createDatabase } from '../src/db/database';
import { getJwtSecret } from '../src/middleware/auth.middleware';
import { UserRole } from '../src/types';

export interface TestContext {
  db: Database.Database;
  app: Express;
  dbPath: string;
  cleanup: () => void;
}

interface SeedUserOptions {
  name?: string;
  email: string;
  password?: string;
  role?: UserRole;
}

const TEST_JWT_SECRET = 'test-only-secret-not-for-deployment-123456789';
const SQLITE_FILE_SUFFIXES = ['', '-wal', '-shm'];

export function createTestContext(): TestContext {
  process.env.JWT_SECRET = TEST_JWT_SECRET;

  const uniqueId = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const dbPath = path.resolve(__dirname, '..', 'data', `test-${uniqueId}.db`);
  const db = createDatabase(dbPath);
  const app = createApp(db);

  const cleanup = () => {
    db.close();

    for (const suffix of SQLITE_FILE_SUFFIXES) {
      const filePath = `${dbPath}${suffix}`;
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }
  };

  return { db, app, dbPath, cleanup };
}

export function seedUserAndToken(
  db: Database.Database,
  options: SeedUserOptions
): { userId: number; token: string } {
  const name = options.name ?? 'Test User';
  const email = options.email.toLowerCase();
  const password = options.password ?? 'Password123!';
  const role: UserRole = options.role ?? 'user';

  const passwordHash = bcrypt.hashSync(password, 8);

  const result = db
    .prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
    .run(name, email, passwordHash, role);

  const userId = Number(result.lastInsertRowid);
  const token = jwt.sign(
    { userId, email, role, tokenVersion: 0 },
    getJwtSecret(),
    { expiresIn: '24h' }
  );

  return { userId, token };
}