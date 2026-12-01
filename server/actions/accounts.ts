// Sign-up, login, password rules, registration, Ministry review and onboarding.
import { DAYS, LOCAL_LANGUAGE, ONBOARDING, REGISTRATION, ROLE_NAME, passwordProblem, validateForm } from '../../shared/frs.js';
import { findPlace } from '../../shared/geo.js';
import type { FormData, LangCode, Org, OrgType, Permission, Role } from '../../shared/types.js';
import { rescore, tierFor, tick } from '../rules.js';
import { Fail, account, after, check, db, hash, log, nextId, notify, org, role } from '../store.js';
import type { Handler } from './index.js';

const MOBILE = /^[6-9][0-9]{9}$/;
const EMAIL = /^\S+@\S+\.\S+$/;

/** one-time code: 6 digits, valid 10 minutes, up to 3 resends in 30 minutes. Delivery is simulated, so the code is returned. */
export function sendOtp(key: string) {
  const now = Date.now();
  const prev = db.otps[key];
  const sent = (prev?.sent ?? []).filter((t) => now - t < 30 * 60000);
  check(sent.length < 4, 'Up to 3 resends are allowed in 30 minutes', 429);
  const code = String(Math.floor(100000 + Math.random() * 900000));
  db.otps[key] = { code, until: now + 10 * 60000, sent: [...sent, now] };
  return code;
}
export function useOtp(key: string, code: unknown) {
  const o = db.otps[key];
  check(o && o.code === String(code) && o.until >= Date.now(), 'The one-time code is wrong or has expired');
  delete db.otps[key];
}

export function login(username: string, password: string) {
  const a = db.accounts.find((x) => x.username.toLowerCase() === String(username).trim().toLowerCase());
  if (!a) throw new Fail('Wrong username or password', 401);
  const s = db.secrets[a.id];
  check(a.active, 'This account is switched off', 403);
  check(!s.lockedUntil || s.lockedUntil < Date.now(), 'Account locked for 30 minutes after 5 failed attempts', 423);
  if (s.hash !== hash(password)) {
    s.failed += 1;
    if (s.failed >= 5) { s.lockedUntil = Date.now() + 30 * 60000; s.failed = 0; throw new Fail('Account locked for 30 minutes after 5 failed attempts', 423); }
    throw new Fail(`Wrong username or password (${5 - s.failed} attempts left)`, 401);
  }
  check(!a.mustReset || !s.tempUntil || s.tempUntil >= db.today, 'The temporary password has expired. Use Forgot password.', 403);
  s.failed = 0;
  return { id: a.id, mustReset: a.mustReset };
}

function setPassword(id: string, password: string) {
  const problem = passwordProblem(password);
  check(!problem, problem);
  const s = db.secrets[id];
  const h = hash(password);
  check(s.hash !== h && !s.old.includes(h), 'Do not reuse one of your last 3 passwords');
  s.old = [s.hash, ...s.old].slice(0, 2);
  s.hash = h;
  s.failed = 0;
  s.lockedUntil = undefined;
  s.tempUntil = undefined;
}

export function createAccount(a: { username: string; name: string; role: Role; orgId?: string; state?: string; language?: LangCode; permission?: Permission }, tempPassword: string) {
  check(!db.accounts.some((x) => x.username.toLowerCase() === a.username.toLowerCase()), 'That username is already in use');
  const id = nextId('user');
  db.accounts.push({ id, language: 'en', mustReset: true, active: true, ...a });
  db.secrets[id] = { hash: hash(tempPassword), old: [], failed: 0, tempUntil: after(3) };
}

const ownOrg = (by: string) => {
  const a = account(by);
  role(a, 'ngo', 'funder', 'agency');
  return { a, o: org(a.orgId!) };
};
const flagDuplicates = (o: Org) => {
  const others = db.orgs.filter((x) => x.id !== o.id);
  for (const [k, label] of [['address', 'address'], ['signMobile', 'phone number'], ['account', 'bank account'], ['signName', 'signing person']]) {
    if (o.form[k] && others.some((x) => x.form[k] === o.form[k])) o.flags.push(`Same ${label} on another profile`);
  }
  if (others.some((x) => x.status === 'Banned' && (x.form.pan === o.form.pan || x.name === o.name))) o.flags.push('Matches a banned record');
};

