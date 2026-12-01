// Business rules of the FRS: Tiers, matching, holds, payments, scores and the daily clock.
import { CHILDREN_PER_CRECHE, CREDIT_LEVELS, DAYS, QUARTER_WEIGHTS, SCORE_PARTS, STATE_CODE, TIERS, addDays, daysBetween, money, typeName } from '../shared/frs.js';
import { haversineKm, PLACES } from '../shared/geo.js';
import type { Choice, Connection, MatchRow, Need, Org, Payment } from '../shared/types.js';
import { after, connLog, db, needById, nextId, notify } from './store.js';

const num = (v: unknown) => Number(v) || 0;
export const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : String(v ?? '').split(',').map((s) => s.trim()).filter(Boolean));
export const activeRule = () => db.rules.find((r) => r.status === 'Active') ?? db.rules[0];

export function income3(o: Org) {
  return (num(o.form.income1) + num(o.form.income2) + num(o.form.income3)) / 3;
}
/** highest Tier whose conditions on years, creches run (or a mentor NGO for Starter) and income are all met */
export function tierFor(o: Org): 1 | 2 | 3 | 4 | undefined {
  return TIERS.find((t) => num(o.form.years) >= t.years && (num(o.form.crechesRun) >= t.creches || (t.tier === 4 && !!o.form.mentorConsent)) && income3(o) >= t.income)?.tier ?? (num(o.form.years) >= 3 ? 4 : undefined);
}

export const liveConnections = (needId: string) => db.connections.filter((c) => c.needId === needId && (c.status === 'Issued' || c.status === 'Active' || c.status === 'On hold'));
/** a choice holds creches until it is signed or its hold runs out */
export const heldChoices = (needId: string) => db.choices.filter((c) => c.needId === needId && (c.status === 'Chosen' || ((c.status === 'Declined' || c.status === 'Expired') && c.holdUntil >= db.today)));

export function openCreches(n: Need, forFunder?: string) {
  const taken = liveConnections(n.id).reduce((s, c) => s + c.creches, 0)
    + heldChoices(n.id).filter((c) => !(forFunder && c.funderId === forFunder && c.status !== 'Chosen')).reduce((s, c) => s + c.creches, 0);
  return Math.max(0, n.creches - taken);
}

export function refreshNeed(n: Need) {
  if (n.status === 'Draft' || n.status === 'Closed') return;
  const cs = liveConnections(n.id);
  const taken = cs.reduce((s, c) => s + c.creches, 0);
  if (taken >= n.creches) n.status = cs.every((c) => c.startConfirmedOn) ? 'Running' : 'Filled';
  else n.status = taken > 0 ? 'Partly filled' : 'Open';
}

export function refreshRequests(needId?: string) {
  for (const r of db.requests) {
    if (r.status === 'Withdrawn' || (needId && r.needId !== needId)) continue;
    r.funded = db.choices.filter((c) => c.requestId === r.id && (c.status === 'Chosen' || c.status === 'Accepted'))
      .filter((c) => { const x = db.connections.find((k) => k.choiceId === c.id); return !x || x.status !== 'Ended'; })
      .reduce((s, c) => s + c.creches, 0);
    r.status = r.funded >= r.creches ? 'Funded' : r.funded > 0 ? 'Partly funded' : 'Open';
  }
}

/** creches checked by the Ministry or a State, or already audited on the platform */
export function checkedCreches(o: Org) {
  const audited = db.connections.filter((c) => c.ngoId === o.id && c.audits.some((a) => a.status === 'Passed')).reduce((s, c) => s + c.creches, 0);
  return Math.min(num(o.form.crechesRun), Math.max(o.checkedCreches ?? 0, audited));
}

export const runningCreches = (ngoId: string) => db.connections.filter((c) => c.ngoId === ngoId && (c.status === 'Active' || c.status === 'Issued')).reduce((s, c) => s + c.creches, 0);
export const openWarning = (ngoId: string, state?: string) => db.actions.find((a) => a.ngoId === ngoId && a.step >= 2 && a.status !== 'Closed' && (!state || a.state === state || a.step >= 3));

export function documentProblem(o: Org): string {
  for (const [k, label] of [['a12Valid', '12A'], ['g80Valid', '80G']]) if (!o.form[k] || String(o.form[k]) < db.today) return `Renew ${label}`;
  if (!o.form.csr1 || !o.form.regCert) return 'Registration or CSR-1 is missing';
  if (!o.form.accounts) return 'Latest audit is missing';
  return '';
}

