// What each signed-in user may see (Annexure A: Who sees what), with their tasks and numbers.
import { CHILDREN_PER_CRECHE, ONBOARDING, REGISTRATION, money } from '../shared/frs.js';
import type { Account, Connection, FormData, Insight, Org, PublicInfo, Snapshot, Task } from '../shared/types.js';
import { childrenReached, creditLevel, missingDates, onTimeShare, openCreches } from './rules.js';
import { addresses, db } from './store.js';

const pick = (f: FormData, keys: string[]) => Object.fromEntries(keys.filter((k) => f[k] !== undefined).map((k) => [k, f[k]])) as FormData;
const PUBLIC_NGO = ['orgType', 'state', 'district', 'years', 'csrYears', 'crechesRun', 'capacity', 'types', 'languages', 'workStates'];
const incomeBand = (f: FormData) => {
  const avg = (Number(f.income1) + Number(f.income2) + Number(f.income3)) / 3 || 0;
  return avg >= 100000000 ? '₹10 crore or more' : avg >= 30000000 ? '₹3–10 crore' : avg >= 5000000 ? '₹50 lakh–3 crore' : '₹20–50 lakh';
};
const mask = (v: unknown) => (v ? `XXXX${String(v).slice(-4)}` : undefined);

const MONEY = ['income1', 'income2', 'income3', 'grants'];
const BANK = ['bankName', 'account', 'account2', 'ifsc'];
const CONTACT = ['signName', 'signRole', 'signEmail', 'signMobile', 'csrContact', 'finContact'];
const documentKeys = (o: Org) => REGISTRATION[o.type].flatMap((s) => s.fields).filter((f) => f.type === 'file').map((f) => f.key);
const contactKeys = (o: Org) => (o.type === 'agency' ? [] : ONBOARDING[o.type].filter((s) => s.title === 'Governance contacts').flatMap((s) => s.fields.map((f) => f.key)));
const without = (f: FormData, keys: string[]) => Object.fromEntries(Object.entries(f).filter(([k]) => !keys.includes(k))) as FormData;

/** the profile with documents, money figures, bank details and contacts taken out */
function open(o: Org): Org {
  return { ...o, form: without(o.form, [...documentKeys(o), ...MONEY, ...BANK, ...CONTACT]), onboarding: o.onboarding ? without(o.onboarding, contactKeys(o)) : undefined, bankChange: o.bankChange ? { ...o.bankChange, account: '', ifsc: '', bankName: '', cheque: '' } : undefined };
}

/** the restricted details this viewer may open, following Annexure A; null when they may not */
export function restrictedForm(a: Account, o: Org): { form: FormData; what: string; bankChange?: Org['bankChange'] } | null {
  const full = { ...o.form, account: mask(o.form.account) ?? '', account2: undefined } as unknown as FormData;
  const change = o.bankChange ? { ...o.bankChange, account: mask(o.bankChange.account)! } : undefined;
  if (a.orgId === o.id) return a.role === 'worker' ? null : { form: full, what: 'Own details', bankChange: change };
  if (a.role === 'ministry') return { form: full, what: 'Documents, money figures, contacts and bank details (partly hidden)', bankChange: change };
  if (a.role === 'state') return o.type === 'ngo' && o.state === a.state ? { form: without(o.form, BANK), what: 'Documents, money figures and contacts' } : null;
  if (!connected(a, o.id)) return null;
  if (a.role === 'funder' && o.type === 'ngo') return { form: pick(o.form, [...BANK.filter((k) => k !== 'account2'), ...CONTACT]), what: 'Bank details and contacts' };
  if (a.role === 'agency' && o.type === 'ngo') return { form: without(o.form, ['account2']), what: 'Documents, money figures, contacts and bank details' };
  return null;
}

function connected(a: Account, orgId: string) {
  return db.connections.some((c) => (c.ngoId === orgId && (c.funderId === a.orgId || c.agencyId === a.orgId)) || (c.funderId === orgId && (c.ngoId === a.orgId || c.agencyId === a.orgId)));
}

