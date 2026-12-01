/**
 * Leaflet helpers. Markers are simple coloured HTML pins (L.divIcon), which
 * avoids Leaflet's default image icons that break with bundlers.
 */
import L from 'leaflet';

export const DEFAULT_CENTER = [18.5204, 73.8567]; // Pune
export const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const COLORS = { pickup: '#059669', drop: '#dc2626', ride: '#0f766e', active: '#f59e0b', me: '#2563eb' };

export function pinIcon(kind = 'ride', label = '') {
  const color = COLORS[kind] || COLORS.ride;
  return L.divIcon({
    className: 'map-pin',
    iconSize: [28, 36],
    iconAnchor: [14, 34],
    popupAnchor: [0, -30],
    html: `<svg width="28" height="36" viewBox="0 0 28 36" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M14 0C6.3 0 0 6.2 0 13.9 0 24.3 14 36 14 36s14-11.7 14-22.1C28 6.2 21.7 0 14 0z" fill="${color}"/>
      <circle cx="14" cy="14" r="6" fill="#fff"/>
      ${label ? `<text x="14" y="17.5" text-anchor="middle" font-size="9" font-weight="700" fill="${color}" font-family="Inter,sans-serif">${label}</text>` : ''}
    </svg>`,
  });
}

/** GeoJSON LineString [[lng, lat], ...] -> Leaflet [[lat, lng], ...] */
export const toLatLngs = (geometry) => (geometry?.coordinates || []).map(([lng, lat]) => [lat, lng]);
