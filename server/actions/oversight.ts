// Grievances, action steps, Tiers and the Ministry's administration.
import { ACTION_STEPS, CRECHE_TYPES, DAYS, TIERS, typeName } from '../../shared/frs.js';
import type { ActionStep, CrecheType, Grievance, LangCode, RuleVersion } from '../../shared/types.js';
import { rescore, tick, tierFor } from '../rules.js';
import { Fail, account, after, check, db, log, nextId, notify, org, role } from '../store.js';
import { sendOtp, useOtp } from './accounts.js';
import type { Handler } from './index.js';

const text = (v: unknown, max = 800) => String(v ?? '').trim().slice(0, max);
const TYPES = ['Money', 'Delivery', 'Child safety', 'Staff', 'Score or Tier', 'Other'];

function fileGrievance(p: Record<string, unknown>, from: { name: string; id?: string; mobile?: string; role?: string; language: LangCode }) {
  const againstId = String(p.againstId ?? '');
  const state = String(p.state ?? '');
  check(againstId, 'Choose whom the grievance is against');
  check(state, 'State is mandatory');
  check(TYPES.includes(String(p.type)), 'Choose the type');
  check(text(p.matter, 120) && text(p.description), 'Describe the matter');
  const connectionId = p.connectionId ? String(p.connectionId) : undefined;
  const against = againstId === 'ministry' ? 'Ministry' : againstId.startsWith('state:') ? `State officer, ${againstId.slice(6)}` : org(againstId).name;
  check(againstId !== from.id, 'A grievance is raised against another party');
  check(!db.grievances.some((g) => g.status !== 'Closed' && g.againstId === againstId && g.matter.toLowerCase() === text(p.matter, 120).toLowerCase() && (g.raisedById ?? g.publicMobile) === (from.id ?? from.mobile)), 'You already have one open grievance on this matter against this party');
  const childSafety = p.type === 'Child safety';
  const handler: Grievance['handler'] = againstId === 'ministry' ? 'Ministry Administrator' : againstId.startsWith('state:') ? 'State appeals committee' : 'State officer';
  const g: Grievance = {
    id: nextId('grv'), ack: `GR-${db.today.slice(0, 4)}-${String(db.seq).padStart(5, '0')}`, raisedBy: from.name, raisedById: from.id, publicMobile: from.mobile, against, againstId, state, connectionId,
    matter: text(p.matter, 120), type: p.type as Grievance['type'], description: text(p.description), proof: text(p.proof, 200), status: 'Open', handler, on: db.today, replyBy: after(childSafety ? 1 : DAYS.grievanceReply), language: from.language,
  };
  db.grievances.unshift(g);
  const to = handler === 'Ministry Administrator' ? 'ministry' : `state:${state}`;
  notify(to, 'Grievance raised', `${g.ack}: ${g.type} against ${against}.${childSafety ? ' Child safety: review within 24 hours.' : ''}`, '/grievances', { dueOn: g.replyBy, urgent: childSafety });
  if (!againstId.startsWith('state:') && againstId !== 'ministry') notify(againstId, 'Grievance raised against you', `${g.ack}: ${g.matter}`, '/grievances');
  log(from.name, `Grievance ${g.ack} raised`);
  return g;
}

function handlerUser(by: string, g: Grievance) {
  const a = account(by);
  const ok = g.handler === 'Ministry Administrator' ? a.role === 'ministry' : a.role === 'state' && a.state === g.state;
  check(ok, 'This grievance is not yours to decide', 403);
  return a;
}