/** the profile of another organisation, cut down to what this viewer may see */
function visibleOrg(a: Account, o: Org): Org | null {
  if (o.id === a.orgId) return { ...o, form: { ...o.form, account: mask(o.form.account), account2: mask(o.form.account2) } };
  const base: Org = { ...o, form: {}, history: [], reviewComments: '', flags: [], onboarding: undefined, bankChange: undefined };
  if (a.role === 'ministry') return open(o);
  if (a.role === 'state') {
    if (o.type === 'ngo') {
      if (o.state === a.state) return { ...open(o), reviewComments: '', bankChange: undefined };
      return { ...base, form: pick(o.form, PUBLIC_NGO), scoreParts: undefined, quarters: undefined, bankChange: undefined };
    }
    if (o.type === 'funder') return { ...base, bankChange: undefined, form: pick(o.form, ['orgType', 'state', 'credit']), onboarding: o.onboarding ? { prefStates: o.onboarding.prefStates, childcare: o.onboarding.childcare } : undefined };
    return { ...base, form: pick(o.form, ['orgType', 'workStates', 'languages']) };
  }
  if (o.type === 'ngo') {
    if (o.status !== 'Approved' && !connected(a, o.id)) return null;
    if (a.role === 'funder') {
      const linked = connected(a, o.id);
      return { ...base, form: { ...pick(o.form, linked ? [...PUBLIC_NGO, 'csr1'] : PUBLIC_NGO), incomeRange: incomeBand(o.form), documents: 'Checked' }, scoreParts: o.scoreParts, history: o.history.filter((h) => h.text.startsWith('Action')), bankChange: linked && o.bankChange ? { bankName: '', account: '', ifsc: '', cheque: '', on: o.bankChange.on, status: o.bankChange.status } : undefined };
    }
    if (a.role === 'agency' && connected(a, o.id)) return open(o);
    // other NGOs see name, district, Tier and score only
    return { ...base, form: { district: o.district }, scoreParts: undefined, quarters: undefined };
  }
  if (o.type === 'funder') {
    if (connected(a, o.id)) return { ...base, form: pick(o.form, ['orgType', 'state']) };
    if (a.role === 'ngo' && o.form.credit === 'Named') return base;
    return null;
  }
  return connected(a, o.id) || a.role === 'ngo' || a.role === 'funder' ? { ...base, form: pick(o.form, ['workStates']) } : null;
}

export function visibleConnection(a: Account, c: Connection): boolean {
  if (a.role === 'ministry') return true;
  if (a.role === 'state') return c.state === a.state;
  if (a.role === 'ngo' || a.role === 'worker') return c.ngoId === a.orgId;
  if (a.role === 'funder') return c.funderId === a.orgId;
  return c.agencyId === a.orgId || c.audits.some((x) => x.second?.agencyId === a.orgId);
}

