const request = require('supertest');
const memoryDb = require('@rs/shared/testing/memoryDb');
const app = require('../app');

describe('user-service health and basics', () => {
  test('GET /health returns 503 when the database is not connected', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/database/i);
  });

  describe('with an in-memory database', () => {
    beforeAll(memoryDb.start);
    afterAll(memoryDb.stop);

    test('GET /health returns 200 and status UP', async () => {
      const res = await request(app).get('/health');
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        success: true,
        data: { service: 'user-service', status: 'UP', db: 'connected' },
      });
    });
  });

  test('unknown route returns 404 in the standard error format', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ success: false, message: 'Route not found: GET /api/does-not-exist' });
  });

  test('invalid JSON body returns 400 in the standard error format', async () => {
    const res = await request(app).post('/api/anything').set('Content-Type', 'application/json').send('{bad json');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ success: false, message: 'Invalid JSON body' });
  });

  test('Swagger spec is served at /api-docs.json', async () => {
    const res = await request(app).get('/api-docs.json');
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.0.3');
    expect(res.body.paths['/health']).toBeDefined();
  });
});
