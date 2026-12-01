const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const {
  ApiError,
  sendSuccess,
  validate,
  authenticate,
  authorize,
  requireServiceToken,
  createErrorHandler,
  notFoundHandler,
  createLogger,
  ROLES,
} = require('..');

/** Build a small app with one route + the shared error handlers. */
function buildApp(setupRoutes) {
  const app = express();
  app.use(express.json());
  setupRoutes(app);
  app.use(notFoundHandler);
  app.use(createErrorHandler(createLogger('test')));
  return app;
}

const tokenFor = (roles) => jwt.sign({ sub: 'u1', roles }, process.env.JWT_ACCESS_SECRET, { expiresIn: '5m' });

describe('response format', () => {
  test('sendSuccess wraps data as { success: true, data }', async () => {
    const app = buildApp((a) => a.get('/x', (req, res) => sendSuccess(res, { hello: 'world' }, 201)));
    const res = await request(app).get('/x');
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ success: true, data: { hello: 'world' } });
  });

  test('a thrown ApiError (even in an async handler) becomes { success: false, message }', async () => {
    const app = buildApp((a) =>
      a.get('/x', async () => {
        throw ApiError.conflict('Seat already booked');
      })
    );
    const res = await request(app).get('/x');
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ success: false, message: 'Seat already booked' });
  });

  test('an unexpected error becomes a 500', async () => {
    const app = buildApp((a) =>
      a.get('/x', () => {
        throw new Error('boom');
      })
    );
    const res = await request(app).get('/x');
    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
  });
});

describe('validate middleware (Zod)', () => {
  // A tiny fake schema with the same safeParse() shape as Zod,
  // so the shared package does not need Zod itself.
  const schema = {
    safeParse: (body) =>
      body && typeof body.email === 'string' && body.email.includes('@')
        ? { success: true, data: { email: body.email.toLowerCase() } }
        : { success: false, error: { issues: [{ path: ['email'], message: 'Invalid email' }] } },
  };
  const app = buildApp((a) => a.post('/x', validate(schema), (req, res) => sendSuccess(res, req.body)));

  test('invalid body returns 400 with field errors', async () => {
    const res = await request(app).post('/x').send({ email: 'nope' });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      success: false,
      message: 'Validation failed',
      errors: [{ field: 'email', message: 'Invalid email' }],
    });
  });

  test('valid body is replaced by the cleaned data', async () => {
    const res = await request(app).post('/x').send({ email: 'A@B.COM', extra: 'dropped' });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ email: 'a@b.com' });
  });
});

describe('authenticate + authorize', () => {
  const app = buildApp((a) => {
    a.get('/me', authenticate, (req, res) => sendSuccess(res, req.user));
    a.get('/admin', authenticate, authorize(ROLES.ADMIN), (req, res) => sendSuccess(res, 'ok'));
  });

  test('no token -> 401', async () => {
    const res = await request(app).get('/me');
    expect(res.status).toBe(401);
  });

  test('valid token -> req.user is set', async () => {
    const res = await request(app).get('/me').set('Authorization', `Bearer ${tokenFor(['RIDER'])}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ id: 'u1', roles: ['RIDER'] });
  });

  test('token signed with another secret -> 401', async () => {
    const forged = jwt.sign({ sub: 'u1', roles: ['ADMIN'] }, 'wrong-secret');
    const res = await request(app).get('/me').set('Authorization', `Bearer ${forged}`);
    expect(res.status).toBe(401);
  });

  test('wrong role -> 403, right role -> 200', async () => {
    const rider = await request(app).get('/admin').set('Authorization', `Bearer ${tokenFor(['RIDER'])}`);
    expect(rider.status).toBe(403);
    const admin = await request(app).get('/admin').set('Authorization', `Bearer ${tokenFor(['ADMIN'])}`);
    expect(admin.status).toBe(200);
  });
});

describe('requireServiceToken (internal routes)', () => {
  const app = buildApp((a) => a.post('/internal/x', requireServiceToken, (req, res) => sendSuccess(res, req.callerService)));

  test('missing or wrong token -> 401', async () => {
    expect((await request(app).post('/internal/x')).status).toBe(401);
    expect((await request(app).post('/internal/x').set('x-service-token', 'wrong')).status).toBe(401);
  });

  test('correct token -> allowed', async () => {
    const res = await request(app)
      .post('/internal/x')
      .set('x-service-token', process.env.INTERNAL_SERVICE_TOKEN)
      .set('x-service-name', 'ride-service');
    expect(res.status).toBe(200);
    expect(res.body.data).toBe('ride-service');
  });
});
