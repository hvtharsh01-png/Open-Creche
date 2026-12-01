// For weak connectivity: the creche worker's screen opens from the last copy, and entries wait on the phone.
import type { Snapshot } from '../../shared/types';
import { api } from './api';

export interface Waiting { id: string; name: 'daily.save' | 'measure.save'; payload: Record<string, unknown>; label: string; error?: string }

const read = <T,>(key: string, empty: T): T => { try { return JSON.parse(localStorage.getItem(key) ?? '') as T; } catch { return empty; } };
const write = (key: string, value: unknown) => { try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage may be off */ } };

/** no answer from the server, as opposed to the server refusing the entry */
export const isOffline = (e: unknown) => { const s = (e as { status?: number }).status; return s === undefined || s >= 502; };

/** only the creche worker's copy is kept: totals and creche names, no payments or personal records */
export const remember = (userId: string | null, s: Snapshot) => { if (userId && s.me?.role === 'worker') write(`oc-copy-${userId}`, s); };
export const recall = (userId: string | null) => (userId ? read<Snapshot | null>(`oc-copy-${userId}`, null) : null);
export const forget = (userId: string) => write(`oc-copy-${userId}`, null);

export const waiting = (userId: string) => read<Waiting[]>(`oc-waiting-${userId}`, []);
const store = (userId: string, list: Waiting[]) => write(`oc-waiting-${userId}`, list.length ? list : null);
/** one waiting entry for each action, creche and day */
export function keep(userId: string, entry: Omit<Waiting, 'id'>) {
  const id = [entry.name, entry.payload.crecheId, entry.payload.date ?? ''].join('|');
  store(userId, [...waiting(userId).filter((x) => x.id !== id), { ...entry, id }]);
}
export const drop = (userId: string, id: string) => store(userId, waiting(userId).filter((x) => x.id !== id));

let sending = false;
/** sends what is waiting, oldest first; stops when there is still no network */
export async function send(userId: string): Promise<number> {
  if (sending) return 0;
  sending = true;
  let sent = 0;
  try {
    for (const x of waiting(userId)) {
      try {
        await api.act(userId, x.name, x.payload);
        drop(userId, x.id);
        sent++;
      } catch (e) {
        if (isOffline(e)) break;
        store(userId, waiting(userId).map((y) => (y.id === x.id ? { ...y, error: (e as Error).message } : y)));
      }
    }
  } finally {
    sending = false;
  }
  return sent;
}
