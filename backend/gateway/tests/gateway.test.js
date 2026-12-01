const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');

/**
 * We start a tiny fake "user-service" that echoes back what it received,
 * so we can check the gateway forwards paths, headers and bodies correctly.
 */
let fakeUserService;
let app;

const validToken = () => jwt.sign({ sub: 'user123', roles: ['RIDER'] }, process.env.JWT_ACCESS_SECRET, { expiresIn: '5m' });

beforeAll(async () => {
  const fake = express();
  fake.use(express.json());
  fake.all('/{*any}', (req, res) => {
    res.json({ success: true, data: { path: req.originalUrl, method: req.method, body: req.body, auth: req.headers.authorization || null } });
  });

  await new Promise((resolve) => {
    fakeUserService = fake.listen(0, '127.0.0.1', resolve);
  });
  process.env.USER_SERVICE_URL = `http://127.0.0.1:${fakeUserService.address().port}`;

  // Require the gateway AFTER setting the URL (the registry reads env on load)
  app = require('../app');
});

afterAll(() => new Promise((resolve) => fakeUserService.close(resolve)));

describe('gateway', () => {
  test('GET /health returns gateway UP', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, data: { service: 'gateway', status: 'UP' } });
  });

  test('GET /health/services reports each service UP or DOWN', async () => {
    const res = await request(app).get('/health/services');
    expect(res.status).toBe(200);
    const byName = Object.fromEntries(res.body.data.services.map((s) => [s.name, s.status]));
    expect(byName['user-service']).toBe('UP');
    expect(byName['vehicle-service']).toBe('DOWN');
  });

  test('protected route without a token returns 401', async () => {
    const res = await request(app).get('/api/users/me');
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ success: false, message: 'Login required: missing access token' });
  });

  test('protected route with an invalid token returns 401', async () => {
    const res = await request(app).get('/api/users/me').set('Authorization', 'Bearer not-a-real-token');
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid access token');
  });

  test('protected route with an expired token returns 401', async () => {
    const expired = jwt.sign({ sub: 'u1', roles: [] }, process.env.JWT_ACCESS_SECRET, { expiresIn: -10 });
    const res = await request(app).get('/api/users/me').set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Access token expired');
  });

  test('valid token: request is forwarded with the same path and Authorization header', async () => {
    const token = validToken();
    const res = await request(app).get('/api/users/me?x=1').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ path: '/api/users/me?x=1', method: 'GET', auth: `Bearer ${token}` });
  });

  test('public auth route works without a token and the JSON body is forwarded', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'a@b.com', password: 'secret' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ path: '/api/auth/login', method: 'POST', body: { email: 'a@b.com', password: 'secret' } });
  });

  test('a service that is down returns 503 in the standard error format', async () => {
    const res = await request(app).get('/api/vehicles').set('Authorization', `Bearer ${validToken()}`);
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ success: false, message: 'vehicle-service is unavailable, please try again later' });
  });

  test('internal routes are never forwarded', async () => {
    const res = await request(app).post('/internal/quota/consume').set('Authorization', `Bearer ${validToken()}`);
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  test('unknown /api route with a valid token returns 404', async () => {
    const res = await request(app).get('/api/unknown').set('Authorization', `Bearer ${validToken()}`);
    expect(res.status).toBe(404);
    expect(res.body.message).toBe('Route not found: GET /api/unknown');
  });

  test('admin dashboard: admin only; a stopped service is listed as unavailable, the rest still works', async () => {
    const rider = await request(app).get('/api/admin/dashboard').set('Authorization', `Bearer ${validToken()}`);
    expect(rider.status).toBe(403);

    const adminToken = jwt.sign({ sub: 'admin1', roles: ['ADMIN'] }, process.env.JWT_ACCESS_SECRET, { expiresIn: '5m' });
    const res = await request(app).get('/api/admin/dashboard').set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.unavailable).toEqual(expect.arrayContaining(['vehicle-service', 'ride-service', 'subscription-service', 'incident-service']));
    expect(res.body.data.unavailable).not.toContain('user-service'); // the fake user-service answered
    expect(res.body.data.cards).toHaveProperty('ridesToday', null);
    expect(res.body.data.charts.ridesPerDay).toEqual([]);
  });

  test('gateway has its own Swagger spec', async () => {
    const res = await request(app).get('/docs/gateway.json');
    expect(res.body.paths['/api/admin/dashboard']).toBeDefined();
  });

  test('docs for a stopped service return 503', async () => {
    const res = await request(app).get('/docs/vehicles.json');
    expect(res.status).toBe(503);
  });
});
