// Every write goes through one named action, so permissions and rules live in one place.
import { addDays, canDo } from '../../shared/frs.js';
import { tick } from '../rules.js';
import { seed } from '../seed.js';
import { Fail, account, check, conn, db, log, role } from '../store.js';
import { accountActions } from './accounts.js';
import { deliveryActions, finish } from './delivery.js';
import { extraActions } from './extra.js';
import { marketActions } from './market.js';
import { moreActions } from './more.js';
import { oversightActions } from './oversight.js';

export type Handler = (x: { p: Record<string, unknown>; by: string }) => unknown;

/** actions open to people who are not signed in */
export const PUBLIC = new Set(['otp.send', 'account.open', 'password.forgot', 'password.reset', 'grievance.otp', 'grievance.public', 'grievance.track', 'grievance.publicAppeal']);

const demo: Record<string, Handler> = {
  // demo helpers: move the demo date forward to see time limits work, or start again
  'demo.advance': ({ p, by }) => {
    role(account(by), 'ministry');
    const days = Number(p.days);
    check(Number.isInteger(days) && days >= 1 && days <= 400, 'Move forward 1 to 400 days');
    for (let i = 0; i < days; i++) { db.today = addDays(db.today, 1); tick(); }
    log('Demo', `Date moved forward ${days} day(s) to ${db.today}`);
    return { today: db.today };
  },
  'demo.reset': ({ by }) => { role(account(by), 'ministry'); seed(); return { ok: true }; },
};

const all: Record<string, Handler> = { ...accountActions, ...marketActions, ...deliveryActions, ...oversightActions, ...extraActions, ...moreActions, ...demo };

export function run(name: string, payload: Record<string, unknown>, by: string) {
  const handler = all[name];
  if (!handler) throw new Fail('Unknown action', 404);
  if (!PUBLIC.has(name)) {
    const a = account(by);
    check(!a.mustReset || name === 'password.change' || name === 'language.set', 'Set your own password first', 403);
    check(canDo(a.permission, name), `Your access (${a.permission}) does not allow this. Ask the signing person of your organisation.`, 403);
  }
  const result = handler({ p: payload ?? {}, by });
  // a held amount received after closing completes the connection
  if (name === 'payment.confirm' || name === 'payment.decide') {
    const c = conn(String(payload.connId));
    if (c.closing.signedOn && c.status === 'Active') finish(c);
  }
  return result;
}
