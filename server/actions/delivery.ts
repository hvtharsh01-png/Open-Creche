// Agreements, payments, creche delivery, audit and closing of a connection.
import { DAYS, addDays, daysBetween, money } from '../../shared/frs.js';
import type { Account, Audit, Connection, ImpactRow, Party, Signature } from '../../shared/types.js';
import { assignAgency, openDue, refreshNeed, refreshRequests, rescore } from '../rules.js';
import { account, after, check, conn, connLog, db, needById, nextId, notify, org, role } from '../store.js';
import type { Handler } from './index.js';

const text = (v: unknown, max = 600) => String(v ?? '').trim().slice(0, max);
const nameOf = (a: Account) => (a.orgId ? org(a.orgId).name : a.name);
const link = (c: Connection) => `/connections/${c.id}`;
const everyone = (c: Connection) => [c.funderId, c.ngoId, `state:${c.state}`];

/** the signed-in user as a party of this connection */
function party(by: string, c: Connection, ...allowed: Party[]): { a: Account; p: Party } {
  const a = account(by);
  const p: Party | null = a.role === 'funder' && a.orgId === c.funderId ? 'funder' : a.role === 'ngo' && a.orgId === c.ngoId ? 'ngo' : a.role === 'state' && a.state === c.state ? 'state' : null;
  check(p && (!allowed.length || allowed.includes(p)), 'You are not allowed to do this on this connection', 403);
  return { a, p: p! };
}
const signature = (a: Account, method: unknown): Signature => ({ by: nameOf(a), method: method === 'Signed upload' ? 'Signed upload' : 'DSC', on: db.today });
const signedByAll = (s: Partial<Record<Party, Signature>>) => !!(s.funder && s.ngo && s.state);
const active = (c: Connection) => check(c.status === 'Active', 'The connection is not active');
function agencyUser(by: string, c: Connection) {
  const a = account(by); role(a, 'agency');
  const second = c.audits.some((x) => x.second?.agencyId === a.orgId);
  check(a.orgId === c.agencyId || second, 'This connection is not assigned to your agency', 403);
  return a;
}
const auditOf = (c: Connection, id: unknown): Audit => { const x = c.audits.find((y) => y.id === id); check(x, 'Audit not found', 404); return x!; };
const blockedAudit = (c: Connection) => c.audits.some((a) => (a.status === 'At risk' && !a.planAccepted) || a.status === 'Disputed');
const paused = (c: Connection) => db.actions.some((a) => a.ngoId === c.ngoId && a.step >= 3 && a.status !== 'Closed');

