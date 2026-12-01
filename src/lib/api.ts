import type { PublicInfo, Snapshot } from '../../shared/types';

async function req<T>(url: string, userId: string | null, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  if (userId) headers['x-user'] = userId;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(url, { method: body === undefined ? 'GET' : 'POST', headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error((data as { error?: string }).error ?? `Request failed (${res.status})`), { status: res.status });
  return data as T;
}

export const api = {
  publicInfo: () => req<PublicInfo>('/api/public', null),
  state: (userId: string | null) => req<Snapshot>('/api/state', userId),
  login: (username: string, password: string) => req<{ id: string; mustReset: boolean }>('/api/login', null, { username, password }),
  act: <T = Record<string, unknown>>(userId: string | null, name: string, payload: unknown = {}) => req<T>(`/api/act/${name}`, userId, payload),
};
