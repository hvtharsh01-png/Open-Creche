import { useEffect } from 'react';
import { MapContainer, Marker, TileLayer, Tooltip, useMap } from 'react-leaflet';
import { typeName } from '../../shared/frs';
import type { Need } from '../../shared/types';
import { pinIcon } from '../lib/icons';

/** Refit the map when its container changes size, and zoom to the places shown. */
function Resizer({ items }: { items: Need[] }) {
  const map = useMap();
  const key = items.map((n) => n.id).join();
  useEffect(() => {
    const t = setTimeout(() => {
      map.invalidateSize();
      // only fit a map that has a size, so a hidden one can never produce NaN coordinates
      if (items.length && map.getSize().x > 0 && map.getSize().y > 0) map.fitBounds(items.map((n) => [n.lat, n.lng] as [number, number]), { padding: [40, 40], maxZoom: 7 });
    }, 150);
    return () => clearTimeout(t);
  }, [map, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export default function MapView({ items, onSelect, height = 360 }: { items: Need[]; onSelect: (id: string) => void; height?: number }) {
  return (
    <div className="relative w-full" style={{ height }}>
      <MapContainer center={[21.5, 80.5]} zoom={5} minZoom={4} maxBounds={[[0, 60], [42, 105]]} scrollWheelZoom={false} className="h-full w-full rounded-2xl">
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <Resizer items={items} />
        {items.map((n) => (
          <Marker key={n.id} position={[n.lat, n.lng]} icon={pinIcon(n.priority, n.type, false)} eventHandlers={{ click: () => onSelect(n.id) }}>
            <Tooltip className="oc-tip" direction="top" offset={[0, -14]}>
              <div className="text-xs">
                <div className="font-bold">{n.district}, {n.block}</div>
                <div>{typeName(n.type)} · {n.openCreches ?? n.creches} of {n.creches} creches open</div>
                <div className="font-semibold">{n.priority} priority</div>
              </div>
            </Tooltip>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
