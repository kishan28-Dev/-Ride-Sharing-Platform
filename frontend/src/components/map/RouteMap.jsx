/**
 * Map that shows a pickup (green), a drop (red) and the route line.
 * Optional `onMapClick(latlng)` (used by LocationPicker) and extra children
 * (e.g. <RideMarkers> on the search page).
 */
import { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Polyline, Popup, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import { DEFAULT_CENTER, TILE_URL, TILE_ATTRIBUTION, pinIcon, toLatLngs } from './mapUtils';

/** Zoom the map so that all given points are visible. */
export function FitBounds({ points }) {
  const map = useMap();
  const key = JSON.stringify(points);
  useEffect(() => {
    const valid = points.filter(Boolean);
    if (valid.length === 1) map.setView(valid[0], 14);
    if (valid.length > 1) map.fitBounds(L.latLngBounds(valid), { padding: [40, 40], maxZoom: 15 });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function ClickHandler({ onMapClick }) {
  useMapEvents({ click: (e) => onMapClick?.(e.latlng) });
  return null;
}

export default function RouteMap({ pickup, drop, geometry, onMapClick, height = 'h-80', children, fitTo, className = '' }) {
  const line = toLatLngs(geometry);
  const points = fitTo || [pickup && [pickup.lat, pickup.lng], drop && [drop.lat, drop.lng], ...line];

  return (
    <div className={`${height} ${className} overflow-hidden rounded-xl ring-1 ring-slate-200`}>
      <MapContainer center={DEFAULT_CENTER} zoom={12} scrollWheelZoom className="h-full w-full">
        <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
        {pickup && (
          <Marker position={[pickup.lat, pickup.lng]} icon={pinIcon('pickup', 'A')}>
            <Popup>Pickup: {pickup.address}</Popup>
          </Marker>
        )}
        {drop && (
          <Marker position={[drop.lat, drop.lng]} icon={pinIcon('drop', 'B')}>
            <Popup>Drop: {drop.address}</Popup>
          </Marker>
        )}
        {line.length > 1 && <Polyline positions={line} pathOptions={{ color: '#0f766e', weight: 5, opacity: 0.85 }} />}
        {children}
        <FitBounds points={points.filter(Boolean)} />
        {onMapClick && <ClickHandler onMapClick={onMapClick} />}
      </MapContainer>
    </div>
  );
}
