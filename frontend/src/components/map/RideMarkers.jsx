/**
 * Search results on the map: one pin per ride's pickup. The selected ride
 * is highlighted and its route + drop are drawn. Put inside <RouteMap>.
 */
import { Marker, Polyline, Popup } from 'react-leaflet';
import { pinIcon, toLatLngs } from './mapUtils';
import { formatCurrency, formatTime } from '../../utils/format';

export default function RideMarkers({ rides, selectedId, onSelect }) {
  const selected = rides.find((r) => r.id === selectedId);
  return (
    <>
      {rides.map((ride, i) => (
        <Marker
          key={ride.id}
          position={[ride.pickup.lat, ride.pickup.lng]}
          icon={pinIcon(ride.id === selectedId ? 'active' : 'ride', String(i + 1))}
          eventHandlers={{ click: () => onSelect(ride.id) }}
          zIndexOffset={ride.id === selectedId ? 1000 : 0}
        >
          <Popup>
            <b>{formatTime(ride.departureAt)}</b> · {formatCurrency(ride.yourPrice?.total ?? ride.fare.perSeat)}
            <br />
            {ride.pickup.address} → {ride.drop.address}
          </Popup>
        </Marker>
      ))}
      {selected && (
        <>
          <Polyline positions={toLatLngs(selected.route.geometry)} pathOptions={{ color: '#f59e0b', weight: 6, opacity: 0.9 }} />
          <Marker position={[selected.drop.lat, selected.drop.lng]} icon={pinIcon('active', 'B')} />
        </>
      )}
    </>
  );
}