function tasks(a: Account, connections: Connection[]): Task[] {
  const out: Task[] = [];
  const add = (title: string, text: string, link: string, dueOn?: string, urgent?: boolean) => out.push({ title, text, link, dueOn, urgent });
  const org = db.orgs.find((o) => o.id === a.orgId);
  const name = (id: string) => db.orgs.find((o) => o.id === id)?.name ?? '';
  if (org && a.role !== 'worker') {
    if (org.status === 'Registered') add('Complete the registration form', 'Save a draft any time, then submit.', '/registration');
    if (org.status === 'Sent Back') add('Correct and resubmit', org.reviewComments, '/registration', undefined, true);
    if ((org.status === 'Approved' || org.status === 'Active') && org.type !== 'agency' && !org.onboardedOn) add('Complete onboarding', 'Funding features stay locked until then.', '/onboarding');
  }
  if (a.role === 'ministry') {
    db.orgs.filter((o) => o.status === 'Being checked').forEach((o) => add(`Check application: ${o.name}`, o.flags.join(' · ') || o.applicationId, `/ministry?org=${o.id}`, o.submittedOn, o.flags.includes('Late review')));
    db.orgs.filter((o) => o.bankChange?.status === 'Waiting').forEach((o) => add(`Check bank change: ${o.name}`, 'The old account stays in use until then', '/ministry', o.bankChange!.on));
    db.presets.filter((p) => p.status === 'Draft').forEach((p) => add(`Issue preset: ${p.name}`, `Saved by ${p.savedBy}`, '/ministry?tab=presets'));
    db.grievances.filter((g) => g.handler === 'Ministry Administrator' && g.status !== 'Closed').forEach((g) => add(`Grievance ${g.ack}`, g.matter, '/grievances', g.replyBy));
    db.ngoRequests.filter((r) => r.status === 'Sent' && r.type !== 'New need').forEach((r) => add(`NGO ${r.type.toLowerCase()}`, r.text, '/ministry?tab=requests'));
  }
  if (a.role === 'state') {
    db.needs.filter((n) => n.state === a.state && n.status === 'Draft').forEach((n) => add(`Publish need: ${n.district}`, `${n.creches} creches in draft`, `/needs/${n.id}`));
    db.ngoRequests.filter((r) => r.state === a.state && r.status === 'Sent' && r.type === 'New need').forEach((r) => add('NGO reported a need', r.text, '/needs'));
    db.grievances.filter((g) => g.state === a.state && g.handler !== 'Ministry Administrator' && (g.status === 'Open' || g.status === 'Appealed')).forEach((g) => add(`Grievance ${g.ack}`, g.matter, '/grievances', g.appeal?.decideBy ?? g.replyBy, g.type === 'Child safety'));
    db.actions.filter((x) => x.state === a.state && (x.status === 'Replied' || x.status === 'Appealed')).forEach((x) => add(`Action step ${x.step}: ${name(x.ngoId)}`, x.status, '/grievances'));
  }
  if (a.role === 'ngo') {
    db.choices.filter((c) => c.ngoId === a.orgId && c.status === 'Chosen').forEach((c) => add('Accept or decline a choice', `${name(c.funderId)} · ${c.creches} creches`, '/match', c.holdUntil, true));
    db.actions.filter((x) => x.ngoId === a.orgId && x.status === 'Open').forEach((x) => add(`Reply to action step ${x.step}`, x.proof, '/grievances', x.replyBy, true));
    if (org?.status === 'Approved' && !db.accounts.some((u) => u.role === 'worker' && u.orgId === a.orgId)) add('Set up the creche worker login', 'One login for all your creches.', '/profile');
  }
  if (a.role === 'funder') db.choices.filter((c) => c.funderId === a.orgId && c.status === 'Declined' && c.holdUntil >= db.today).forEach((c) => add('Choose another NGO', 'Creches are held for you.', `/needs/${c.needId}`, c.holdUntil, true));
  for (const c of connections) {
    const link = `/connections/${c.id}`;
    const t = (title: string, due?: string, urgent?: boolean, tab = '') => add(title, c.number, link + tab, due, urgent);
    const party = a.role === 'funder' ? 'funder' : a.role === 'ngo' ? 'ngo' : a.role === 'state' ? 'state' : null;
    if (c.status === 'Issued' && party && !c.signatures[party]) t('Sign the agreement', c.signBy, true);
    if (c.status === 'Active') {
      if (party && c.amendments.some((m) => !m.signatures[party])) t('Sign an amendment');
      for (const p of c.payments) {
        if (a.role === 'funder' && p.dueOn && (p.status === 'Promised' || p.status === 'Late') && (p.part !== 4 || c.closing.signedOn)) t(`Pay ${money(p.amount)}`, p.dueOn, p.status === 'Late', '?tab=payments');
        if ((a.role === 'ngo' || a.role === 'funder') && p.part > 1 && p.part < 4 && p.dueOn && !p.release[a.role]) t(`Sign release note, part ${p.part}`, p.dueOn, false, '?tab=payments');
        if (a.role === 'ngo' && p.status === 'Marked paid') t(`Confirm receipt of ${money(p.amount)}`, undefined, true, '?tab=payments');
        if (a.role === 'state' && p.status === 'Disputed') t('Decide a payment dispute', undefined, true, '?tab=payments');
        if (a.role === 'agency' && p.status === 'Received') t('Match a payment with the bank statement', undefined, false, '?tab=payments');
      }
      if (a.role === 'ngo' && !c.startReport) t('Register creches and send the start report', undefined, false, '?tab=delivery');
      if (a.role === 'state' && c.startReport && !c.startConfirmedOn) t('Confirm the creches are running', undefined, true, '?tab=delivery');
      if (a.role === 'ngo') c.reports.filter((r) => ['Due', 'Late', 'Returned'].includes(r.status)).forEach((r) => t(`Submit ${r.period}`, r.dueOn, r.status !== 'Due', '?tab=delivery'));
      if (a.role === 'state') c.reports.filter((r) => r.status === 'Submitted').forEach((r) => t(`Review ${r.period}`, undefined, false, '?tab=delivery'));
      if (a.role === 'agency') {
        if (c.agencyId === a.orgId && c.declaration === 'Pending') t('Declare no personal interest', undefined, true, '?tab=audit');
        else if (c.agencyId === a.orgId) c.audits.filter((x) => x.status === 'Planned').forEach((x) => t(`${x.quarter} audit`, undefined, false, '?tab=audit'));
        c.audits.filter((x) => x.status === 'Disputed' && x.second?.agencyId === a.orgId).forEach(() => t('Check a disputed audit', undefined, true, '?tab=audit'));
      }
      if (a.role === 'ngo') c.audits.filter((x) => x.status === 'At risk' && !x.fixPlan).forEach((x) => t('Send a fix plan', x.replyBy, true, '?tab=audit'));
      if (a.role === 'state') c.audits.filter((x) => x.fixPlan && !x.planAccepted && x.status === 'At risk').forEach(() => t('Accept a fix plan', undefined, false, '?tab=audit'));
      if (a.role === 'ngo' && c.finalReport && !c.closing.attachedOn) t('Attach closing documents', undefined, false, '?tab=closing');
      if (party && c.closing.attachedOn && !c.closing.signatures[party]) t('Sign the closing certificate', undefined, false, '?tab=closing');
      if (a.role === 'worker') c.crecheList.forEach((k) => {
        if (!k.enrolled) add(`Enter enrolment: ${k.name}`, c.number, '/daily');
        else if (c.startConfirmedOn && !c.daily.some((r) => r.crecheId === k.id && r.date === db.today)) add(`Record today: ${k.name}`, c.number, '/daily', db.today);
      });
    }
    if (a.role === 'funder') c.payments.filter((p) => c.fundingStop?.dues.includes(p.id) && (p.status === 'Promised' || p.status === 'Late')).forEach((p) => t(`Pay dues of ${money(p.amount)}`, p.dueOn, true, '?tab=payments'));
    if (a.role === 'state' && c.status === 'Active' && c.fundingDeclared) t('Record the funding stop and dues', undefined, true, '?tab=payments');
    if (a.role === 'funder' && c.status === 'Active' && c.notified.includes('renewal') && !c.renewal) t('Decide on renewal', c.endsOn, false, '?tab=closing');
  }
  return out.sort((x, y) => Number(!!y.urgent) - Number(!!x.urgent) || (x.dueOn ?? '9').localeCompare(y.dueOn ?? '9')).slice(0, 20);
}

