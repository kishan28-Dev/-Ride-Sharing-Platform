/**
 * Route distance (OSRM) and fare calculation.
 *
 *   fare per seat = baseFare + distanceKm x perKmRate[vehicleType]   (rounded to the rupee)
 *   rider pays    = fare per seat x seats - plan discount %
 *
 * OSRM is a free open-source routing engine on OpenStreetMap data.
 * If it cannot be reached we estimate: straight-line distance x 1.3.
 */
const axios = require('axios');
const config = require('../config');
const { haversineKm, round1 } = require('../utils/geo');
const logger = require('../utils/logger');

/** Road route between two { lat, lng } points. */
async function getRoute(pickup, drop) {
  const coords = `${pickup.lng},${pickup.lat};${drop.lng},${drop.lat}`;
  const url = `${config.osrm.baseUrl}/route/v1/driving/${coords}`;
  try {
    const { data } = await axios.get(url, {
      params: { overview: 'simplified', geometries: 'geojson' },
      timeout: config.osrm.timeoutMs,
      headers: { 'User-Agent': 'RideShare-student-project/1.0' },
    });
    if (data.code !== 'Ok' || !data.routes?.length) throw new Error(`OSRM answered ${data.code}`);
    const route = data.routes[0];
    return {
      distanceKm: round1(route.distance / 1000),
      durationMin: Math.round(route.duration / 60),
      source: 'OSRM',
      geometry: route.geometry, // { type: 'LineString', coordinates: [[lng, lat], ...] }
    };
  } catch (err) {
    logger.warn(`OSRM unavailable (${err.message}), using straight-line estimate`);
    const distanceKm = round1(haversineKm(pickup, drop) * config.osrm.roadFactor);
    return {
      distanceKm,
      durationMin: Math.round((distanceKm / 30) * 60), // assume 30 km/h city traffic
      source: 'ESTIMATE',
      geometry: { type: 'LineString', coordinates: [[pickup.lng, pickup.lat], [drop.lng, drop.lat]] },
    };
  }
}

/** Fare per seat (pure function - easy to test). */
function calculateFare(distanceKm, vehicleType) {
  const perKmRate = config.fare.perKmRate[vehicleType];
  if (perKmRate === undefined) throw new Error(`No per-km rate for vehicle type ${vehicleType}`);
  const perSeat = Math.round(config.fare.baseFare + distanceKm * perKmRate);
  return { baseFare: config.fare.baseFare, perKmRate, distanceKm, perSeat };
}

/** What a rider pays for `seats` seats with their plan discount. */
function priceForRider(perSeat, seats, discountPercent = 0) {
  const gross = perSeat * seats;
  const discount = Math.round((gross * discountPercent) / 100);
  return { perSeat, seats, gross, discountPercent, discount, total: gross - discount };
}

module.exports = { getRoute, calculateFare, priceForRider };
