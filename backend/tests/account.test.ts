import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, seedUserAndToken, TestContext } from './helpers';

describe('Account settings', () => {
  let ctx: TestContext;
  let token: string;

  const original = 'Password123!';
  const replacement = 'NewPassword456!';
  const email = 'account@example.com';

  beforeEach(() => {
    ctx = createTestContext();
    token = seedUserAndToken(ctx.db, { email, password: original }).token;
  });

  afterEach(() => {
    ctx.cleanup();
  });

  const changePassword = (body: object) =>
    request(ctx.app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  const login = (password: string) =>
    request(ctx.app).post('/api/auth/login').send({ email, password });

  it('requires authentication for account changes', async () => {
    const passwordRes = await request(ctx.app)
      .post('/api/auth/change-password')
      .send({ currentPassword: original, newPassword: replacement });

    const profileRes = await request(ctx.app)
      .patch('/api/auth/me')
      .send({ name: 'Changed' });

    expect(passwordRes.status).toBe(401);
    expect(profileRes.status).toBe(401);
  });

  it('changes the password, rejects the old password and stores a hash', async () => {
    const changeRes = await changePassword({
      currentPassword: original,
      newPassword: replacement,
    });
    expect(changeRes.status).toBe(200);

    const oldLoginRes = await login(original);
    expect(oldLoginRes.status).toBe(401);

    const newLoginRes = await login(replacement);
    expect(newLoginRes.status).toBe(200);

    const row = ctx.db
      .prepare('SELECT password_hash FROM users WHERE email = ?')
      .get(email) as { password_hash: string };

    expect(row.password_hash).not.toBe(replacement);
  });

  it('rejects wrong current password without changing credentials', async () => {
    const changeRes = await changePassword({
      currentPassword: 'wrong',
      newPassword: replacement,
    });
    expect(changeRes.status).toBe(400);

    const loginRes = await login(original);
    expect(loginRes.status).toBe(200);
  });

  it('rejects malformed, short, unchanged and oversized passwords', async () => {
    const invalidPasswords = [undefined, 123, 'short', original, 'a'.repeat(73)];

    for (const newPassword of invalidPasswords) {
      const res = await changePassword({ currentPassword: original, newPassword });
      expect(res.status).toBe(400);
    }

    const loginRes = await login(original);
    expect(loginRes.status).toBe(200);
  });

  it('only updates the authenticated user profile and ignores privileged fields', async () => {
    const other = seedUserAndToken(ctx.db, { email: 'other@example.com' });

    const res = await request(ctx.app)
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Updated Name',
        role: 'admin',
        userId: other.userId,
        email: 'other@example.com',
      });

    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({
      name: 'Updated Name',
      email,
      role: 'user',
    });
    expect(res.body.user.password_hash).toBeUndefined();

    const otherUser = ctx.db
      .prepare('SELECT name FROM users WHERE id = ?')
      .get(other.userId) as { name: string };
    expect(otherUser.name).toBe('Test User');

    const loginRes = await login(original);
    expect(loginRes.body.user.name).toBe('Updated Name');
  });

  it('rejects empty or malformed names', async () => {
    const invalidNames = ['   ', 42, 'x'.repeat(101)];

    for (const name of invalidNames) {
      const res = await request(ctx.app)
        .patch('/api/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .send({ name });

      expect(res.status).toBe(400);
    }
  });
});