function distanceKm(o: Org, n: Need) {
  const centres = [{ lat: o.lat ?? 20, lng: o.lng ?? 80 }];
  for (const p of PLACES) if (String(o.form.centres ?? '').includes(p.name)) centres.push(p);
  return Math.round(Math.min(...centres.map((c) => haversineKm(c, n))) * 1.3);
}
export const distanceRange = (km: number, same: boolean) => (same ? 'Same district' : km <= 50 ? 'Within 50 km' : km <= 100 ? 'Within 100 km' : km <= 200 ? 'Within 200 km' : 'Over 200 km');

/** matching checks, then ranking by the weights of the active rule version; the same inputs give the same order */
export function matchNgo(o: Org, n: Need, creches: number): MatchRow {
  const rule = activeRule();
  const km = distanceKm(o, n);
  const tier = o.tier ?? 4;
  const capacity = Math.max(0, num(o.form.capacity) - runningCreches(o.id));
  const run = num(o.form.crechesRun);
  const checked = checkedCreches(o);
  const sameDistrict = o.district === n.district || String(o.form.centres ?? '').includes(n.district);
  const inState = o.state === n.state || String(o.form.centres ?? '').includes(n.state);
  const offered = list(o.form.types).includes(typeName(n.type));
  const allowedType = TIERS.find((t) => t.tier === tier)!.types.includes(n.type);
  const warn = openWarning(o.id, n.state);
  const docs = documentProblem(o);
  const limit = n.distanceKm ?? rule.distance[n.type];
  const check = (name: string, type: 'Must pass' | 'Warning', ok: boolean, message: string) => ({ check: name, type, ok, message: ok ? '' : message });
  const checks = [
    check('Standing', 'Must pass', o.status === 'Approved' && !o.noNewConnections, o.noNewConnections ? 'Score below 50 for two quarters: no new connections' : 'Your approval is on hold, paused, removed or banned'),
    check('Onboarding', 'Must pass', !!o.onboardedOn, 'Onboarding is not complete'),
    check('Documents', 'Must pass', !docs, docs),
    check('CSR eligibility', 'Must pass', !!o.form.csr1 && num(o.form.csrYears) >= 3, 'Not yet eligible for CSR money'),
    check('Creche type', 'Must pass', allowedType && offered, allowedType ? 'This NGO does not offer this creche type' : `This type needs a higher Tier than ${tier}`),
    check('Open warning', 'Must pass', !warn, 'Open notice in this State'),
    check('Capacity', 'Warning', creches <= capacity, `Asks for ${creches}; NGO says it can add ${capacity}`),
    check('Presence in State', 'Warning', inState, `No checked centre in ${n.state}`),
    check('Distance', 'Warning', km <= limit, `${km} km away; limit is ${limit} km`),
  ];
  const parts: [string, number, string][] = [
    ['nearness', sameDistrict ? 1 : Math.max(0, 1 - km / (limit * 3)), sameDistrict ? 'Has a centre in the district' : 'Close to the site'],
    // unchecked creches count half
    ['experience', offered ? Math.min(1, (checked + (run - checked) / 2) / 30) : 0, `${run} creches run, ${checked} checked`],
    ['performance', (o.score ?? 60) / 100, `Performance score ${o.score ?? 60}`],
    ['capacity', Math.min(1, capacity / Math.max(1, creches * 2)) * (o.capacityConfirmed ? 1 : 0.5), `Can still add ${capacity} creches${o.capacityConfirmed ? '' : ' (not yet confirmed)'}`],
    ['community', list(o.form.languages).length > 1 ? 1 : 0.5, 'Works in the local language'],
    ['fairShare', 1 / (1 + runningCreches(o.id) / 10), 'Work is spread across NGOs'],
  ];
  const total = parts.reduce((s, [k]) => s + (rule.weights[k] ?? 0), 0);
  const points = Math.round((parts.reduce((s, [k, v]) => s + v * (rule.weights[k] ?? 0), 0) / total) * 100);
  const reasons = parts.map(([k, v, text]) => ({ text, w: v * (rule.weights[k] ?? 0) })).sort((a, b) => b.w - a.w).slice(0, 3).map((x) => x.text);
  return {
    ngoId: o.id, name: o.name, tier, score: o.score ?? 60, years: num(o.form.years), capacity, distance: distanceRange(km, sameDistrict), distanceKm: km, points,
    label: points >= 70 ? 'Strong' : points >= 50 ? 'Good' : 'Possible', reasons, checks, eligible: checks.every((c) => c.ok || c.type === 'Warning'),
  };
}
export const rank = (rows: MatchRow[]) => rows.sort((a, b) => b.points - a.points || b.score - a.score || a.distanceKm - b.distanceKm || runningCreches(a.ngoId) - runningCreches(b.ngoId) || a.ngoId.localeCompare(b.ngoId));
export const approvedNgos = () => db.orgs.filter((o) => o.type === 'ngo' && o.status === 'Approved');