function insights(a: Account, connections: Connection[]): Insight[] {
  const creches = (cs: Connection[]) => cs.reduce((s, c) => s + c.creches, 0);
  const running = connections.filter((c) => c.startConfirmedOn && c.status === 'Active');
  const paid = connections.flatMap((c) => c.payments).filter((p) => p.status === 'Received' || p.status === 'Matched').reduce((s, p) => s + p.amount, 0);
  const needs = db.needs.filter((n) => n.status !== 'Draft' && n.status !== 'Closed' && (a.role !== 'state' || n.state === a.state));
  const unmet = needs.reduce((s, n) => s + openCreches(n), 0);
  const base: Insight[] = [
    { label: 'Creches running', value: creches(running) },
    { label: 'Children covered', value: creches(running) * CHILDREN_PER_CRECHE },
  ];
  if (a.role === 'ministry') return [...base, { label: 'Spend recorded', value: money(paid) }, { label: 'Unmet need (creches)', value: unmet }, { label: 'Applications to check', value: db.orgs.filter((o) => o.status === 'Being checked').length }, { label: 'Grievances open', value: db.grievances.filter((g) => g.status !== 'Closed').length }];
  if (a.role === 'state') return [...base, { label: 'Open needs', value: needs.filter((n) => openCreches(n) > 0).length }, { label: 'Funding gap', value: money(needs.reduce((s, n) => s + openCreches(n) * db.rate.crecheCost[n.type], 0)) }, { label: 'Grievances open', value: db.grievances.filter((g) => g.state === a.state && g.status !== 'Closed').length }];
  if (a.role === 'funder') { const kids = childrenReached(a.orgId!); return [{ label: 'Connections', value: connections.length }, { label: 'Paid and received', value: money(paid) }, { label: 'Children reached', value: kids }, { label: 'On-time payment', value: `${onTimeShare(a.orgId!)}%` }, { label: 'Public credit', value: creditLevel(kids) || 'Not yet' }]; }
  const o = db.orgs.find((x) => x.id === a.orgId);
  if (a.role === 'ngo') return [{ label: 'Tier', value: o?.tier ?? '—' }, { label: 'Performance score', value: o?.score ?? '—' }, ...base, { label: 'Open needs in all States', value: unmet }];
  if (a.role === 'agency') return [{ label: 'Assigned connections', value: connections.length }, { label: 'Audits filed', value: connections.flatMap((c) => c.audits).filter((x) => x.on).length }, { label: 'Fee per visit', value: money(db.rate.auditVisitFee) }, { label: 'Fee per report', value: money(db.rate.auditReportFee) }];
  return [{ label: 'Creches', value: connections.reduce((s, c) => s + c.crecheList.length, 0) }, { label: 'Missing days (last 7)', value: connections.reduce((s, c) => s + c.crecheList.reduce((t, k) => t + missingDates(c, k.id).length, 0), 0) }];
}

