/**
 * Small geo helpers.
 */

/** { lat, lng } -> GeoJSON point (longitude first!) */
function toPoint({ lat, lng }) {
  return { type: 'Point', coordinates: [lng, lat] };
}

/** GeoJSON point -> { lat, lng } */
function fromPoint(point) {
  return { lat: point.coordinates[1], lng: point.coordinates[0] };
}

/** Straight-line ("as the crow flies") distance in km between two { lat, lng } (haversine formula). */
function haversineKm(a, b) {
  const R = 6371; // earth radius in km
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const round1 = (n) => Math.round(n * 10) / 10;

module.exports = { toPoint, fromPoint, haversineKm, round1 };