export const oversightActions: Record<string, Handler> = {
  'grievance.otp': ({ p }) => {
    check(/^[6-9][0-9]{9}$/.test(String(p.mobile)), 'Mobile number is 10 digits starting 6 to 9');
    return { code: sendOtp(`public:${p.mobile}`) };
  },
  'grievance.public': ({ p }) => {
    check(/^[6-9][0-9]{9}$/.test(String(p.mobile)), 'Mobile number is 10 digits starting 6 to 9');
    useOtp(`public:${p.mobile}`, p.code);
    const g = fileGrievance(p, { name: 'Parent or member of the public', mobile: String(p.mobile), language: String(p.language || 'en') as LangCode });
    return { ack: g.ack };
  },
  'grievance.track': ({ p }) => {
    const g = db.grievances.find((x) => x.ack.toLowerCase() === text(p.ack, 30).toLowerCase());
    if (!g) throw new Fail('No grievance has that acknowledgement number', 404);
    return { ack: g.ack, status: g.status, against: g.against, state: g.state, matter: g.matter, on: g.on, replyBy: g.replyBy, handler: g.handler, reply: g.reply, appeal: g.appeal, decision: g.decision };
  },
  'grievance.publicAppeal': ({ p }) => {
    const g = db.grievances.find((x) => x.ack === p.ack && x.publicMobile === String(p.mobile));
    check(g, 'Enter the mobile number used for this grievance');
    useOtp(`public:${p.mobile}`, p.code);
    appeal(g!, text(p.text));
    return { ok: true };
  },
  'grievance.raise': ({ p, by }) => {
    const a = account(by);
    const name = a.orgId ? org(a.orgId).name : a.name;
    const g = fileGrievance(p, { name, id: a.orgId ?? (a.role === 'state' ? `state:${a.state}` : a.id), role: a.role, language: a.language });
    return { ack: g.ack };
  },
  'grievance.reply': ({ p, by }) => {
    const g = db.grievances.find((x) => x.id === p.id); check(g, 'Not found', 404);
    const a = handlerUser(by, g!);
    check(g!.status === 'Open' && text(p.text), 'Write the reply');
    g!.status = g!.handler === 'State appeals committee' ? 'Closed' : 'Replied';
    g!.reply = { on: db.today, text: text(p.text) };
    if (g!.status === 'Closed') g!.decision = g!.reply;
    if (g!.raisedById) notify(g!.raisedById, 'Grievance reply', `${g!.ack}: ${text(p.text, 120)}`, '/grievances', { dueOn: after(DAYS.appeal) });
    log(a.name, `${g!.ack} replied`);
    return { ok: true };
  },
  'grievance.appeal': ({ p, by }) => {
    const a = account(by);
    const g = db.grievances.find((x) => x.id === p.id); check(g, 'Not found', 404);
    check(g!.raisedById === (a.orgId ?? a.id), 'Only the person who raised it can appeal', 403);
    appeal(g!, text(p.text));
    return { ok: true };
  },
  'grievance.decide': ({ p, by }) => {
    const g = db.grievances.find((x) => x.id === p.id); check(g, 'Not found', 404);
    const a = handlerUser(by, g!);
    check(g!.status === 'Appealed' && text(p.text), 'Write the decision with reasons');
    g!.status = 'Closed'; g!.decision = { on: db.today, text: text(p.text) };
    if (g!.raisedById) notify(g!.raisedById, 'Appeal decided', `${g!.ack}: ${text(p.text, 120)}`, '/grievances');
    log(a.name, `${g!.ack} closed`);
    return { ok: true };
  },
  'grievance.close': ({ p, by }) => {
    const g = db.grievances.find((x) => x.id === p.id); check(g, 'Not found', 404);
    handlerUser(by, g!);
    check(g!.status === 'Replied' && db.today > addAppeal(g!), `It can be closed after the ${DAYS.appeal}-day appeal time`);
    g!.status = 'Closed'; g!.decision = g!.reply;
    return { ok: true };
  },

  'action.start': ({ p, by }) => {
    const a = account(by); role(a, 'state');
    const o = org(String(p.ngoId)); check(o.type === 'ngo', 'Choose an NGO');
    const step = Number(p.step) as ActionStep['step'];
    const def = ACTION_STEPS.find((s) => s.step === step); check(def, 'Choose the step');
    check(text(p.proof), 'Proof is mandatory');
    if (step === 5) check(p.hearing === true && text(p.until, 10) > db.today, 'A ban needs a hearing and a period');
    const x: ActionStep = { id: nextId('act'), ngoId: o.id, state: a.state!, step, proof: text(p.proof), on: db.today, replyBy: step <= 2 ? after(step === 1 ? 10 : DAYS.notice) : undefined, decision: step >= 3 ? text(p.decision) : undefined, status: step >= 3 ? 'Decided' : 'Open' };
    if (step >= 3) check(x.decision, 'The decision comes in writing with reasons');
    db.actions.unshift(x);
    if (step === 3) { o.status = 'Paused'; if ((o.tier ?? 4) < 4) o.tier = ((o.tier ?? 4) + 1) as 1 | 2 | 3 | 4; }
    if (step === 4) o.status = 'Removed';
    if (step === 5) { o.status = 'Banned'; o.banUntil = text(p.until, 10); }
    if (step >= 3) db.connections.filter((c) => c.ngoId === o.id && c.status === 'Active').forEach((c) => { c.status = 'On hold'; notify([c.funderId, `state:${c.state}`], 'Payments stopped', `${c.number}: ${def!.name}.`, `/connections/${c.id}`, { urgent: true }); });
    notify([o.id, ...new Set(db.connections.filter((c) => c.ngoId === o.id).map((c) => c.funderId)), `state:${a.state}`], 'Warning step changes', `${o.name}: step ${step}, ${def!.name}.`, '/grievances', { dueOn: x.replyBy });
    if (step >= 3) notify('ministry', 'Warning step changes', `${o.name}: ${def!.name} by ${a.state}.`, '/grievances');
    o.history.unshift({ at: db.today, text: `Action step ${step} (${def!.name}) in ${a.state}` });
    log(a.name, `${o.name}: action step ${step}`);
    rescore(o); tick();
    return { ok: true };
  },
  'action.reply': ({ p, by }) => {
    const a = account(by); role(a, 'ngo');
    const x = db.actions.find((y) => y.id === p.id && y.ngoId === a.orgId); check(x && x.status === 'Open' && text(p.text), 'Write your reply');
    x!.reply = text(p.text); x!.status = 'Replied';
    notify(`state:${x!.state}`, 'Reply to action', text(p.text, 120), '/grievances');
    return { ok: true };
  },
  'action.decide': ({ p, by }) => {
    const a = account(by); role(a, 'state');
    const x = db.actions.find((y) => y.id === p.id && y.state === a.state); check(x && x.status !== 'Closed', 'Not found');
    check(text(p.text), 'The decision comes in writing with reasons');
    x!.decision = text(p.text); x!.status = p.close ? 'Closed' : 'Decided';
    if (p.close && x!.step === 3) { const o = org(x!.ngoId); o.status = 'Approved'; db.connections.filter((c) => c.ngoId === o.id && c.status === 'On hold').forEach((c) => (c.status = 'Active')); }
    notify(x!.ngoId, 'Decision on action', text(p.text, 160), '/grievances');
    rescore(org(x!.ngoId));
    return { ok: true };
  },
  'action.appeal': ({ p, by }) => {
    const a = account(by); role(a, 'ngo');
    const x = db.actions.find((y) => y.id === p.id && y.ngoId === a.orgId); check(x && x.step >= 3 && !x.appeal, 'Steps 3 to 5 can be appealed once');
    check(db.today <= after(0) && text(p.text) && x!.on >= after(-DAYS.actionAppeal), `Appeal within ${DAYS.actionAppeal} days`);
    x!.appeal = { text: text(p.text), on: db.today }; x!.status = 'Appealed';
    notify(`state:${x!.state}`, 'Appeal made', 'The State appeals committee decides. The penalty stays unless it says otherwise.', '/grievances');
    return { ok: true };
  },
  'action.appealDecide': ({ p, by }) => {
    const a = account(by); role(a, 'state');
    const x = db.actions.find((y) => y.id === p.id && y.state === a.state); check(x?.appeal && x.status === 'Appealed' && text(p.text), 'Write the committee’s decision');
    x!.appeal!.outcome = `${p.lift ? 'Penalty lifted' : 'Penalty stays'} — ${text(p.text)}`;
    x!.status = p.lift ? 'Closed' : 'Decided';
    if (p.lift) { const o = org(x!.ngoId); o.status = 'Approved'; db.connections.filter((c) => c.ngoId === o.id && c.status === 'On hold').forEach((c) => (c.status = 'Active')); }
    notify(x!.ngoId, 'Appeal decided', x!.appeal!.outcome, '/grievances');
    return { ok: true };
  },

  'tier.yearly': ({ p, by }) => {
    const a = account(by); role(a, 'ngo');
    const o = org(a.orgId!); check(o.status === 'Approved', 'Only approved NGOs');
    const income = Number(p.income), run = Number(p.crechesRun);
    check(income >= 0 && run >= 0, 'Enter income and creches run');
    o.form = { ...o.form, income3: o.form.income2, income2: o.form.income1, income1: income, crechesRun: run };
    const eligible = tierFor(o)!;
    if (eligible < o.tier!) { const q = db.actions.some((x) => x.ngoId === o.id && x.step >= 1 && x.status !== 'Closed'); if (!q && (o.score ?? 0) >= 75) { o.tier = eligible; o.history.unshift({ at: db.today, text: `Moved up to Tier ${eligible}` }); } }
    if (eligible > o.tier!) notify(`state:${o.state}`, 'Tier conditions no longer met', `${o.name} now meets Tier ${eligible} only. The State decides whether to move it down.`, '/scores');
    o.history.unshift({ at: db.today, text: `Yearly update: income and creches run (meets Tier ${eligible})` });
    return { eligible };
  },
  'tier.move': ({ p, by }) => {
    const a = account(by); role(a, 'state');
    const o = org(String(p.ngoId)); check(o.type === 'ngo' && o.tier, 'Choose an NGO');
    const tier = Number(p.tier) as 1 | 2 | 3 | 4;
    check(TIERS.some((t) => t.tier === tier) && tier !== o.tier && text(p.reason), 'Choose a different Tier and give the reason');
    o.history.unshift({ at: db.today, text: `Tier ${o.tier} to ${tier} by ${a.name}: ${text(p.reason)}` });
    o.tier = tier;
    notify(o.id, 'Tier or score changes', `Tier ${tier}: ${text(p.reason)}`, '/scores');
    log(a.name, `${o.name}: Tier ${tier}`);
    return { ok: true };
  },

  'ratecard.set': ({ p, by }) => {
    const a = account(by); role(a, 'ministry');
    const cost = p.crecheCost as Record<CrecheType, number>;
    check(CRECHE_TYPES.every((t) => Number(cost?.[t.id]) >= 100000) && Number(p.auditVisitFee) > 0 && Number(p.auditReportFee) > 0 && text(p.effectiveOn, 10) >= db.today, 'Enter every amount and an effective date from today');
    db.rate = { crecheCost: Object.fromEntries(CRECHE_TYPES.map((t) => [t.id, Number(cost[t.id])])) as Record<CrecheType, number>, auditVisitFee: Number(p.auditVisitFee), auditReportFee: Number(p.auditReportFee), effectiveOn: text(p.effectiveOn, 10), version: db.rate.version + 1 };
    log(a.name, `Rate card version ${db.rate.version}; running connections keep their cost`);
    return { ok: true };
  },
  'guideline.save': ({ p, by }) => {
    const a = account(by); role(a, 'ministry');
    check(text(p.title, 120) && text(p.text, 3000) && text(p.startsOn, 10), 'Title, text and start date are needed');
    const version = db.guidelines.filter((g) => g.title === text(p.title, 120)).length + 1;
    db.guidelines.unshift({ id: nextId('gl'), title: text(p.title, 120), text: text(p.text, 3000), version, startsOn: text(p.startsOn, 10) });
    log(a.name, `Guideline “${text(p.title, 60)}” version ${version}`);
    return { ok: true };
  },
  'preset.save': ({ p, by }) => {
    const a = account(by); role(a, 'ministry', 'state', 'ngo', 'funder');
    check(text(p.name, 80) && text(p.hours) && text(p.meals) && text(p.ageGroup) && text(p.staff) && text(p.building), 'Fill every preset field');
    check(Number(p.cost) >= 100000, 'Enter the yearly cost of one creche');
    check(!/^[0-5] hour/.test(String(p.hours)), 'A preset cannot fall below the minimum standard (at least 6 hours)');
    db.presets.unshift({ id: nextId('pre'), name: text(p.name, 80), type: p.type as CrecheType, hours: text(p.hours), meals: text(p.meals), ageGroup: text(p.ageGroup), staff: text(p.staff), building: text(p.building), cost: Number(p.cost), extra: text(p.extra), savedBy: a.orgId ? org(a.orgId).name : a.name, version: 1, status: a.role === 'ministry' ? 'Approved' : 'Draft' });
    if (a.role !== 'ministry') notify('ministry', 'Preset to issue', `${text(p.name, 80)} (${typeName(p.type as CrecheType)})`, '/ministry');
    return { ok: true };
  },
  'preset.status': ({ p, by }) => {
    const a = account(by); role(a, 'ministry');
    const x = db.presets.find((y) => y.id === p.id); check(x, 'Not found', 404);
    x!.status = p.status === 'Retired' ? 'Retired' : 'Approved';
    return { ok: true };
  },
  'rules.save': ({ p, by }) => {
    const a = account(by); role(a, 'ministry');
    const distance = p.distance as RuleVersion['distance'], weights = p.weights as Record<string, number>;
    check(CRECHE_TYPES.every((t) => Number(distance?.[t.id]) > 0) && Object.values(weights).every((w) => Number(w) >= 0) && text(p.startsOn, 10) >= db.today, 'Check limits, weights and the start date');
    db.rules.forEach((r) => (r.status = 'Retired'));
    db.rules.unshift({ id: nextId('rule'), version: db.rules.length + 1, startsOn: text(p.startsOn, 10), status: 'Active', distance, weights: Object.fromEntries(Object.entries(weights).map(([k, v]) => [k, Number(v)])), funderWeights: text(p.funderWeights, 200) || 'To be set by the Ministry' });
    log(a.name, `Rule version ${db.rules.length} issued`);
    return { ok: true };
  },
  'notice.read': ({ p, by }) => {
    const a = account(by);
    const mine = new Set([a.id, a.orgId, a.role === 'worker' ? `worker:${a.orgId}` : '', a.role === 'state' ? `state:${a.state}` : '', a.role === 'ministry' ? 'ministry' : '']);
    db.notices.filter((n) => mine.has(n.to) && (!p.id || n.id === p.id)).forEach((n) => (n.read = true));
    return { ok: true };
  },
};

function addAppeal(g: Grievance) { return g.reply ? new Date(Date.parse(g.reply.on + 'T00:00:00Z') + DAYS.appeal * 86400000).toISOString().slice(0, 10) : db.today; }
function appeal(g: Grievance, reason: string) {
  check(g.status === 'Replied', 'An appeal follows a reply');
  check(db.today <= addAppeal(g), `Appeal within ${DAYS.appeal} days of the reply`);
  check(reason, 'Say why you appeal');
  g.status = 'Appealed';
  g.appeal = { on: db.today, text: reason, decideBy: after(DAYS.appeal) };
  if (g.handler === 'State officer') g.handler = 'State appeals committee';
  notify(g.handler === 'Ministry Administrator' ? 'ministry' : `state:${g.state}`, 'Appeal made', `${g.ack}: decide within ${DAYS.appeal} days.`, '/grievances', { dueOn: g.appeal.decideBy });
}