export function snapshot(a: Account | null): Snapshot {
  const empty: Snapshot = { today: db.today, me: null, org: null, orgs: [], needs: [], ngoRequests: [], requests: [], choices: [], connections: [], grievances: [], actions: [], notices: [], presets: [], guidelines: db.guidelines, rules: [], rate: db.rate, users: [], log: [], tasks: [], insights: [], views: [] };
  if (!a) {
    // the public page needs names to raise a grievance against, and nothing else
    return { ...empty, orgs: db.orgs.filter((o) => (o.type === 'ngo' && o.status === 'Approved') || (o.type === 'agency' && o.status === 'Approved')).map((o) => ({ ...o, form: {}, history: [], reviewComments: '', flags: [], onboarding: undefined, scoreParts: undefined, score: undefined, applicationId: '' })) };
  }
  const connections = db.connections.filter((c) => visibleConnection(a, c));
  const mine = a.orgId;
  const needs = db.needs.filter((n) => (a.role === 'state' && n.state === a.state) || a.role === 'ministry' || (n.status !== 'Draft' && (a.role !== 'state'))).map((n) => ({ ...n, openCreches: openCreches(n, a.role === 'funder' ? mine : undefined) }));
  const own = db.orgs.find((o) => o.id === mine) ?? null;
  const addr = new Set(addresses(a));
  const worker = a.role === 'worker';
  return {
    ...empty,
    me: a,
    org: own && !worker ? visibleOrg(a, own) : own ? { ...own, form: {}, history: [], onboarding: undefined, reviewComments: '' } : null,
    orgs: worker ? [] : db.orgs.map((o) => visibleOrg(a, o)).filter((o): o is Org => !!o),
    needs: worker ? [] : needs,
    ngoRequests: db.ngoRequests.filter((r) => a.role === 'ministry' || r.ngoId === mine || (a.role === 'state' && r.state === a.state)),
    requests: db.requests.filter((r) => a.role === 'funder' || a.role === 'ministry' || r.ngoId === mine || (a.role === 'state' && db.needs.find((n) => n.id === r.needId)?.state === a.state)),
    choices: db.choices.filter((c) => a.role === 'ministry' || c.ngoId === mine || c.funderId === mine || (a.role === 'state' && db.needs.find((n) => n.id === c.needId)?.state === a.state)),
    // a creche worker sees and enters records only for the creches of their NGO
    connections: worker ? connections.map((c) => ({ ...c, payments: [], log: [], comments: [], audits: [], reports: [], bankAccount: undefined, fundingStop: undefined, fundingDeclared: undefined }))
      : a.role === 'state' ? connections.map((c) => ({ ...c, bankAccount: undefined })) : connections,
    views: worker ? [] : a.role === 'ministry' ? db.views.slice(0, 120) : db.views.filter((v) => !!mine && v.orgIds.includes(mine)).slice(0, 60),
    grievances: db.grievances.filter((g) => a.role === 'ministry' || (a.role === 'state' && g.state === a.state) || g.raisedById === (mine ?? a.id) || g.againstId === mine).map((g) => ({ ...g, publicMobile: g.publicMobile ? mask(g.publicMobile) : undefined })),
    actions: db.actions.filter((x) => a.role === 'ministry' || (a.role === 'state' && (x.state === a.state || x.step === 5)) || x.ngoId === mine || (a.role === 'funder' && connections.some((c) => c.ngoId === x.ngoId))),
    notices: db.notices.filter((n) => addr.has(n.to)).slice(0, 60),
    presets: db.presets.filter((p) => p.status === 'Approved' || a.role === 'ministry' || p.savedBy === (own?.name ?? a.name)),
    rules: db.rules,
    users: a.role === 'ministry' ? db.accounts : mine && !worker && (!a.permission || a.permission === 'Administrator') ? db.accounts.filter((u) => u.orgId === mine) : [],
    log: a.role === 'ministry' ? db.log.slice(0, 80) : [],
    tasks: tasks(a, connections),
    insights: insights(a, connections),
  };
}

export function publicInfo(): PublicInfo {
  const live = db.needs.filter((n) => n.status !== 'Draft' && n.status !== 'Closed');
  const running = db.connections.filter((c) => c.status === 'Active' && c.startConfirmedOn).reduce((s, c) => s + c.creches, 0);
  const funderCredit = db.orgs.filter((o) => o.type === 'funder' && o.form.credit === 'Named' && onTimeShare(o.id) >= 90)
    .map((o) => ({ name: o.name, children: childrenReached(o.id), level: creditLevel(childrenReached(o.id)) })).filter((x) => x.level);
  return { today: db.today, needs: live.filter((n) => openCreches(n) > 0).length, creches: live.reduce((s, n) => s + openCreches(n), 0), running, children: running * CHILDREN_PER_CRECHE, ngos: db.orgs.filter((o) => o.type === 'ngo' && o.status === 'Approved').length, funders: db.orgs.filter((o) => o.type === 'funder' && o.status === 'Active').length, states: [...new Set(live.map((n) => n.state))], funderCredit };
}
