// Who is signed in, what they may see, and the one way to change anything.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Org, Snapshot } from '../../shared/types';
import { api } from './api';
import { forget, isOffline, recall, remember } from './offline';
import { useToast } from './toast';
import { useT } from './i18n';

interface Ctx {
  data: Snapshot | null;
  userId: string | null;
  signIn: (username: string, password: string) => Promise<void>;
  signOut: (message?: string) => void;
  refresh: () => Promise<void>;
  /** runs an action, shows any error and refreshes; returns undefined when it failed */
  act: <T = Record<string, unknown>>(name: string, payload?: unknown, done?: string) => Promise<T | undefined>;
  org: (id: string | undefined) => Org | undefined;
  orgName: (id: string | undefined) => string;
}

const C = createContext<Ctx | null>(null);
const KEY = 'oc-user';
const stored = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const store = (v: string | null) => { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch { /* storage may be off */ } };
/** a session ends after 20 minutes without activity */
const IDLE_MS = 20 * 60000;

export function SessionProvider({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState<string | null>(stored);
  const [data, setData] = useState<Snapshot | null>(null);
  const toast = useToast();
  const { setLang } = useT();
  const idRef = useRef(userId);
  idRef.current = userId;

  const signOut = useCallback((message?: string) => {
    if (idRef.current) forget(idRef.current);
    store(null);
    setUserId(null);
    idRef.current = null;
    if (message) toast(message, 'error');
  }, [toast]);

  const refresh = useCallback(async () => {
    const id = idRef.current;
    try {
      const s = await api.state(id);
      if (idRef.current === id) { setData(s); remember(id, s); }
    } catch (e) {
      if ((e as { status?: number }).status === 401) signOut('Please sign in again');
      else if (!(isOffline(e) && recall(id))) toast((e as Error).message, 'error');
    }
  }, [signOut, toast]);

  // first load for a user; retried quietly while the server is still starting
  useEffect(() => {
    let stopped = false;
    let timer = 0;
    setData(null);
    const load = async (tries: number) => {
      try {
        const s = await api.state(userId);
        if (!stopped) { setData(s); remember(userId, s); }
      } catch (e) {
        if (stopped) return;
        if ((e as { status?: number }).status === 401) signOut('Please sign in again');
        else {
          // without a network the creche worker works from the last copy while we keep trying
          const copy = isOffline(e) ? recall(userId) : null;
          if (copy) setData(copy);
          else if (tries === 5) toast((e as Error).message, 'error');
          timer = window.setTimeout(() => void load(tries + 1), Math.min(1000 + tries * 500, 5000));
        }
      }
    };
    void load(0);
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [userId, signOut, toast]);
  useEffect(() => { if (data?.me?.language) setLang(data.me.language); }, [data?.me?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!userId) return;
    let t = window.setTimeout(() => signOut('Signed out after 20 minutes without activity'), IDLE_MS);
    const poke = () => { window.clearTimeout(t); t = window.setTimeout(() => signOut('Signed out after 20 minutes without activity'), IDLE_MS); };
    window.addEventListener('pointerdown', poke);
    window.addEventListener('keydown', poke);
    return () => { window.clearTimeout(t); window.removeEventListener('pointerdown', poke); window.removeEventListener('keydown', poke); };
  }, [userId, signOut]);

  const signIn = useCallback(async (username: string, password: string) => {
    const r = await api.login(username, password);
    store(r.id);
    setData(null);
    setUserId(r.id);
  }, []);

  const act = useCallback(async <T,>(name: string, payload: unknown = {}, done?: string) => {
    try {
      const out = await api.act<T>(idRef.current, name, payload);
      if (done) toast(done);
      await refresh();
      return out;
    } catch (e) {
      toast((e as Error).message, 'error');
      return undefined;
    }
  }, [refresh, toast]);

  const org = useCallback((id: string | undefined) => data?.orgs.find((o) => o.id === id) ?? (data?.org?.id === id ? data?.org ?? undefined : undefined), [data]);
  const orgName = useCallback((id: string | undefined) => org(id)?.name ?? 'Another organisation', [org]);

  const value = useMemo(() => ({ data, userId, signIn, signOut, refresh, act, org, orgName }), [data, userId, signIn, signOut, refresh, act, org, orgName]);
  return <C.Provider value={value}>{children}</C.Provider>;
}

export function useSession() {
  const c = useContext(C);
  if (!c) throw new Error('useSession must be used inside SessionProvider');
  return c;
}