export function connectionNumber(state: string) {
  const [y, m] = db.today.split('-').map(Number);
  const fy = m >= 4 ? y : y - 1;
  const serial = String(db.connections.length + 141).padStart(6, '0');
  const body = `OC-${STATE_CODE[state] ?? 'IN'}-${String(fy).slice(2)}${String(fy + 1).slice(2)}-${serial}`;
  const letter = 'ABCDEFGHJKLMNPQRSTUVWXY'[[...body].reduce((s, ch, i) => s + ch.charCodeAt(0) * (i + 1), 0) % 23];
  return `${body}-${letter}`;
}

/** 30% at signing, 40% once the State confirms the creche is running, 30% after the first quarterly audit passes; 5% of the last part is held */
export function schedule(total: number): Payment[] {
  const p = (part: Payment['part'], label: string, percent: number): Payment => ({ id: nextId('pay'), part, label, percent, amount: Math.round((total * percent) / 100), status: 'Promised', release: {} });
  return [p(1, 'When the agreement is signed', 30), p(2, 'When the creche is confirmed running', 40), p(3, 'After the first quarterly audit passes', 25), p(4, 'Held until closing', 5)];
}
export const stageReached = (c: Connection, part: number) =>
  part === 1 ? !!c.signedOn : part === 2 ? !!c.startConfirmedOn : part === 3 ? c.audits.some((a) => a.status === 'Passed') : !!c.closing.signedOn;
export function openDue(c: Connection) {
  const planned = c.signedOn ?? c.issuedOn;
  for (const p of c.payments) {
    if (p.dueOn || !stageReached(c, p.part)) continue;
    // a part falls due on the later of the agreement date and the stage check
    const agreementDate = addDays(planned, [0, 30, 120, 0][p.part - 1]);
    p.dueOn = agreementDate > db.today ? agreementDate : db.today;
    notify(c.funderId, 'Payment due', `${c.number}: ${money(p.amount)} (${p.label}) is due.`, `/connections/${c.id}`, { dueOn: p.dueOn });
  }
}

export function assignAgency(c: Connection) {
  const free = db.orgs.filter((o) => o.type === 'agency' && o.status === 'Approved' && !c.excludedAgencies.includes(o.id) && String(o.form.workStates ?? '').includes(c.state));
  const pool = free.length ? free : db.orgs.filter((o) => o.type === 'agency' && o.status === 'Approved' && !c.excludedAgencies.includes(o.id));
  if (!pool.length) { notify('ministry', 'No audit agency free', `${c.number} needs an agency.`, '/ministry'); return; }
  const pick = pool[Math.floor(Math.random() * pool.length)];
  c.agencyId = pick.id;
  c.declaration = 'Pending';
  connLog(c, 'System', `Audit agency ${pick.name} assigned at random`);
  notify(pick.id, 'Connection assigned', `${c.number}: declare that you have no personal interest.`, `/connections/${c.id}`);
}

export function childrenReached(funderId: string) {
  return db.connections.filter((c) => c.funderId === funderId && c.startConfirmedOn).reduce((s, c) => s + c.creches * CHILDREN_PER_CRECHE, 0);
}
export function onTimeShare(funderId: string) {
  const due = db.connections.filter((c) => c.funderId === funderId).flatMap((c) => c.payments).filter((p) => p.dueOn && p.dueOn <= db.today);
  if (!due.length) return 100;
  return Math.round((due.filter((p) => p.paidOn ? p.paidOn <= addDays(p.dueOn!, 7) : daysBetween(p.dueOn!, db.today) <= 7).length / due.length) * 100);
}
export const creditLevel = (children: number) => CREDIT_LEVELS.find((l) => children >= l.min)?.level ?? '';

