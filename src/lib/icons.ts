import L from 'leaflet';
import type { CrecheType, Priority } from '../../shared/types';

export const PRIORITY_COLOR: Record<Priority, string> = { High: '#e5408a', Medium: '#2f6fdb', Low: '#93a3c4' };
const LETTER: Record<CrecheType, string> = { slum: 'U', rural: 'R', construction: 'C', industrial: 'I' };

export function pinIcon(priority: Priority, type: CrecheType, selected: boolean) {
  const size = selected ? 40 : 32;
  return L.divIcon({
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div class="oc-pin ${selected ? 'sel' : ''}" style="--c:${PRIORITY_COLOR[priority]};width:${size}px;height:${size}px">${LETTER[type]}</div>`,
  });
}
