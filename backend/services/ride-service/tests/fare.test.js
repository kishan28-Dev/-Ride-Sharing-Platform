/**
 * Fare rule + OSRM fallback: when the routing server cannot be reached, the
 * distance is the straight-line distance x 1.3 and the route is marked ESTIMATE.
 */
const axios = require('axios');
const fareService = require('../src/services/fareService');
const { haversineKm } = require('../src/utils/geo');
const config = require('../src/config');

const hinjewadi = { lat: 18.5913, lng: 73.7389 };
const shivajinagar = { lat: 18.5308, lng: 73.8475 };

afterEach(() => jest.restoreAllMocks());

test('OSRM down (network error) -> straight line x 1.3, source ESTIMATE', async () => {
  jest.spyOn(axios, 'get').mockRejectedValue(new Error('connect ECONNREFUSED'));
  const route = await fareService.getRoute(hinjewadi, shivajinagar);
  const expected = Math.round(haversineKm(hinjewadi, shivajinagar) * config.osrm.roadFactor * 10) / 10;
  expect(config.osrm.roadFactor).toBe(1.3);
  expect(route).toMatchObject({ source: 'ESTIMATE', distanceKm: expected });
  expect(route.geometry.coordinates).toEqual([[hinjewadi.lng, hinjewadi.lat], [shivajinagar.lng, shivajinagar.lat]]);
});

test('OSRM answers "NoRoute" -> also falls back to the estimate', async () => {
  jest.spyOn(axios, 'get').mockResolvedValue({ data: { code: 'NoRoute', routes: [] } });
  expect((await fareService.getRoute(hinjewadi, shivajinagar)).source).toBe('ESTIMATE');
});

test('OSRM ok -> its road distance is used', async () => {
  jest.spyOn(axios, 'get').mockResolvedValue({ data: { code: 'Ok', routes: [{ distance: 18234, duration: 2400, geometry: { type: 'LineString', coordinates: [] } }] } });
  expect(await fareService.getRoute(hinjewadi, shivajinagar)).toMatchObject({ source: 'OSRM', distanceKm: 18.2, durationMin: 40 });
});

test('fare = 20 + km x rate per type (HATCHBACK 6, SEDAN 8, SUV 10, BIKE 4), whole rupees', () => {
  expect(config.fare.baseFare).toBe(20);
  expect(fareService.calculateFare(10, 'HATCHBACK').perSeat).toBe(80);
  expect(fareService.calculateFare(10, 'SEDAN').perSeat).toBe(100);
  expect(fareService.calculateFare(10, 'SUV').perSeat).toBe(120);
  expect(fareService.calculateFare(10, 'BIKE').perSeat).toBe(60);
  expect(() => fareService.calculateFare(10, 'TRUCK')).toThrow();
});