export const missingDates = (c: Connection, crecheId: string) => {
  const out: string[] = [];
  if (!c.startConfirmedOn) return out;
  for (let i = 7; i >= 1; i--) {
    const d = addDays(db.today, -i);
    if (d < c.startConfirmedOn || new Date(d + 'T00:00:00Z').getUTCDay() === 0) continue;
    if (!c.daily.some((r) => r.crecheId === crecheId && r.date === d)) out.push(d);
  }
  return out;
};

/** calendar quarters counted from year 0, so that quarters can be compared */
export const quarterOf = (date: string) => Number(date.slice(0, 4)) * 4 + Math.floor((Number(date.slice(5, 7)) - 1) / 3);
const quarterLabel = (q: number) => `${['Jan–Mar', 'Apr–Jun', 'Jul–Sep', 'Oct–Dec'][q % 4]} ${Math.floor(q / 4)}`;

/** how well each part of the score was met in one quarter (0 to 1), or undefined when there is no proof */
function quarterValues(o: Org, q: number): number[] | undefined {
  const inQ = (d?: string) => !!d && quarterOf(d) === q;
  const cs = db.connections.filter((c) => c.ngoId === o.id);
  const days = cs.flatMap((c) => c.daily).filter((d) => inQ(d.date));
  const reports = cs.flatMap((c) => c.reports).filter((r) => r.status !== 'Due' && inQ(r.dueOn));
  const audits = cs.flatMap((c) => c.audits).filter((a) => (a.status === 'Passed' || a.status === 'At risk') && inQ(a.on));
  const grievances = db.grievances.filter((g) => g.againstId === o.id && inQ(g.on));
  if (!days.length && !reports.length && !audits.length && !grievances.length) return undefined;
  const share = (a: unknown[], b: unknown[]) => (b.length ? a.length / b.length : 1);
  return [
    share(days.filter((d) => !d.flags.length), days),
    share(reports.filter((r) => r.status === 'Accepted' && r.onTime !== false), reports),
    share(audits.filter((a) => a.status === 'Passed'), audits),
    share(reports.filter((r) => r.wagesPaidOnTime !== false), reports),
    share(grievances.filter((g) => g.status !== 'Open'), grievances),
  ];
}
const total = (values: number[]) => Math.round(SCORE_PARTS.reduce((s, p, i) => s + p.share * values[i], 0));

/** score 0 to 100 from the last four quarters (40, 30, 20 and 10%); a new NGO stays at 60 until its first quarterly review */
export function rescore(o: Org) {
  const cs = db.connections.filter((c) => c.ngoId === o.id);
  const reviewed = cs.some((c) => c.audits.some((a) => a.status === 'Passed' || a.status === 'At risk'));
  if (!reviewed) { o.score = o.score ?? 60; o.quarters = []; o.scoreParts = SCORE_PARTS.map((p) => ({ part: p.part, share: p.share, got: Math.round(p.share * 0.6), howToRegain: p.regain })); return; }
  const now = quarterOf(db.today);
  // quarters without proof are left out and their weight is shared among the others
  const used = QUARTER_WEIGHTS.map((w, back) => ({ q: now - back, w, v: quarterValues(o, now - back) })).filter((x) => x.v);
  if (!used.length) return;
  const weights = used.reduce((s, x) => s + x.w, 0);
  o.quarters = used.map((x) => ({ label: quarterLabel(x.q), weight: Math.round((x.w / weights) * 100), score: total(x.v!) }));
  o.scoreParts = SCORE_PARTS.map((p, i) => ({ part: p.part, share: p.share, got: Math.round((p.share * used.reduce((s, x) => s + x.w * x.v![i], 0)) / weights), howToRegain: p.regain }));
  // a formal notice cuts 10 points until two good quarters have passed
  const penalty = db.actions.some((a) => {
    if (a.ngoId !== o.id || a.step !== 2) return false;
    let good = 0;
    for (let q = quarterOf(a.on) + 1; q < now; q++) { const v = quarterValues(o, q); if (v && total(v) >= 75) good++; }
    return good < 2;
  }) ? 10 : 0;
  o.score = Math.max(0, o.scoreParts.reduce((s, p) => s + p.got, 0) - penalty);
  const reports = cs.flatMap((c) => c.reports).filter((r) => r.status !== 'Due' && daysBetween(r.dueOn, db.today) <= 365);
  o.badges = reports.length >= 3 && reports.filter((r) => r.onTime !== false).length / reports.length >= 0.9 ? ['On-time reporter'] : [];
}

