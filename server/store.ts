// In-memory store of the demo. Nothing here is real data. A production build would use a database.
import { createHash } from 'node:crypto';
import { addDays } from '../shared/frs.js';
import type { Account, ActionStep, Choice, Connection, FundingRequest, Grievance, Guideline, Need, NgoRequest, Notice, Org, Preset, RateCard, RestrictedView, Role, RuleVersion } from '../shared/types.js';

export interface Secret { hash: string; old: string[]; failed: number; lockedUntil?: number; tempUntil?: string }

export interface Db {
  today: string;
  accounts: Account[];
  secrets: Record<string, Secret>;
  orgs: Org[];
  needs: Need[];
  ngoRequests: NgoRequest[];
  requests: FundingRequest[];
  choices: Choice[];
  connections: Connection[];
  grievances: Grievance[];
  actions: ActionStep[];
  notices: Notice[];
  presets: Preset[];
  guidelines: Guideline[];
  rules: RuleVersion[];
  rate: RateCard;
  views: RestrictedView[];
  log: { at: string; by: string; text: string }[];
  otps: Record<string, { code: string; until: number; sent: number[] }>;
  seq: number;
}

export const db = {} as Db;

export class Fail extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
export const need = <T>(v: T | undefined | null, what: string): T => {
  if (v === undefined || v === null) throw new Fail(`${what} not found`, 404);
  return v;
};
export const check = (ok: unknown, message: string, status = 400): void => { if (!ok) throw new Fail(message, status); };

export const nextId = (prefix: string) => `${prefix}-${++db.seq}`;
export const hash = (p: string) => createHash('sha256').update(`open-creche:${p}`).digest('hex');
export const after = (n: number) => addDays(db.today, n);

export const org = (id: string) => need(db.orgs.find((o) => o.id === id), 'Organisation');
export const needById = (id: string) => need(db.needs.find((o) => o.id === id), 'Need');
export const conn = (id: string) => need(db.connections.find((o) => o.id === id), 'Connection');

export function log(by: string, text: string) {
  db.log.unshift({ at: db.today, by, text });
  db.log.length = Math.min(db.log.length, 300);
}
export function connLog(c: Connection, by: string, text: string) {
  c.log.unshift({ at: db.today, by, text });
  log(by, `${c.number}: ${text}`);
}

/**
 * One event, one task for the next party. `to` is an organisation id, a user id, "state:<name>", "committee:<name>" or "ministry".
 * Portal alerts are real; email and text messages are only described (simulated).
 */
export function notify(to: string | string[], title: string, text: string, link: string, opts: { dueOn?: string; urgent?: boolean } = {}) {
  for (const t of Array.isArray(to) ? to : [to]) {
    db.notices.unshift({ id: nextId('n'), to: t, title, text, link, on: db.today, read: false, ...opts });
  }
  db.notices.length = Math.min(db.notices.length, 600);
}

/** the notice addresses a signed-in user receives */
export function addresses(a: Account): string[] {
  const out = [a.id];
  if (a.orgId && a.role !== 'worker') out.push(a.orgId);
  if (a.role === 'worker') out.push(`worker:${a.orgId}`);
  if (a.role === 'state' && a.state) out.push(`state:${a.state}`);
  if (a.role === 'ministry') out.push('ministry');
  return out;
}

export function account(id: string | undefined): Account {
  const a = db.accounts.find((x) => x.id === id);
  if (!a) throw new Fail('Please sign in again', 401);
  if (!a.active) throw new Fail('This account is switched off', 403);
  return a;
}
export function role(a: Account, ...roles: Role[]) {
  check(roles.includes(a.role), 'Your role cannot do this', 403);
}
