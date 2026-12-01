/**
 * Place search with OpenStreetMap Nominatim (free).
 * Usage policy: max ~1 request per second, no heavy use -> we debounce
 * typing by 500 ms, need 3+ characters, cache every answer and only search in India.
 * https://operations.osmfoundation.org/policies/nominatim/
 */
import axios from 'axios';

const BASE = import.meta.env.VITE_NOMINATIM_URL || 'https://nominatim.openstreetmap.org';
const cache = new Map();

/** Shorter, readable address: first 3 parts of "Hinjewadi, Pune City, Pune, Maharashtra, 411057, India" */
function shortAddress(displayName) {
  return displayName.split(',').slice(0, 3).map((s) => s.trim()).join(', ');
}

export async function searchPlaces(query, signal) {
  const q = query.trim();
  if (q.length < 3) return [];
  if (cache.has(q)) return cache.get(q);
  const { data } = await axios.get(`${BASE}/search`, {
    params: { q, format: 'jsonv2', countrycodes: 'in', limit: 5, 'accept-language': 'en' },
    signal,
  });
  const places = data.map((p) => ({ id: p.place_id, address: shortAddress(p.display_name), fullAddress: p.display_name, lat: Number(p.lat), lng: Number(p.lon) }));
  cache.set(q, places);
  return places;
}

/** Address for a point clicked on the map. */
export async function reverseGeocode(lat, lng) {
  const key = `${lat.toFixed(5)},${lng.toFixed(5)}`;
  if (cache.has(key)) return cache.get(key);
  try {
    const { data } = await axios.get(`${BASE}/reverse`, { params: { lat, lon: lng, format: 'jsonv2', zoom: 17, 'accept-language': 'en' } });
    const address = data.display_name ? shortAddress(data.display_name) : `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    cache.set(key, address);
    return address;
  } catch {
    return `${lat.toFixed(5)}, ${lng.toFixed(5)}`; // still usable if Nominatim is down
  }
}