export const accountActions: Record<string, Handler> = {
  'otp.send': ({ p }) => {
    check(MOBILE.test(String(p.mobile)), 'Mobile number is 10 digits starting 6 to 9');
    check(EMAIL.test(String(p.email)), 'Enter a valid email');
    check(!db.accounts.some((a) => a.username.toLowerCase() === String(p.email).toLowerCase()), 'This email is already registered');
    return { code: sendOtp(`signup:${p.email}`) };
  },
  'account.open': ({ p }) => {
    const type = String(p.type) as OrgType;
    check(['ngo', 'funder', 'agency'].includes(type), 'Choose a user type');
    check(MOBILE.test(String(p.mobile)) && EMAIL.test(String(p.email)), 'Check the mobile number and email');
    check(!db.accounts.some((a) => a.username.toLowerCase() === String(p.email).toLowerCase()), 'This email is already registered');
    check(p.accept === true, 'Accept the platform terms to continue');
    const problem = passwordProblem(String(p.password));
    check(!problem, problem);
    useOtp(`signup:${p.email}`, p.code);
    const orgId = nextId(type);
    const applicationId = `APP-${db.today.slice(0, 4)}-${String(db.seq).padStart(5, '0')}`;
    const name = String(p.name ?? '').trim() || `New ${ROLE_NAME[type]}`;
    db.orgs.push({ id: orgId, type, applicationId, name, status: 'Registered', form: { signMobile: String(p.mobile), signEmail: String(p.email) }, version: 1, reviewComments: '', flags: [], history: [{ at: db.today, text: 'Account opened and platform terms accepted' }] });
    const id = nextId('user');
    db.accounts.push({ id, role: type, username: String(p.email), name, orgId, language: String(p.language || 'en') as LangCode, mustReset: false, active: true });
    db.secrets[id] = { hash: hash(String(p.password)), old: [], failed: 0 };
    notify(orgId, 'Account created', `Application ID ${applicationId}. Complete the registration form.`, '/registration');
    log(name, `Account opened (${ROLE_NAME[type]})`);
    return { id, mustReset: false };
  },
  'password.forgot': ({ p }) => {
    const a = db.accounts.find((x) => x.username.toLowerCase() === String(p.username).trim().toLowerCase());
    check(a, 'No account has that username', 404);
    return { code: sendOtp(`forgot:${a!.id}`) };
  },
  'password.reset': ({ p }) => {
    const a = db.accounts.find((x) => x.username.toLowerCase() === String(p.username).trim().toLowerCase());
    check(a, 'No account has that username', 404);
    useOtp(`forgot:${a!.id}`, p.code);
    setPassword(a!.id, String(p.password));
    a!.mustReset = false;
    return { ok: true };
  },
  'password.change': ({ p, by }) => {
    const a = account(by);
    setPassword(a.id, String(p.password));
    a.mustReset = false;
    return { ok: true };
  },
  'language.set': ({ p, by }) => { account(by).language = String(p.language) as LangCode; return { ok: true }; },

  'reg.save': ({ p, by }) => {
    const { o } = ownOrg(by);
    check(o.status === 'Registered' || o.status === 'Sent Back', 'The form is locked while it is with the Ministry');
    o.form = { ...o.form, ...(p.form as FormData) };
    if (o.form.orgName) o.name = String(o.form.orgName);
    return { ok: true };
  },
  'reg.submit': ({ p, by }) => {
    const { a, o } = ownOrg(by);
    check(o.status === 'Registered' || o.status === 'Sent Back', 'The form is already with the Ministry');
    o.form = { ...o.form, ...(p.form as FormData) };
    const errors = validateForm(REGISTRATION[o.type], o.form, db.today);
    check(!errors.length, errors.map((e) => `${e.section}: ${e.error}`).join('\n'));
    const clash = db.orgs.find((x) => x.id !== o.id && x.type === o.type && x.status !== 'Registered' && x.status !== 'Banned' && ((x.form.regNo && x.form.regNo === o.form.regNo) || (x.form.pan && x.form.pan === o.form.pan)));
    check(!clash, 'A registration number or PAN already on record is blocked');
    o.name = String(o.form.orgName);
    a.name = o.name;
    if (o.status === 'Sent Back') o.version += 1;
    o.status = 'Being checked';
    o.submittedOn = db.today;
    o.flags = [];
    flagDuplicates(o);
    o.state = String(o.form.state);
    o.district = String(o.form.district);
    const place = findPlace(o.district) ?? findPlace('Keonjhar')!;
    o.lat = place.lat; o.lng = place.lng;
    o.history.unshift({ at: db.today, text: `Version ${o.version} submitted` });
    notify(o.id, 'Application received', `${o.applicationId}: the Ministry checks it within ${DAYS.review} days.`, '/registration');
    notify('ministry', 'Application submitted', `${o.name} (${ROLE_NAME[o.type]}) is waiting for the compliance check.`, '/ministry', { dueOn: after(DAYS.review) });
    return { ok: true };
  },
  'ministry.review': ({ p, by }) => {
    const a = account(by); role(a, 'ministry');
    const o = org(String(p.orgId));
    check(o.status === 'Being checked' || o.status === 'On hold', 'This application is not waiting for review');
    const decision = String(p.decision);
    const comments = String(p.comments ?? '').trim();
    if (decision !== 'approve') check(comments, 'Record your observations');
    if (decision === 'approve') {
      if (o.type === 'ngo') {
        check(Number(o.form.years) >= 3, 'An application with less than 3 years of experience cannot be approved');
        o.status = 'Approved'; o.tier = tierFor(o); o.tierSince = db.today; o.score = 60;
        const run = Number(o.form.crechesRun) || 0;
        o.checkedCreches = p.checked === undefined || p.checked === '' ? 0 : Math.max(0, Math.min(run, Number(p.checked) || 0));
        rescore(o);
      } else o.status = o.type === 'funder' ? 'Active' : 'Approved';
      o.approvedOn = db.today;
    } else if (decision === 'sendback') { check(o.type !== 'agency', 'An audit agency is approved or rejected'); o.status = 'Sent Back'; }
    else if (decision === 'hold') { check(o.type !== 'agency', 'An audit agency is approved or rejected'); o.status = 'On hold'; }
    else if (decision === 'reject') { check(o.type === 'agency', 'Only audit agency applications are rejected'); o.status = 'Rejected'; }
    else throw new Fail('Choose a decision');
    o.reviewComments = comments;
    o.history.unshift({ at: db.today, text: `Ministry: ${o.status}${comments ? ` — ${comments}` : ''}` });
    notify(o.id, 'Application decided', `${o.status}${o.tier ? `, Tier ${o.tier}` : ''}. ${comments}`, o.status === 'Sent Back' ? '/registration' : '/');
    log(a.name, `${o.name}: ${o.status}`);
    return { ok: true };
  },
  'onboarding.submit': ({ p, by }) => {
    const { o } = ownOrg(by);
    check(o.type !== 'agency', 'Audit agencies do not have an onboarding form');
    check(o.status === 'Approved' || o.status === 'Active', 'Onboarding opens after approval');
    const data = p.form as FormData;
    o.onboarding = { ...o.onboarding, ...data };
    if (p.draft) return { ok: true };
    const errors = validateForm(ONBOARDING[o.type as 'ngo' | 'funder'], o.onboarding, db.today);
    check(!errors.length, errors.map((e) => `${e.section}: ${e.error}`).join('\n'));
    if (o.type === 'funder') check(Number(o.onboarding.childcare) <= Number(o.onboarding.budget), 'The childcare amount cannot be more than the yearly CSR budget');
    o.onboardedOn = db.today;
    o.history.unshift({ at: db.today, text: o.type === 'ngo' ? 'Onboarding complete; NGO promise signed' : 'Onboarding complete; funder terms accepted' });
    notify(o.id, 'Funding features open', 'Onboarding is complete.', '/');
    return { ok: true };
  },
  'worker.setup': ({ p, by }) => {
    const { o } = ownOrg(by);
    check(o.type === 'ngo' && o.status === 'Approved', 'Only an approved NGO sets up the creche worker login');
    check(!db.accounts.some((x) => x.role === 'worker' && x.orgId === o.id), 'Each NGO has only one creche worker login');
    check(String(p.name).trim() && MOBILE.test(String(p.mobile)), 'Enter a contact name and a 10-digit mobile number');
    const password = String(p.password);
    const problem = passwordProblem(password);
    check(!problem, problem);
    createAccount({ username: String(p.mobile), name: String(p.name).trim(), role: 'worker', orgId: o.id, state: o.state, language: LOCAL_LANGUAGE[o.state ?? ''] ?? 'en' }, password);
    return { ok: true };
  },
  'user.create': ({ p, by }) => {
    const a = account(by); role(a, 'ministry');
    check(p.role === 'ministry', 'State logins are created by default in the portal; only Ministry accounts are added here');
    check(String(p.name).trim() && EMAIL.test(String(p.username)), 'Enter a name and an email username');
    const problem = passwordProblem(String(p.password));
    check(!problem, problem);
    createAccount({ username: String(p.username), name: String(p.name), role: 'ministry' }, String(p.password));
    return { ok: true };
  },
  'user.toggle': ({ p, by }) => {
    const a = account(by); role(a, 'ministry', 'ngo', 'funder', 'agency');
    const u = db.accounts.find((x) => x.id === p.id);
    check(u && u.id !== a.id, 'You cannot change your own access');
    if (a.role !== 'ministry') check(u!.orgId === a.orgId && (!!u!.permission || u!.role === 'worker'), 'You manage the users of your own organisation only', 403);
    u!.active = !u!.active;
    log(a.name, `${u!.name}: account ${u!.active ? 'switched on' : 'switched off'}`);
    return { ok: true };
  },
  'agency.remove': ({ p, by }) => {
    const a = account(by); role(a, 'ministry');
    const o = org(String(p.orgId));
    check(o.type === 'agency' && o.status === 'Approved', 'Choose a listed audit agency');
    check(String(p.reason).trim(), 'Give the reason');
    o.status = 'Removed';
    o.history.unshift({ at: db.today, text: `Removed from the list: ${p.reason}` });
    notify(o.id, 'Removed from the list', String(p.reason), '/');
    log(a.name, `${o.name} removed from the audit list`);
    tick();
    return { ok: true };
  },
};
