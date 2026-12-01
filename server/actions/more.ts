// Users of an organisation, bank account changes, checked experience, funding that stops midway and views of restricted data.
import { DAYS, PERMISSIONS, ROLE_NAME, STATES, addDays, daysBetween, money, passwordProblem } from '../../shared/frs.js';
import type { Account, Permission } from '../../shared/types.js';
import { refreshNeed, refreshRequests } from '../rules.js';
import { account, check, conn, connLog, db, log, needById, nextId, notify, org, role } from '../store.js';
import { restrictedForm, visibleConnection } from '../view.js';
import { createAccount } from './accounts.js';
import type { Handler } from './index.js';

const text = (v: unknown, max = 400) => String(v ?? '').trim().slice(0, max);
const EMAIL = /^\S+@\S+\.\S+$/;
const nameOf = (a: Account) => (a.orgId ? org(a.orgId).name : a.name);
const permission = (v: unknown): Permission => {
  check(PERMISSIONS.some(([id]) => id === v), 'Choose what the user may do');
  return v as Permission;
};
const record = (a: Account, orgIds: string[], what: string, connId?: string) => {
  db.views.unshift({ id: nextId('view'), on: db.today, by: a.orgId ? `${org(a.orgId).name} (${a.name})` : a.name, role: a.role, orgIds, connId, what });
  db.views.length = Math.min(db.views.length, 500);
};

