import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, TestContext } from './helpers';

describe('Auth API (/api/auth)', () => {
  let ctx: TestContext;

  beforeEach(() => {
    ctx = createTestContext();
  });

  afterEach(() => {
    ctx.cleanup();
  });

  const register = (body: object) =>
    request(ctx.app).post('/api/auth/register').send(body);

  const login = (body: object) =>
    request(ctx.app).post('/api/auth/login').send(body);

  describe('POST /api/auth/register', () => {
    it('registers a new user and returns a JWT token without exposing password', async () => {
      const res = await register({
        name: 'Aarav Sharma',
        email: 'Aarav@Example.com',
        password: 'securePassword123',
      });

      expect(res.status).toBe(201);
      expect(res.body.token).toBeTypeOf('string');
      expect(res.body.user).toMatchObject({
        name: 'Aarav Sharma',
        email: 'aarav@example.com',
        role: 'user',
      });
      expect(res.body.user.password_hash).toBeUndefined();
      expect(res.body.user.password).toBeUndefined();
    });

      it('returns a clear error when the name is too long', async () => {
        const res = await register({
          name: 'A'.repeat(101),
          email: 'test@example.com',
          password: 'password123',
        });

        expect(res.status).toBe(400);
        expect(res.body.error).toBe(
          'Please enter a name between 1 and 100 characters.'
        );
      });

      it('returns a clear error when the email is too long', async () => {
      const res = await register({
        name: 'Test User',
        email: 'a'.repeat(250) + '@example.com',
        password: 'password123',
      });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe(
        'Please enter a valid email address.'
      );
    });

    it('rejects duplicate email registration with 409', async () => {
      await register({
        name: 'User One',
        email: 'dup@example.com',
        password: 'password123',
      });

      const res = await register({
        name: 'User Two',
        email: 'DUP@example.com',
        password: 'password456',
      });

      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/already exists/i);
    });

    it('rejects invalid email or short password with 400', async () => {
      const badEmailRes = await register({
        name: 'Test',
        email: 'not-an-email',
        password: 'password123',
      });
      expect(badEmailRes.status).toBe(400);

      const shortPassRes = await register({
        name: 'Test',
        email: 'valid@example.com',
        password: '123',
      });
      expect(shortPassRes.status).toBe(400);
    });

    it('always assigns the standard user role even if admin is passed in body', async () => {
      const res = await register({
        name: 'Sneaky User',
        email: 'sneaky@example.com',
        password: 'password123',
        role: 'admin',
      });

      expect(res.status).toBe(201);
      expect(res.body.user.role).toBe('user');
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      await register({
        name: 'Priya Nair',
        email: 'priya@example.com',
        password: 'mySecretPassword',
      });
    });

    it('logs in with valid credentials and returns a JWT token', async () => {
      const res = await login({
        email: 'PRIYA@example.com',
        password: 'mySecretPassword',
      });

      expect(res.status).toBe(200);
      expect(res.body.token).toBeTypeOf('string');
      expect(res.body.user).toMatchObject({
        name: 'Priya Nair',
        email: 'priya@example.com',
        role: 'user',
      });
    });

    it('rejects invalid password with 401', async () => {
      const res = await login({
        email: 'priya@example.com',
        password: 'wrongPassword',
      });

      expect(res.status).toBe(401);
      expect(res.body.error).toMatch(/invalid/i);
    });

    it('rejects unknown email with 401', async () => {
      const res = await login({
        email: 'ghost@example.com',
        password: 'mySecretPassword',
      });

      expect(res.status).toBe(401);
    });

    it('rejects missing credentials with 400', async () => {
      const res = await login({
        email: 'priya@example.com',
      });

      expect(res.status).toBe(400);
    });
  });
});