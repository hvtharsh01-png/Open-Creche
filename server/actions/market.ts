// Needs, NGO reports, funding requests, matching, choices and acceptance.
import { CHILDREN_PER_CRECHE, CRECHE_TYPES, DAYS, STATES, money, typeName } from '../../shared/frs.js';
import { findPlace } from '../../shared/geo.js';
import type { Choice, Connection, CrecheType, Need, NgoRequest, Priority } from '../../shared/types.js';
import { approvedNgos, connectionNumber, expireChoice, matchNgo, openCreches, rank, refreshNeed, refreshRequests, schedule, liveConnections } from '../rules.js';
import { account, after, check, connLog, db, log, needById, nextId, notify, org, role } from '../store.js';
import type { Handler } from './index.js';

const text = (v: unknown, max = 400) => String(v ?? '').trim().slice(0, max);

/** NGO or funder that may use funding features */
function ready(by: string, kind: 'ngo' | 'funder') {
  const a = account(by); role(a, kind);
  const o = org(a.orgId!);
  check(o.status === (kind === 'ngo' ? 'Approved' : 'Active'), 'This opens after approval', 403);
  check(o.onboardedOn, 'Funding features stay locked until onboarding is complete', 403);
  return { a, o };
}
function stateUser(by: string, state?: string) {
  const a = account(by); role(a, 'state');
  if (state) check(a.state === state, `You manage ${a.state} only`, 403);
  return a;
}

/** creates the choice after the matching checks pass; creches are held until signing */
export function makeChoice(funderId: string, needId: string, ngoId: string, creches: number, years: number, requestId?: string): Choice {
  const funder = org(funderId);
  const n = needById(needId);
  const ngo = org(ngoId);
  check(n.status === 'Open' || n.status === 'Partly filled', 'This need is not open');
  check(Number.isInteger(creches) && creches >= 1, 'Choose the number of creches');
  check(creches <= openCreches(n, funderId), `Only ${openCreches(n, funderId)} creches are open for this need`);
  check(years >= 1 && years <= 3, 'The length is at least one year and up to three');
  const m = matchNgo(ngo, n, creches);
  const failed = m.checks.filter((c) => !c.ok && c.type === 'Must pass');
  check(!failed.length, failed.map((c) => c.message).join('\n'));
  const childcare = Number(funder.onboarding?.childcare) || 0;
  const promised = (Number(funder.onboarding?.promised) || 0)
    + db.choices.filter((c) => c.funderId === funderId && (c.status === 'Chosen' || c.status === 'Accepted')).filter((c) => !db.connections.some((k) => k.choiceId === c.id && k.status === 'Ended')).reduce((s, c) => s + c.creches * db.rate.crecheCost[needById(c.needId).type], 0);
  check(promised + creches * db.rate.crecheCost[n.type] <= childcare, `A funder cannot promise more than its remaining stated budget (${money(Math.max(0, childcare - promised))} left)`);
  const warnings = m.checks.filter((c) => !c.ok).map((c) => c.message);
  const stateRunning = db.connections.filter((c) => c.state === n.state && c.status === 'Active');
  const total = stateRunning.reduce((s, c) => s + c.creches, 0) + creches;
  const mine = stateRunning.filter((c) => c.ngoId === ngoId).reduce((s, c) => s + c.creches, 0) + creches;
  if (total > 20 && mine / total > 0.3) warnings.push(`Over 30% of ${n.state}’s running creches would be with this NGO`);
  if (db.choices.some((c) => c.needId === needId && c.ngoId === ngoId && c.status === 'Chosen')) warnings.push('Two connections for one place');
  const ch: Choice = { id: nextId('choice'), needId, funderId, ngoId, creches, years, requestId, status: 'Chosen', on: db.today, holdUntil: after(DAYS.accept), warnings };
  db.choices.unshift(ch);
  refreshRequests(needId);
  notify(ngoId, 'You were chosen', `${funder.name} chose you for ${creches} creche(s) in ${n.district}. Accept or decline in ${DAYS.accept} days.`, '/match', { dueOn: ch.holdUntil });
  notify(`state:${n.state}`, 'NGO chosen', `${funder.name} chose ${ngo.name} for ${n.district}.`, `/needs/${n.id}`);
  log(funder.name, `Chose ${ngo.name} for ${creches} creche(s) in ${n.district}`);
  return ch;
}