export const deliveryActions: Record<string, Handler> = {
  // ------------------------------------------------------------ agreement
  'agreement.comment': ({ p, by }) => {
    const c = conn(String(p.connId)); const { a } = party(by, c);
    check(c.status === 'Issued', 'The agreement can be sent back only before signing');
    check(text(p.text), 'Write your comments');
    c.comments.unshift({ by: nameOf(a), on: db.today, text: text(p.text) });
    c.version += 1; c.signatures = {};
    connLog(c, nameOf(a), `Draft sent back; version ${c.version} re-issued within the same signing window`);
    notify(everyone(c), 'Draft agreement sent back', `${c.number}: ${text(p.text, 120)}`, link(c), { dueOn: c.signBy });
    return { ok: true };
  },
  'agreement.sign': ({ p, by }) => {
    const c = conn(String(p.connId)); const { a, p: who } = party(by, c);
    check(c.status === 'Issued', 'This agreement is not open for signing');
    check(db.today <= c.signBy, 'The signing window has closed');
    check(!c.signatures[who], 'You have already signed');
    c.signatures[who] = signature(a, p.method);
    connLog(c, nameOf(a), `Signed (${c.signatures[who]!.method})`);
    if (signedByAll(c.signatures)) {
      c.status = 'Active'; c.signedOn = db.today; c.endsOn = addDays(db.today, 365 * c.years);
      openDue(c); assignAgency(c); refreshNeed(needById(c.needId));
      notify([...everyone(c), 'ministry'], 'Connection made', `${c.number} is Active. The first payment is due.`, link(c));
    }
    return { ok: true };
  },
  'amendment.add': ({ p, by }) => {
    const c = conn(String(p.connId)); const { a, p: who } = party(by, c); active(c);
    check(text(p.text) && text(p.reason), 'Describe the change and the reason');
    c.amendments.unshift({ id: nextId('amd'), text: text(p.text), reason: text(p.reason), signatures: { [who]: signature(a, p.method) } });
    notify(everyone(c), 'Amendment to sign', `${c.number}: ${text(p.text, 100)}`, link(c));
    return { ok: true };
  },
  'amendment.sign': ({ p, by }) => {
    const c = conn(String(p.connId)); const { a, p: who } = party(by, c);
    const am = c.amendments.find((x) => x.id === p.id);
    check(am && !am.signatures[who], 'Nothing to sign');
    am!.signatures[who] = signature(a, p.method);
    if (signedByAll(am!.signatures)) connLog(c, 'System', 'Amendment signed by funder, NGO and State; earlier versions are kept');
    return { ok: true };
  },
  'connection.withdraw': ({ p, by }) => {
    const c = conn(String(p.connId)); const { a } = party(by, c);
    check(c.status === 'Issued', 'After signing, withdrawal follows the agreement');
    check(text(p.reason), 'Give the reason');
    c.status = 'Ended';
    connLog(c, nameOf(a), `Withdrawn: ${text(p.reason)}`);
    refreshNeed(needById(c.needId)); refreshRequests(c.needId);
    notify(everyone(c), 'Connection withdrawn', `${c.number}: ${text(p.reason, 100)}`, link(c));
    return { ok: true };
  },

  // ------------------------------------------------------------ payments
  'release.sign': ({ p, by }) => {
    const c = conn(String(p.connId)); const { a, p: who } = party(by, c, 'funder', 'ngo'); active(c);
    const pay = c.payments.find((x) => x.id === p.payId);
    check(pay && pay.part > 1 && pay.part < 4 && pay.dueOn, 'A release note is signed for each part after the first, once its stage is checked');
    pay!.release[who as 'funder' | 'ngo'] = db.today;
    connLog(c, nameOf(a), `Release note signed for part ${pay!.part}`);
    return { ok: true };
  },
  'payment.mark': ({ p, by }) => {
    const c = conn(String(p.connId)); const { a } = party(by, c, 'funder');
    const owed = !!c.fundingStop?.dues.includes(String(p.payId));
    check(c.status === 'Active' || c.status === 'Completed' || owed, 'The connection is not active');
    const pay = c.payments.find((x) => x.id === p.payId);
    check(pay && pay.dueOn && ['Promised', 'Late'].includes(pay.status), 'This part is not open for payment');
    check(!paused(c), 'All payments are stopped after a pause or serious breach');
    if (pay!.part === 4) check(c.closing.signedOn, 'The held amount is paid after the closing certificate is signed');
    else if (pay!.part > 1 && !owed) check(pay!.release.funder && pay!.release.ngo, 'The funder and NGO first sign the release note');
    if (pay!.part === 3 && !owed) check(!blockedAudit(c), 'The next payment is held until the State officer accepts the fix plan');
    const amount = Number(p.amount), ref = text(p.ref, 40);
    check(amount > 0 && amount <= pay!.amount && text(p.date) && ref, 'Enter the amount, date and bank reference');
    check(String(p.date) <= db.today, 'The payment date cannot be in the future');
    check(!db.connections.some((x) => x.payments.some((y) => y.bankRef === ref)), 'The bank reference must be unique');
    check(text(p.connNumber) === c.number, 'Quote the connection number exactly');
    if (amount < pay!.amount) {
      // part payment: record it and keep the rest of the part open
      c.payments.splice(c.payments.indexOf(pay!) + 1, 0, { ...pay!, id: nextId('pay'), amount: pay!.amount - amount, label: `${pay!.label} (balance)`, status: 'Promised', bankRef: undefined, paidOn: undefined, paidAmount: undefined });
      pay!.amount = amount;
      if (owed) c.fundingStop!.dues.push(c.payments[c.payments.indexOf(pay!) + 1].id);
    }
    Object.assign(pay!, { status: 'Marked paid', paidAmount: amount, paidOn: String(p.date), bankRef: ref });
    connLog(c, nameOf(a), `Marked paid ${money(amount)} (ref ${ref})`);
    notify(c.ngoId, 'Confirm receipt', `${c.number}: confirm ${money(amount)} within ${DAYS.confirmPayment} days.`, link(c), { dueOn: after(DAYS.confirmPayment) });
    return { ok: true };
  },
  'payment.confirm': ({ p, by }) => {
    const c = conn(String(p.connId)); const { a } = party(by, c, 'ngo');
    const pay = c.payments.find((x) => x.id === p.payId);
    check(pay && pay.status === 'Marked paid', 'Nothing to confirm');
    if (p.received) { pay!.status = 'Received'; connLog(c, nameOf(a), `Received ${money(pay!.amount)}`); }
    else {
      check(text(p.proof), 'Upload bank proof');
      pay!.status = 'Disputed'; pay!.dispute = { on: db.today, ngoProof: text(p.proof) };
      notify([`state:${c.state}`, c.funderId], 'Payment disputed', `${c.number}: upload bank proof. The State decides within ${DAYS.paymentDispute} days.`, link(c), { dueOn: after(DAYS.paymentDispute) });
    }
    return { ok: true };
  },
  'payment.proof': ({ p, by }) => {
    const c = conn(String(p.connId)); const { p: who } = party(by, c, 'funder', 'ngo');
    const pay = c.payments.find((x) => x.id === p.payId);
    check(pay?.status === 'Disputed' && text(p.proof), 'Attach bank proof');
    pay!.dispute![who === 'ngo' ? 'ngoProof' : 'funderProof'] = text(p.proof);
    return { ok: true };
  },
  'payment.decide': ({ p, by }) => {
    const c = conn(String(p.connId)); const { a } = party(by, c, 'state');
    const pay = c.payments.find((x) => x.id === p.payId);
    check(pay?.status === 'Disputed', 'No dispute to decide');
    check(text(p.reason), 'Record the decision and the reason');
    pay!.status = p.received ? 'Received' : 'Promised';
    if (!p.received) { pay!.bankRef = undefined; pay!.paidOn = undefined; }
    pay!.dispute!.decision = `${p.received ? 'Money received' : 'Money not received; counts as unpaid'} — ${text(p.reason)}`;
    connLog(c, a.name, `Dispute decided: ${pay!.dispute!.decision}`);
    notify([c.funderId, c.ngoId], 'Dispute decided', `${c.number}: ${pay!.dispute!.decision}`, link(c));
    return { ok: true };
  },
  'payment.match': ({ p, by }) => {
    const c = conn(String(p.connId)); agencyUser(by, c);
    const pay = c.payments.find((x) => x.id === p.payId);
    check(pay?.status === 'Received', 'Only received payments are matched with the bank statement');
    pay!.status = 'Matched';
    connLog(c, 'Audit agency', `Payment ${pay!.bankRef} matched with the bank statement`);
    return { ok: true };
  },

  // ------------------------------------------------------------ delivery
  'creche.add': ({ p, by }) => {
    const c = conn(String(p.connId)); const { a } = party(by, c, 'ngo'); active(c);
    check(c.crecheList.length < c.creches, 'All creches of this connection are registered');
    check(text(p.name) && text(p.address) && text(p.anganwadi) && text(p.building) && text(p.hours) && Number(p.workers) >= 1 && text(p.startDate), 'Fill every creche detail');
    if (!c.bankAccount) {
      check(/^[0-9]{9,18}$/.test(text(p.bankAccount)) && /^[A-Z]{4}0[A-Z0-9]{6}$/.test(text(p.bankIfsc)), 'Give the separate bank account of this connection: account number and IFSC');
      c.bankAccount = { account: text(p.bankAccount), ifsc: text(p.bankIfsc) };
    }
    c.crecheList.push({ id: nextId('creche'), name: text(p.name, 60), address: text(p.address), anganwadi: text(p.anganwadi), building: text(p.building), hours: text(p.hours), workers: Number(p.workers), startDate: text(p.startDate), enrolled: 0 });
    connLog(c, nameOf(a), `Creche registered: ${text(p.name, 60)}`);
    return { ok: true };
  },
  'start.report': ({ p, by }) => {
    const c = conn(String(p.connId)); const { a } = party(by, c, 'ngo'); active(c);
    check(c.crecheList.length === c.creches, `Register all ${c.creches} creches first`);
    check(text(p.note) && text(p.photos), 'Add the start report with photos');
    c.startReport = { on: db.today, note: `${text(p.note)} · Photos: ${text(p.photos)}` };
    notify(`state:${c.state}`, 'Start report to confirm', `${c.number}: confirm that the creches are running.`, link(c));
    connLog(c, nameOf(a), 'Start report sent');
    return { ok: true };
  },
  'start.confirm': ({ p, by }) => {
    const c = conn(String(p.connId)); const { a } = party(by, c, 'state'); active(c);
    check(c.startReport && !c.startConfirmedOn, 'No start report is waiting');
    c.startConfirmedOn = db.today;
    // trial period: the first connection of a Tier 3 or 4 NGO reports every month
    const trial = (org(c.ngoId).tier ?? 4) >= 3 && !db.connections.some((x) => x.id !== c.id && x.ngoId === c.ngoId && x.startConfirmedOn);
    c.reports.push({ id: nextId('rep'), period: trial ? 'Monthly report 1' : 'Quarter 1 report', dueOn: after(trial ? 30 : 90), status: 'Due' });
    c.audits.push({ id: nextId('aud'), quarter: 'Quarter 1', agencyId: c.agencyId!, sample: sample(c), status: 'Planned' });
    openDue(c); refreshNeed(needById(c.needId));
    connLog(c, a.name, 'State confirmed the creches are running');
    notify([c.agencyId!, c.funderId, `state:${c.state}`], 'Creche opens', `${c.number}: plan the quarterly audit.`, link(c));
    return { ok: true };
  },
  'daily.save': ({ p, by }) => {
    const a = account(by); role(a, 'worker');
    const c = conn(String(p.connId));
    check(c.ngoId === a.orgId, 'Not a creche of your NGO', 403); active(c);
    const creche = c.crecheList.find((x) => x.id === p.crecheId);
    check(creche, 'Choose the creche');
    const date = String(p.date);
    check(date <= db.today && date >= (c.startConfirmedOn ?? db.today), 'Choose a date since the creche opened');
    check(!c.daily.some((r) => r.crecheId === creche!.id && r.date === date), 'There is already a record for this creche and day');
    const late = daysBetween(date, db.today);
    check(late <= DAYS.missedRecord, `A missed day can be entered within ${DAYS.missedRecord} days only; it shows as Missing`);
    if (late > 0) check(text(p.lateReason), 'Give the reason for the late entry');
    const present = Number(p.present), meals = Number(p.meals), photos = Number(p.photos) || 0, vhnd = Number(p.vhnd) || 0;
    check(present >= 0 && meals >= 0, 'Enter attendance and meals');
    check(present <= creche!.enrolled, `Attendance cannot be above enrolment (${creche!.enrolled})`);
    if (photos > 0) check(p.consent === true, 'Photos of children need the guardian’s consent');
    const flags: string[] = [];
    if (meals > present) flags.push('Meals above attendance');
    const last = c.daily.filter((r) => r.crecheId === creche!.id).sort((x, y) => y.date.localeCompare(x.date))[0];
    if (last && present - last.present > Math.max(5, last.present * 0.4)) flags.push('Sudden jump in attendance');
    const hour = new Date(Date.now() + 5.5 * 3600000).getUTCHours();
    if (hour < 6 || hour >= 21) flags.push('Entry at an odd time');
    const incident = text(p.incident);
    c.daily.unshift({ id: nextId('day'), crecheId: creche!.id, date, present, meals, photos, activities: text(p.activities), meetings: text(p.meetings), training: text(p.training), vhnd, incident, lateReason: late > 0 ? text(p.lateReason) : undefined, flags });
    if (incident) { notify([`state:${c.state}`, c.funderId], 'Serious incident reported', `${c.number}, ${creche!.name}: ${incident}`, link(c), { urgent: true }); connLog(c, a.name, `Serious incident at ${creche!.name}`); }
    return { flags };
  },
  'measure.save': ({ p, by }) => {
    const a = account(by); role(a, 'worker');
    const c = conn(String(p.connId));
    check(c.ngoId === a.orgId, 'Not a creche of your NGO', 403); active(c);
    const creche = c.crecheList.find((x) => x.id === p.crecheId);
    check(creche, 'Choose the creche');
    const under = Number(p.under), over = Number(p.over), measured = Number(p.measured), enrolled = under + over;
    check(under >= 0 && over >= 0 && enrolled <= 30, 'Enter enrolment by age group');
    check(measured >= 0 && measured <= enrolled, 'Children measured cannot be above enrolment');
    creche!.enrolled = enrolled;
    const month = db.today.slice(0, 7);
    c.measures = c.measures.filter((m) => !(m.month === month && m.crecheId === creche!.id));
    c.measures.unshift({ month, crecheId: creche!.id, measured, under, over });
    return { ok: true };
  },
  'report.submit': ({ p, by }) => {
    const c = conn(String(p.connId)); const { a } = party(by, c, 'ngo'); active(c);
    const r = c.reports.find((x) => x.id === p.reportId);
    check(r && ['Due', 'Late', 'Returned'].includes(r.status), 'This report is not open');
    check(Number(p.moneyUsed) >= 0 && text(p.certificate) && Number(p.trainedWorkers) >= 0 && text(p.training), 'Add money used, the certificate, trained workers and training');
    Object.assign(r!, { status: 'Submitted', moneyUsed: Number(p.moneyUsed), certificate: text(p.certificate), trainedWorkers: Number(p.trainedWorkers), training: text(p.training), wagesPaidOnTime: !!p.wagesPaidOnTime, onTime: db.today <= r!.dueOn });
    notify(`state:${c.state}`, 'Report to review', `${c.number}: ${r!.period}.`, link(c));
    connLog(c, nameOf(a), `${r!.period} submitted`);
    return { ok: true };
  },
  'report.review': ({ p, by }) => {
    const c = conn(String(p.connId)); const { a } = party(by, c, 'state');
    const r = c.reports.find((x) => x.id === p.reportId);
    check(r?.status === 'Submitted', 'No report is waiting');
    if (p.accept) {
      r!.status = 'Accepted';
      const n = c.reports.length + 1;
      const monthly = r!.period.startsWith('Monthly') && n <= 3;
      c.reports.push({ id: nextId('rep'), period: monthly ? `Monthly report ${n}` : `Quarter ${n} report`, dueOn: addDays(r!.dueOn, monthly ? 30 : 90), status: 'Due' });
    } else { check(text(p.comment), 'Say what to correct'); r!.status = 'Returned'; r!.comment = text(p.comment); }
    notify(c.ngoId, 'Report accepted or returned', `${c.number}: ${r!.period} ${r!.status}.`, link(c));
    connLog(c, a.name, `${r!.period} ${r!.status}`);
    rescore(org(c.ngoId));
    return { ok: true };
  },
  'growth.add': ({ p, by }) => {
    const c = conn(String(p.connId)); party(by, c, 'state');
    check(text(p.indicator) && text(p.period) && text(p.source) && text(p.value), 'Indicator, period, source and value are all needed');
    check(!c.growth.some((g) => g.indicator === text(p.indicator) && g.period === text(p.period)), 'The same data is not entered twice');
    c.growth.push({ id: nextId('gro'), indicator: text(p.indicator), period: text(p.period), source: text(p.source), value: text(p.value) });
    return { ok: true };
  },

  // ------------------------------------------------------------ audit
  'agency.declare': ({ p, by }) => {
    const c = conn(String(p.connId)); const a = agencyUser(by, c);
    check(c.declaration === 'Pending' && a.orgId === c.agencyId, 'No declaration is waiting');
    if (p.interest) {
      c.excludedAgencies.push(c.agencyId!);
      connLog(c, nameOf(a), 'Declared a personal interest; another agency is picked');
      assignAgency(c);
      c.audits.filter((x) => x.status === 'Planned').forEach((x) => (x.agencyId = c.agencyId!));
    } else { c.declaration = 'No interest'; connLog(c, nameOf(a), 'Declared no personal interest'); }
    return { ok: true };
  },
  'audit.submit': ({ p, by }) => {
    const c = conn(String(p.connId)); const a = agencyUser(by, c); active(c);
    const x = auditOf(c, p.auditId);
    check(c.declaration === 'No interest', 'Declare that you have no personal interest first');
    check(x.agencyId === a.orgId && (x.status === 'Planned' || x.status === 'In progress'), 'This audit is not open');
    check(text(p.visit) && text(p.findings) && text(p.evidence), 'Add the visit date, findings and evidence');
    x.status = p.result === 'At risk' ? 'At risk' : 'Passed';
    x.findings = `Visit ${text(p.visit)}. ${text(p.findings)} · Evidence: ${text(p.evidence)}`;
    x.on = db.today; x.replyBy = after(DAYS.auditReply);
    org(c.ngoId).capacityConfirmed = true;
    if (x.status === 'Passed') openDue(c);
    const n = c.audits.length + 1;
    if (daysBetween(db.today, c.endsOn) > 90) c.audits.push({ id: nextId('aud'), quarter: `Quarter ${n}`, agencyId: c.agencyId!, sample: sample(c), status: 'Planned' });
    notify([c.ngoId, c.funderId, `state:${c.state}`], 'Audit result', `${c.number}: ${x.status}.`, link(c), { dueOn: x.replyBy });
    connLog(c, nameOf(a), `${x.quarter} audit: ${x.status}`);
    rescore(org(c.ngoId));
    return { ok: true };
  },
  'fixplan.submit': ({ p, by }) => {
    const c = conn(String(p.connId)); party(by, c, 'ngo');
    const x = auditOf(c, p.auditId);
    check(x.status === 'At risk' && !x.planAccepted && text(p.plan), 'Write the fix plan');
    x.fixPlan = text(p.plan);
    notify(`state:${c.state}`, 'Fix plan to accept', `${c.number}: ${x.quarter}.`, link(c));
    return { ok: true };
  },
  'fixplan.accept': ({ p, by }) => {
    const c = conn(String(p.connId)); const { a } = party(by, c, 'state');
    const x = auditOf(c, p.auditId);
    check(x.fixPlan && !x.planAccepted, 'No fix plan is waiting');
    x.planAccepted = true;
    connLog(c, a.name, 'Fix plan accepted; the next payment is released');
    return { ok: true };
  },
  'audit.dispute': ({ p, by }) => {
    const c = conn(String(p.connId)); party(by, c, 'ngo');
    const x = auditOf(c, p.auditId);
    check((x.status === 'At risk' || x.status === 'Passed') && !x.second, 'This result cannot be disputed again');
    check(db.today <= x.replyBy!, `The ${DAYS.auditReply}-day reply time is over`);
    const others = db.orgs.filter((o) => o.type === 'agency' && o.status === 'Approved' && o.id !== x.agencyId);
    check(others.length, 'No second agency is listed');
    const second = others[Math.floor(Math.random() * others.length)];
    x.status = 'Disputed'; x.second = { agencyId: second.id };
    notify([second.id, c.funderId, `state:${c.state}`], 'Audit result disputed', `${c.number}: ${second.name} checks a new sample. The funder pays the rate card fee.`, link(c));
    return { ok: true };
  },
  'audit.second': ({ p, by }) => {
    const c = conn(String(p.connId)); const a = agencyUser(by, c);
    const x = auditOf(c, p.auditId);
    check(x.status === 'Disputed' && x.second?.agencyId === a.orgId, 'This dispute is not assigned to you');
    check(text(p.findings), 'Add your findings');
    x.second!.result = p.result === 'At risk' ? 'At risk' : 'Passed';
    x.second!.findings = text(p.findings);
    x.status = x.second!.result!;
    if (x.status === 'Passed') openDue(c);
    notify(everyone(c), 'Final audit result', `${c.number}: ${x.status} (second agency; final).`, link(c));
    rescore(org(c.ngoId));
    return { ok: true };
  },
  'audit.final': ({ p, by }) => {
    const c = conn(String(p.connId)); const a = agencyUser(by, c); active(c);
    check(a.orgId === c.agencyId && !c.finalReport, 'The final report is already filed');
    check(c.audits.some((x) => x.status === 'Passed' || x.status === 'At risk'), 'File at least one quarterly audit first');
    check(text(p.note), 'Write the final report');
    let impact: ImpactRow[] | undefined;
    if (p.impact) {
      impact = [1, 2, 3].map((i) => ({ indicator: text(p[`ind${i}`], 80), start: text(p[`start${i}`], 40), middle: text(p[`middle${i}`], 40), end: text(p[`end${i}`], 40) })).filter((r) => r.start || r.middle || r.end);
      check(impact.length && impact.every((r) => r.indicator && r.start && r.middle && r.end), 'An impact report needs the start, middle and end figure of each indicator');
    }
    c.finalReport = { on: db.today, note: text(p.note), impact };
    c.audits = c.audits.filter((x) => x.status !== 'Planned');
    notify(everyone(c), 'Final audit report filed', `${c.number}: the NGO can now attach the closing documents.`, link(c));
    return { ok: true };
  },

  // ------------------------------------------------------------ closing and renewal
  'closing.attach': ({ p, by }) => {
    const c = conn(String(p.connId)); const { a } = party(by, c, 'ngo'); active(c);
    check(c.finalReport, 'The final audit report is filed first');
    check(text(p.moneyCertificate) && text(p.assetList) && text(p.refund), 'Attach the money-use certificate, asset handover list and refund proof');
    Object.assign(c.closing, { moneyCertificate: text(p.moneyCertificate), assetList: text(p.assetList), refund: text(p.refund), attachedOn: db.today });
    notify([c.funderId, `state:${c.state}`], 'Closing certificate to sign', `${c.number}: documents attached.`, link(c), { dueOn: after(DAYS.closingSign) });
    connLog(c, nameOf(a), 'Closing documents attached');
    return { ok: true };
  },
  'closing.sign': ({ p, by }) => {
    const c = conn(String(p.connId)); const { a, p: who } = party(by, c); active(c);
    check(c.closing.attachedOn, 'The NGO first attaches the closing documents');
    check(!c.closing.signatures[who], 'You have already signed');
    check(!db.actions.some((x) => x.ngoId === c.ngoId && x.step >= 2 && x.status !== 'Closed'), 'Closing waits while grievances at action step 2 or higher are open');
    check(!c.payments.some((x) => ['Marked paid', 'Disputed', 'Late'].includes(x.status)), 'Closing waits while payments are unmatched');
    c.closing.signatures[who] = signature(a, p.method);
    connLog(c, nameOf(a), 'Signed the closing certificate');
    if (signedByAll(c.closing.signatures)) { c.closing.signedOn = db.today; openDue(c); notify(c.funderId, 'Pay the held amount', `${c.number}: the closing certificate is signed.`, link(c)); finish(c); }
    return { ok: true };
  },
  'renewal.decide': ({ p, by }) => {
    const c = conn(String(p.connId)); const { a } = party(by, c, 'funder');
    check(!c.renewal && (c.status === 'Active' || c.status === 'Completed' || c.status === 'Ended') && c.signedOn, 'Renewal is already decided');
    c.renewal = p.renew ? 'Renewed' : 'Not renewed';
    connLog(c, nameOf(a), p.renew ? 'Decided to renew: a new connection with fresh acceptance and signature' : 'Not renewed: the need opens again for other funders');
    notify([c.ngoId, `state:${c.state}`], 'Renewal decided', `${c.number}: ${c.renewal}.`, link(c));
    return { ok: true, needId: c.needId, ngoId: c.ngoId };
  },
};

/** at least 20% of creches, never fewer than one, picked at random */
function sample(c: Connection) {
  const all = c.crecheList.map((x) => x.name).sort(() => Math.random() - 0.5);
  return all.slice(0, Math.max(1, Math.ceil(all.length * 0.2)));
}

/** the held amount is paid after signing; the connection is then marked Completed (ran its full term) or Ended */
export function finish(c: Connection) {
  const done = () => { c.status = db.today >= c.endsOn ? 'Completed' : 'Ended'; connLog(c, 'System', `Connection ${c.status}`); refreshNeed(needById(c.needId)); refreshRequests(c.needId); };
  if (c.payments.filter((p) => p.part === 4).every((p) => p.status === 'Received' || p.status === 'Matched')) done();
  else c.notified.push('finish-after-held');
}