export const moreActions: Record<string, Handler> = {
  // ------------------------------------------------------------ users
  /** the signing person is the organisation administrator and adds users with defined permissions */
  'org.user.create': ({ p, by }) => {
    const a = account(by); role(a, 'ngo', 'funder', 'agency');
    check(!a.permission || a.permission === 'Administrator', 'Only the signing person adds users', 403);
    check(text(p.name) && EMAIL.test(text(p.email)), 'Enter a name and an email');
    const problem = passwordProblem(String(p.password));
    check(!problem, problem);
    createAccount({ username: text(p.email), name: text(p.name, 80), role: a.role, orgId: a.orgId, permission: permission(p.permission) }, String(p.password));
    log(nameOf(a), `User added: ${text(p.name, 80)} (${p.permission})`);
    return { ok: true };
  },
  'user.edit': ({ p, by }) => {
    const a = account(by); role(a, 'ministry', 'ngo', 'funder', 'agency');
    const u = db.accounts.find((x) => x.id === p.id);
    check(u, 'User not found', 404);
    check(u!.id !== a.id, 'No one can change their own role or access');
    if (a.role === 'ministry') check(u!.role === 'ministry' || u!.role === 'state', 'The Ministry edits Ministry and State users', 403);
    else check(u!.orgId === a.orgId && !!u!.permission, 'You manage the users of your own organisation only', 403);
    check(text(p.name) && EMAIL.test(text(p.username)), 'Enter a name and an email username');
    check(!db.accounts.some((x) => x.id !== u!.id && x.username.toLowerCase() === text(p.username).toLowerCase()), 'That username is already in use');
    if (u!.role === 'state') { check(STATES.includes(String(p.state)), 'Choose the State'); u!.state = String(p.state); }
    if (u!.permission) u!.permission = permission(p.permission);
    u!.name = text(p.name, 80);
    u!.username = text(p.username);
    log(a.name, `${u!.name} (${ROLE_NAME[u!.role]}): user details changed`);
    return { ok: true };
  },

  // ------------------------------------------------------------ bank account
  /** any change of bank account needs a new Ministry check; the old account stays in use until then */
  'bank.change': ({ p, by }) => {
    const a = account(by); role(a, 'ngo');
    const o = org(a.orgId!);
    check(o.status === 'Approved', 'A bank account is changed after approval');
    check(o.bankChange?.status !== 'Waiting', 'A change is already waiting for the Ministry');
    const bankName = text(p.bankName, 120), number = text(p.account, 20), ifsc = text(p.ifsc, 11);
    check(bankName.toLowerCase() === o.name.trim().toLowerCase(), 'Account name must match the organisation name');
    check(/^[0-9]{9,18}$/.test(number), 'Account number is 9 to 18 digits');
    check(number === text(p.account2, 20), 'The two account numbers do not match');
    check(/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc), 'IFSC is 4 letters, "0", then 6 letters or digits');
    check(text(p.cheque), 'Upload a cancelled cheque');
    check(number !== o.form.account, 'This is the account already on record');
    o.bankChange = { bankName, account: number, ifsc, cheque: text(p.cheque), on: db.today, status: 'Waiting' };
    if (db.orgs.some((x) => x.id !== o.id && x.form.account === number)) o.bankChange.comments = 'Same bank account on another profile';
    o.history.unshift({ at: db.today, text: 'Bank account change sent for a Ministry check' });
    notify('ministry', 'Bank account change to check', `${o.name} asks to change its bank account.`, '/ministry', { dueOn: addDays(db.today, DAYS.review) });
    return { ok: true };
  },
  'bank.review': ({ p, by }) => {
    const a = account(by); role(a, 'ministry');
    const o = org(String(p.orgId));
    const change = o.bankChange;
    check(change?.status === 'Waiting', 'No bank change is waiting');
    const funders = [...new Set(db.connections.filter((c) => c.ngoId === o.id && c.status !== 'Ended').map((c) => c.funderId))];
    if (p.approve) {
      check(p.testTransfer === true, 'Confirm the account with a small test transfer first');
      o.form = { ...o.form, bankName: change!.bankName, account: change!.account, account2: change!.account, ifsc: change!.ifsc, cheque: change!.cheque };
      o.bankChange = undefined;
      o.history.unshift({ at: db.today, text: 'Bank account changed and checked by the Ministry' });
      notify([o.id, ...funders], 'Bank account changed', `${o.name}: the new account is checked. See the connection before the next payment.`, '/connections');
    } else {
      check(text(p.comments), 'Record the reason');
      change!.status = 'Refused';
      change!.comments = text(p.comments);
      o.history.unshift({ at: db.today, text: `Bank account change refused: ${change!.comments}` });
      notify(o.id, 'Bank account change refused', change!.comments!, '/profile');
    }
    log(a.name, `${o.name}: bank account change ${p.approve ? 'approved' : 'refused'}`);
    return { ok: true };
  },

  // ------------------------------------------------------------ checked experience
  /** documents, a State support letter and a sample visit confirm creches run; unchecked ones count half */
  'experience.check': ({ p, by }) => {
    const a = account(by); role(a, 'state', 'ministry');
    const o = org(String(p.ngoId));
    check(o.type === 'ngo' && o.tier, 'Choose an approved NGO');
    if (a.role === 'state') check(o.state === a.state, `You manage ${a.state} only`, 403);
    const n = Number(p.creches), run = Number(o.form.crechesRun) || 0;
    check(Number.isInteger(n) && n >= 0 && n <= run, `Enter a number from 0 to ${run}`);
    check(text(p.note), 'Say how it was checked');
    o.checkedCreches = n;
    o.history.unshift({ at: db.today, text: `${n} of ${run} creches run checked by ${a.name}: ${text(p.note)}` });
    notify(o.id, 'Experience checked', `${n} of ${run} creches run are checked. Unchecked ones count half in matching.`, '/scores');
    return { ok: true };
  },

  // ------------------------------------------------------------ funding stops midway
  'funding.declare': ({ p, by }) => {
    const a = account(by); role(a, 'funder');
    const c = conn(String(p.connId));
    check(c.funderId === a.orgId, 'You are not the funder of this connection', 403);
    check((c.status === 'Active' || c.status === 'On hold') && !c.fundingDeclared, 'This cannot be declared now');
    check(text(p.reason), 'Give the reason');
    c.fundingDeclared = { on: db.today, reason: text(p.reason) };
    connLog(c, nameOf(a), `Funding cannot continue: ${text(p.reason)}`);
    notify([`state:${c.state}`, c.ngoId], 'Funding to stop', `${c.number}: the funder cannot continue. The State records the dues and seeks a new funder.`, `/connections/${c.id}`, { urgent: true });
    return { ok: true };
  },
  /** all are notified, dues are recorded and a new funder is sought; there is no contingency fund (to be confirmed) */
  'funding.stop': ({ p, by }) => {
    const a = account(by); role(a, 'state');
    const c = conn(String(p.connId));
    check(c.state === a.state, `You manage ${a.state} only`, 403);
    check(c.status === 'Active' || c.status === 'On hold', 'Only a signed, running connection can be stopped');
    const late = c.payments.some((x) => x.status === 'Late' && x.dueOn && daysBetween(x.dueOn, db.today) >= DAYS.paymentLate);
    check(c.fundingDeclared || late, `Record a funding stop when the funder declares it or a payment is ${DAYS.paymentLate} days late`);
    check(text(p.reason), 'Record the decision and the reason');
    const dues = c.payments.filter((x) => x.dueOn && x.status !== 'Received' && x.status !== 'Matched');
    const amount = dues.reduce((s, x) => s + x.amount, 0);
    c.fundingStop = { on: db.today, reason: text(p.reason), dues: dues.map((x) => x.id), amount };
    c.status = 'Ended';
    const n = needById(c.needId);
    n.newFunderSought = `Funding stopped on ${c.number}: a new funder is sought for ${c.creches} creche(s)`;
    refreshNeed(n); refreshRequests(n.id);
    connLog(c, a.name, `Funding stopped; dues recorded ${money(amount)}: ${text(p.reason)}`);
    notify([c.funderId, c.ngoId, `state:${c.state}`, 'ministry'], 'Funding stopped', `${c.number}: dues of ${money(amount)} are recorded.`, `/connections/${c.id}`, { urgent: true });
    notify(db.orgs.filter((x) => x.type === 'funder' && x.status === 'Active' && x.id !== c.funderId).map((x) => x.id), 'New funder sought', `${n.district}, ${n.state}: ${c.creches} creche(s) need a new funder.`, `/needs/${n.id}`);
    return { amount };
  },

  // ------------------------------------------------------------ restricted data
  /** restricted details are sent only when opened, and every view is recorded for the party to see */
  'view.open': ({ p, by }) => {
    const a = account(by);
    if (p.connId) {
      const c = conn(String(p.connId));
      check(a.role !== 'worker' && visibleConnection(a, c), 'You are not allowed to see this', 403);
      // the funder and NGO reading their own record are not a view by someone else
      if (a.orgId !== c.funderId && a.orgId !== c.ngoId) record(a, [c.funderId, c.ngoId], `Connection record ${c.number}`, c.id);
      return { ok: true };
    }
    const o = org(String(p.orgId));
    const seen = restrictedForm(a, o);
    check(seen, 'You are not allowed to see these details', 403);
    if (a.orgId !== o.id) record(a, [o.id], seen!.what);
    return { form: seen!.form, bankChange: seen!.bankChange };
  },
};