export const marketActions: Record<string, Handler> = {
  'need.save': ({ p, by }) => {
    const a = stateUser(by);
    const place = findPlace(String(p.district));
    check(place && place.state === a.state, 'Choose a district in your State');
    const creches = Number(p.creches);
    check(Number.isInteger(creches) && creches >= 1, 'Number of creches is at least 1');
    check(CRECHE_TYPES.some((t) => t.id === p.type), 'Creche type is mandatory');
    check(['High', 'Medium', 'Low'].includes(String(p.priority)), 'Priority is mandatory');
    check(text(p.block) && text(p.anganwadi), 'Block and Anganwadi centre are needed');
    check(text(p.source) && text(p.indicators), 'Indicator values, source and date are stored with the hotspot');
    if (p.added) check(text(p.addedReason), 'A reason is mandatory for an added area');
    const existing = p.id ? needById(String(p.id)) : undefined;
    if (existing) { check(existing.state === a.state, 'Not your State', 403); check(!liveConnections(existing.id).length, 'Connected creches cannot be edited'); }
    const n: Need = {
      id: existing?.id ?? nextId('need'), state: a.state!, district: place!.name, block: text(p.block), anganwadi: text(p.anganwadi),
      lat: place!.lat + (db.seq % 7) * 0.03 - 0.09, lng: place!.lng + (db.seq % 5) * 0.03 - 0.06,
      type: p.type as CrecheType, creches, priority: p.priority as Priority, children: Number(p.children) || creches * CHILDREN_PER_CRECHE,
      indicators: text(p.indicators), source: text(p.source), sourceDate: text(p.sourceDate) || db.today, addedReason: p.added ? text(p.addedReason) : '',
      hours: text(p.hours) || '8 hours', meals: text(p.meals) || '2 meals and 1 snack', buildings: text(p.buildings), otherFunds: text(p.otherFunds), extraStandards: text(p.extraStandards),
      distanceKm: existing?.distanceKm, status: existing?.status ?? 'Draft', createdOn: existing?.createdOn ?? db.today, publishedOn: existing?.publishedOn,
    };
    if (existing) Object.assign(existing, n); else db.needs.unshift(n);
    refreshNeed(existing ?? n);
    return { id: n.id };
  },
  'need.publish': ({ p, by }) => {
    const n = needById(String(p.id));
    stateUser(by, n.state);
    check(n.status === 'Draft', 'Already published');
    n.status = 'Open'; n.publishedOn = db.today;
    const eligible = approvedNgos().filter((o) => o.onboardedOn).map((o) => o.id);
    const funders = db.orgs.filter((o) => o.type === 'funder' && o.status === 'Active').map((o) => o.id);
    notify([...eligible, ...funders], 'New need published', `${n.district}, ${n.state}: ${n.creches} ${typeName(n.type)} creche(s), ${n.priority} priority.`, `/needs/${n.id}`);
    log(`State of ${n.state}`, `Published need in ${n.district}`);
    return { ok: true };
  },
  'need.close': ({ p, by }) => {
    const n = needById(String(p.id));
    stateUser(by, n.state);
    check(text(p.reason), 'A reason is mandatory to close a need');
    n.status = 'Closed'; n.closeReason = text(p.reason);
    db.choices.filter((c) => c.needId === n.id && c.status === 'Chosen').forEach((c) => { c.status = 'Expired'; c.holdUntil = '0000-00-00'; notify([c.ngoId, c.funderId], 'Need closed', `${n.district}: only unfunded creches are closed. ${n.closeReason}`, `/needs/${n.id}`); });
    db.requests.filter((r) => r.needId === n.id && r.status !== 'Funded').forEach((r) => (r.status = 'Withdrawn'));
    log(`State of ${n.state}`, `Closed need in ${n.district}: ${n.closeReason}`);
    return { ok: true };
  },
  'ngoRequest.add': ({ p, by }) => {
    const { o } = ready(by, 'ngo');
    check(['New need', 'New feature', 'Change'].includes(String(p.type)) && text(p.text), 'Describe your request');
    const state = STATES.includes(String(p.state)) ? String(p.state) : o.state!;
    const r: NgoRequest = { id: nextId('ask'), ngoId: o.id, type: p.type as NgoRequest['type'], text: text(p.text), state, status: 'Sent', on: db.today };
    db.ngoRequests.unshift(r);
    notify(r.type === 'New need' ? `state:${state}` : 'ministry', `NGO ${r.type.toLowerCase()}`, `${o.name}: ${r.text}`, r.type === 'New need' ? '/needs' : '/ministry');
    return { ok: true };
  },
  'ngoRequest.status': ({ p, by }) => {
    const a = account(by); role(a, 'state', 'ministry');
    const r = db.ngoRequests.find((x) => x.id === p.id);
    check(r && (a.role === 'ministry' || a.state === r.state), 'Not found', 404);
    r!.status = p.status === 'Done' ? 'Done' : 'Seen';
    notify(r!.ngoId, 'Your request', `${r!.type}: ${r!.status}`, '/needs');
    return { ok: true };
  },
  'request.post': ({ p, by }) => {
    const { o } = ready(by, 'ngo');
    const n = needById(String(p.needId));
    check(n.status === 'Open' || n.status === 'Partly filled', 'This need is not open');
    const creches = Number(p.creches), workers = Number(p.workers), rent = Number(p.rent), amount = Number(p.money);
    check(creches >= 1 && workers >= 1 && text(p.building) && rent >= 0 && amount > 0, 'Need, creches, workers, building and rent, and money are all mandatory');
    check(creches <= openCreches(n), `Only ${openCreches(n)} creches are open`);
    check(!db.requests.some((r) => r.ngoId === o.id && r.needId === n.id && r.status !== 'Withdrawn'), 'You already have a request for this need');
    const m = matchNgo(o, n, creches);
    const failed = m.checks.filter((c) => !c.ok && c.type === 'Must pass');
    check(!failed.length, failed.map((c) => c.message).join('\n'));
    db.requests.unshift({ id: nextId('req'), ngoId: o.id, needId: n.id, creches, workers, building: text(p.building), rent, money: amount, funded: 0, status: 'Open', on: db.today });
    notify(db.orgs.filter((x) => x.type === 'funder' && x.status === 'Active').map((x) => x.id), 'NGO funding request', `${o.name} asks for ${creches} creche(s) in ${n.district}.`, `/needs/${n.id}`);
    return { ok: true };
  },
  'request.withdraw': ({ p, by }) => {
    const { o } = ready(by, 'ngo');
    const r = db.requests.find((x) => x.id === p.id && x.ngoId === o.id);
    check(r && r.status !== 'Funded', 'Only the part not yet funded can be withdrawn');
    r!.creches = Math.max(r!.funded, 0);
    r!.status = 'Withdrawn';
    return { ok: true };
  },
  'choice.create': ({ p, by }) => {
    const { o } = ready(by, 'funder');
    const ch = makeChoice(o.id, String(p.needId), String(p.ngoId), Number(p.creches), Number(p.years), p.requestId ? String(p.requestId) : undefined);
    return { id: ch.id, warnings: ch.warnings };
  },
  'basket.commit': ({ p, by }) => {
    const { o } = ready(by, 'funder');
    const lines = p.lines as { needId: string; ngoId: string; creches: number }[];
    check(Array.isArray(lines) && lines.length, 'The basket is empty');
    lines.forEach((l) => makeChoice(o.id, l.needId, l.ngoId, Number(l.creches), Number(p.years) || 1));
    return { count: lines.length };
  },
  'filters.save': ({ p, by }) => {
    const { o } = ready(by, 'funder');
    o.onboarding = { ...o.onboarding, savedFilters: String(p.filters) };
    return { ok: true };
  },
  'choice.respond': ({ p, by }) => {
    const { o } = ready(by, 'ngo');
    const ch = db.choices.find((c) => c.id === p.choiceId && c.ngoId === o.id);
    check(ch && ch.status === 'Chosen', 'This choice is no longer waiting for you');
    const n = needById(ch!.needId);
    if (!p.accept) {
      check(text(p.reason), 'Give a reason for declining');
      expireChoice(ch!, text(p.reason));
      const recent = db.choices.filter((c) => c.ngoId === o.id && c.status === 'Declined' && c.on >= after(-90)).length;
      if (recent >= 3) notify(`state:${n.state}`, 'Capacity review', `${o.name} declined ${recent} choices in 90 days.`, `/needs/${n.id}`);
      return { ok: true };
    }
    ch!.status = 'Accepted';
    const cost = db.rate.crecheCost[n.type];
    const id = nextId('conn');
    const c: Connection = {
      id, number: connectionNumber(n.state), choiceId: ch!.id, needId: n.id, funderId: ch!.funderId, ngoId: o.id, state: n.state, type: n.type, creches: ch!.creches, years: ch!.years, costPerCreche: cost,
      status: 'Issued', issuedOn: db.today, signBy: after(DAYS.sign), endsOn: after(365 * ch!.years), version: 1, comments: [], signatures: {}, amendments: [], excludedAgencies: [],
      payments: schedule(ch!.creches * cost), crecheList: [], daily: [], measures: [], reports: [], growth: [], audits: [], closing: { signatures: {} }, log: [], notified: [],
    };
    db.connections.unshift(c);
    connLog(c, o.name, 'Accepted; draft agreement and connection number issued');
    refreshNeed(n); refreshRequests(n.id);
    notify([c.funderId, c.ngoId, `state:${c.state}`], 'Sign the agreement', `${c.number}: sign by ${c.signBy}.`, `/connections/${c.id}`, { dueOn: c.signBy });
    return { id };
  },
  'interest.add': ({ p, by }) => {
    const { o } = ready(by, 'funder');
    check(text(p.text), 'Describe your interest');
    o.onboarding = { ...o.onboarding, interest: text(p.text) };
    return { ok: true };
  },
  'match.run': ({ p, by }) => {
    const a = account(by); role(a, 'funder', 'ngo', 'state', 'ministry');
    const n = needById(String(p.needId));
    const creches = Number(p.creches) || 1;
    if (a.role === 'ngo') return { rows: [matchNgo(org(a.orgId!), n, creches)] };
    return { rows: rank(approvedNgos().filter((o) => o.onboardedOn).map((o) => matchNgo(o, n, creches))) };
  },
};