/** automatic moves between Tiers, from the last two completed quarters */
export function reviewTier(o: Org) {
  if (!o.tier) return;
  const now = quarterOf(db.today);
  const last = [now - 1, now - 2].map((q) => quarterValues(o, q)).map((v) => (v ? total(v) : undefined));
  const known = last.every((x) => x !== undefined) && db.connections.some((c) => c.ngoId === o.id && c.audits.some((a) => a.status === 'Passed' || a.status === 'At risk'));
  const low = known && last.every((x) => x! < 50);
  if (low && !o.noNewConnections) {
    o.noNewConnections = true;
    o.history.unshift({ at: db.today, text: 'Score below 50 two quarters in a row: no new connections; current work continues under watch' });
    notify([o.id, `state:${o.state}`], 'No new connections', `${o.name}: score below 50 two quarters in a row.`, '/scores', { urgent: true });
  }
  if (known && !low && o.noNewConnections) { o.noNewConnections = false; o.history.unshift({ at: db.today, text: 'Score recovered: new connections allowed again' }); }
  if (o.tier === 1 || !known || !last.every((x) => x! >= 75)) return;
  const warned = db.actions.some((a) => a.ngoId === o.id && ((a.step >= 2 && daysBetween(a.on, db.today) <= 365) || (a.step >= 1 && a.status !== 'Closed')));
  const passed = db.connections.some((c) => c.ngoId === o.id && c.audits.some((a) => a.status === 'Passed'));
  const fourQuarters = daysBetween(o.tierSince ?? o.approvedOn ?? db.today, db.today) >= 365;
  const next = (o.tier - 1) as 1 | 2 | 3;
  if (warned || !passed || !fourQuarters || (tierFor(o) ?? 4) > next) return;
  o.tier = next; o.tierSince = db.today;
  o.history.unshift({ at: db.today, text: `Moved up to Tier ${next} from the score report` });
  notify([o.id, `state:${o.state}`], 'Tier or score changes', `${o.name} moved up to Tier ${next}.`, '/scores');
}

export function expireChoice(ch: Choice, reason: string) {
  const n = needById(ch.needId);
  ch.status = 'Declined';
  ch.reason = reason;
  ch.holdUntil = after(DAYS.rehold);
  notify(ch.funderId, 'NGO declined or did not reply', `${n.district}: choose another NGO within ${DAYS.rehold} days, then the creches reopen to all.`, '/match', { dueOn: ch.holdUntil });
  refreshRequests(n.id);
}

