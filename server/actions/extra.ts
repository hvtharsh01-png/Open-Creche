// Messages between parties, State controls on matching and connections, view records and the creche worker login.
import { addDays } from '../../shared/frs.js';
import type { Account } from '../../shared/types.js';
import { assignAgency, refreshNeed, refreshRequests } from '../rules.js';
import { account, check, conn, connLog, db, log, needById, notify, org, role } from '../store.js';
import type { Handler } from './index.js';
import { makeChoice } from './market.js';

const text = (v: unknown, max = 600) => String(v ?? '').trim().slice(0, max);
const nameOf = (a: Account) => (a.orgId ? org(a.orgId).name : a.name);
function stateFor(by: string, state: string) {
  const a = account(by); role(a, 'state');
  check(a.state === state, `You manage ${a.state} only`, 403);
  return a;
}

export const extraActions: Record<string, Handler> = {
  /** funder and NGO write to each other; the State writes to both parties of a choice or connection in its State */
  'message.send': ({ p, by }) => {
    const a = account(by); role(a, 'funder', 'ngo', 'state');
    check(text(p.text), 'Write your message');
    const c = p.connId ? conn(String(p.connId)) : undefined;
    const ch = p.choiceId ? db.choices.find((x) => x.id === p.choiceId) : undefined;
    let to: string[] = [];
    let link = c ? `/connections/${c.id}` : ch ? `/needs/${ch.needId}` : '/notifications';
    if (a.role === 'state') {
      const pair = c ?? ch;
      check(pair, 'Choose a connection or a choice');
      stateFor(by, needById(pair!.needId).state);
      to = [pair!.funderId, pair!.ngoId];
    } else if (c || ch) {
      const pair = (c ?? ch)!;
      check(pair.funderId === a.orgId || pair.ngoId === a.orgId, 'You are not a party to this', 403);
      to = [a.role === 'funder' ? pair.ngoId : pair.funderId];
    } else {
      const other = org(String(p.to));
      if (a.role === 'funder') check(other.type === 'ngo' && other.status === 'Approved', 'Write to an approved NGO');
      else check(db.choices.some((x) => x.ngoId === a.orgId && x.funderId === other.id) || db.connections.some((x) => x.ngoId === a.orgId && x.funderId === other.id), 'You can write to a funder after they choose you', 403);
      to = [other.id];
      link = '/notifications';
    }
    notify(to, `Message from ${nameOf(a)}`, text(p.text), link);
    if (c) connLog(c, nameOf(a), `Message: ${text(p.text)}`);
    return { ok: true };
  },
  'need.distance': ({ p, by }) => {
    const n = needById(String(p.id));
    stateFor(by, n.state);
    const km = Number(p.km);
    check(km >= 1 && km <= 500, 'Give a distance limit between 1 and 500 km');
    n.distanceKm = km;
    log(`State of ${n.state}`, `Distance limit for ${n.district} set to ${km} km`);
    return { ok: true };
  },
  /** after a serious breach, or a creche not running in 90 days, the State moves the creches to another NGO */
  'connection.move': ({ p, by }) => {
    const c = conn(String(p.connId));
    const a = stateFor(by, c.state);
    const was = c.status;
    check(was === 'Active' || was === 'On hold', 'Only a signed, running connection can be moved');
    check(db.actions.some((x) => x.ngoId === c.ngoId && x.step >= 3 && x.status !== 'Closed') || c.notified.includes('not-running'), 'Creches move only after a pause or serious breach, or when they are not running in 90 days');
    const ngoId = String(p.ngoId);
    check(ngoId !== c.ngoId, 'Choose another NGO');
    check(text(p.reason), 'Record the decision and reason');
    c.status = 'Ended';
    refreshNeed(needById(c.needId)); refreshRequests(c.needId);
    let choiceId = '';
    try {
      choiceId = makeChoice(c.funderId, c.needId, ngoId, c.creches, c.years).id;
    } catch (e) {
      c.status = was;
      refreshNeed(needById(c.needId));
      throw e;
    }
    connLog(c, a.name, `Creches, assets and unused money moved to ${org(ngoId).name}: ${text(p.reason)}`);
    notify([c.funderId, c.ngoId, ngoId], 'Creches moved to another NGO', `${c.number}: ${text(p.reason, 200)} Assets and unused money move within 30 days, by ${addDays(db.today, 30)}. A new agreement follows once the new NGO accepts.`, `/needs/${c.needId}`, { urgent: true });
    return { id: choiceId };
  },
  /** the agency stays until its final report, unless replaced for a personal interest or a late report */
  'agency.replace': ({ p, by }) => {
    const c = conn(String(p.connId));
    const a = stateFor(by, c.state);
    check(c.status === 'Active' && c.agencyId && !c.finalReport, 'There is no agency to replace');
    check(text(p.reason), 'Say which report is late');
    const old = c.agencyId!;
    c.excludedAgencies.push(old);
    connLog(c, a.name, `${org(old).name} replaced for a late report: ${text(p.reason)}`);
    notify(old, 'Replaced on a connection', `${c.number}: ${text(p.reason, 200)}`, '/connections');
    c.agencyId = undefined;
    assignAgency(c);
    return { ok: true };
  },
  /** every view of restricted details is recorded, once a day for each viewer and organisation */
  'view.log': ({ p, by }) => {
    const a = account(by); role(a, 'ministry', 'state');
    const o = org(String(p.orgId));
    const entry = `Viewed restricted details of ${o.name}`;
    if (!db.log.some((l) => l.at === db.today && l.by === a.name && l.text === entry)) log(a.name, entry);
    return { ok: true };
  },
  'worker.edit': ({ p, by }) => {
    const a = account(by); role(a, 'ngo');
    const w = db.accounts.find((x) => x.role === 'worker' && x.orgId === a.orgId);
    check(w, 'Set up the creche worker login first');
    const mobile = String(p.mobile);
    check(text(p.name) && /^[6-9]\d{9}$/.test(mobile), 'Enter a contact name and a 10-digit mobile number');
    check(!db.accounts.some((x) => x.id !== w!.id && x.username === mobile), 'That username is already in use');
    w!.name = text(p.name, 80);
    w!.username = mobile;
    log(nameOf(a), 'Creche worker contact changed');
    return { ok: true };
  },
};
