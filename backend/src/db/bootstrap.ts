import bcrypt from 'bcryptjs';
import Database from 'better-sqlite3';

export function provisionAdministrator(db: Database.Database): void {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (Boolean(email) !== Boolean(password)) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be supplied together');
  }

  if (!email || !password) {
    return;
  }

  const isInvalidEmail = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254;
  const isInvalidPassword =
    password.length < 12 ||
    Buffer.byteLength(password, 'utf8') > 72 ||
    ['Admin@123', 'User@123'].includes(password);

  if (isInvalidEmail || isInvalidPassword) {
    throw new Error('Provide a valid admin email and a unique password of 12–72 UTF-8 bytes');
  }

  const hash = bcrypt.hashSync(password, 12);

  db.transaction(() => {
    const existing = db
      .prepare('SELECT role, firebase_uid FROM users WHERE email = ?')
      .get(email) as { role: string; firebase_uid: string | null } | undefined;

    if (existing) {
      if (existing.role !== 'admin' || existing.firebase_uid) {
        throw new Error('ADMIN_EMAIL is already registered to a non-admin account');
      }

      return;
    }

    db.prepare(
      "INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,'admin')"
    ).run('Eventora Admin', email, hash);
  }).immediate();
}