/** everything that happens because a date has passed */
export function tick() {
  const t = db.today;
  for (const o of db.orgs) {
    if (o.status === 'Being checked' && o.submittedOn) {
      const age = daysBetween(o.submittedOn, t);
      if (age >= DAYS.reviewReminder && !o.flags.includes('reminded')) { o.flags.push('reminded'); notify('ministry', 'Application waiting', `${o.name}: day ${age} of ${DAYS.review}.`, '/ministry'); }
      if (age >= DAYS.review && !o.flags.includes('Late review')) o.flags.push('Late review');
    }
    if (o.type === 'ngo') {
      for (const [k, label] of [['a12Valid', '12A'], ['g80Valid', '80G']]) {
        const v = String(o.form[k] ?? '');
        if (!v || o.status !== 'Approved') continue;
        for (const before of [60, 30, 7]) {
          const mark = `${label}-${before}`;
          if (daysBetween(t, v) <= before && daysBetween(t, v) >= 0 && !o.flags.includes(mark)) { o.flags.push(mark); notify(o.id, 'Document expiring', `Renew ${label} before ${v}. Matching pauses on expiry.`, '/profile', { dueOn: v }); }
        }
      }
    }
  }
  for (const n of db.needs) {
    if (n.status === 'Open' && n.publishedOn && !n.noResponseNotified && daysBetween(n.publishedOn, t) >= DAYS.noResponse && !db.choices.some((c) => c.needId === n.id) && !db.requests.some((r) => r.needId === n.id)) {
      n.noResponseNotified = true;
      notify(`state:${n.state}`, 'Need with no response', `${n.district}, ${n.block}: no response in ${DAYS.noResponse} days.`, `/needs/${n.id}`);
    }
  }
  for (const ch of db.choices) if (ch.status === 'Chosen' && ch.holdUntil < t) expireChoice(ch, 'No reply within 5 days');
  for (const c of db.connections) {
    const link = `/connections/${c.id}`;
    const once = (key: string, fn: () => void) => { if (!c.notified.includes(key)) { c.notified.push(key); fn(); } };
    if (c.status === 'Issued') {
      if (t >= addDays(c.signBy, -(DAYS.sign - DAYS.signReminder)) && t <= c.signBy) once('sign-reminder', () => notify([c.funderId, c.ngoId, `state:${c.state}`], 'Signing reminder', `${c.number}: sign by ${c.signBy}.`, link, { dueOn: c.signBy }));
      if (t > c.signBy) {
        c.status = 'Ended';
        connLog(c, 'System', 'Agreement expired unsigned; the connection is Ended and its number is not used again');
        notify([c.funderId, c.ngoId, `state:${c.state}`], 'Agreement expired', `${c.number}: creches reopen.`, link);
      }
    }
    if (c.status !== 'Active') continue;
    for (const p of c.payments) {
      if (!p.dueOn || p.status === 'Received' || p.status === 'Matched') continue;
      const d = daysBetween(t, p.dueOn);
      if (p.status === 'Promised' || p.status === 'Late') {
        if (d === 7 || d === 1) once(`${p.id}-${d}`, () => notify(c.funderId, 'Payment reminder', `${c.number}: ${money(p.amount)} is due in ${d} day(s).`, link, { dueOn: p.dueOn }));
        if (d < 0) p.status = 'Late';
        if (d <= -7) once(`${p.id}-late`, () => notify(c.funderId, 'Payment late', `${c.number}: ${money(p.amount)} is 7 days late.`, link, { urgent: true }));
        if (d <= -DAYS.paymentLate) once(`${p.id}-state`, () => notify(`state:${c.state}`, 'Payment 21 days late', `${c.number}: creches may reopen.`, link, { urgent: true }));
      }
      if (p.status === 'Marked paid' && p.paidOn && daysBetween(p.paidOn, t) > DAYS.confirmPayment) {
        p.status = 'Disputed';
        p.dispute = { on: t };
        notify([`state:${c.state}`, c.funderId, c.ngoId], 'Payment not confirmed', `${c.number}: no confirmation in ${DAYS.confirmPayment} days; the State decides.`, link, { dueOn: after(DAYS.paymentDispute) });
      }
    }
    if (c.signedOn && !c.startConfirmedOn && daysBetween(c.signedOn, t) >= DAYS.notRunning) once('not-running', () => notify([`state:${c.state}`, c.funderId], 'Creche not running in 90 days', `${c.number}: money is to be returned or moved within 30 days.`, link, { urgent: true }));
    for (const r of c.reports) {
      if (r.status !== 'Due' && r.status !== 'Late') continue;
      const d = daysBetween(t, r.dueOn);
      if (d <= DAYS.reportReminder && d >= 0) once(`${r.id}-soon`, () => notify(c.ngoId, 'Report due', `${c.number}: ${r.period} is due ${r.dueOn}.`, link, { dueOn: r.dueOn }));
      if (d < 0) { r.status = 'Late'; once(`${r.id}-late`, () => notify(`state:${c.state}`, 'Report late', `${c.number}: ${r.period} is late.`, link)); }
    }
    if (daysBetween(t, c.endsOn) <= DAYS.renewalBefore && !c.renewal) once('renewal', () => notify(c.funderId, 'Renewal due', `${c.number} ends ${c.endsOn}. Decide on renewal.`, link, { dueOn: c.endsOn }));
    if (c.closing.attachedOn && !c.closing.signedOn && daysBetween(c.closing.attachedOn, t) > DAYS.closingSign && !c.closing.ministryTold) { c.closing.ministryTold = true; notify('ministry', 'Closing certificate not signed', `${c.number}: unsigned after ${DAYS.closingSign} days.`, link); }
  }
  for (const g of db.grievances) {
    if (g.status === 'Open' && t > g.replyBy && !db.notices.some((n) => n.title === 'Grievance reply overdue' && n.text.includes(g.ack))) notify(g.handler === 'Ministry Administrator' ? 'ministry' : `state:${g.state}`, 'Grievance reply overdue', `${g.ack} is past its reply date.`, '/grievances');
  }
  for (const n of db.needs) refreshNeed(n);
  refreshRequests();
  for (const o of db.orgs) if (o.type === 'ngo' && (o.status === 'Approved' || o.status === 'Paused')) { rescore(o); if (o.status === 'Approved') reviewTier(o); }
}
