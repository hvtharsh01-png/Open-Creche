// Demo data. All organisations, people, numbers and records are made up.
// The story is played through the real actions, so seeded records obey the same rules as new ones.
import { DEMO_PASSWORD, ONBOARDING, REGISTRATION, STANDARD_COST, addDays, sampleForm } from '../shared/frs.js';
import { findPlace } from '../shared/geo.js';
import type { Account, FormData, OrgType } from '../shared/types.js';
import { deliveryActions } from './actions/delivery.js';
import { marketActions } from './actions/market.js';
import { oversightActions } from './actions/oversight.js';
import { rescore, tick, tierFor } from './rules.js';
import { db, hash, nextId } from './store.js';

const END = '2026-12-01';
const goTo = (date: string) => { while (db.today < date) { db.today = addDays(db.today, 1); tick(); } };

function user(a: Omit<Account, 'id' | 'language' | 'active' | 'mustReset'> & Partial<Account>) {
  const id = a.id ?? nextId('user');
  db.accounts.push({ language: 'en', mustReset: false, active: true, ...a, id });
  db.secrets[id] = { hash: hash(DEMO_PASSWORD), old: [], failed: 0, tempUntil: a.mustReset ? '2027-12-31' : undefined };
  return id;
}

function organisation(id: string, type: OrgType, name: string, username: string, extra: FormData, status: 'approved' | 'checking' | 'new') {
  const form = status === 'new' ? { signEmail: username, signMobile: '9800000009' } : sampleForm(REGISTRATION[type], { orgName: name, ...extra });
  const district = String(form.district ?? '');
  const place = findPlace(district);
  db.orgs.push({
    id, type, name, applicationId: `APP-2026-${String(++db.seq).padStart(5, '0')}`, form, version: 1, reviewComments: '', flags: [], history: [{ at: db.today, text: 'Account opened and platform terms accepted' }],
    status: status === 'approved' ? (type === 'funder' ? 'Active' : 'Approved') : status === 'checking' ? 'Being checked' : 'Registered',
    state: form.state ? String(form.state) : undefined, district: district || undefined, lat: place?.lat, lng: place?.lng,
  });
  const o = db.orgs[db.orgs.length - 1];
  if (status === 'approved') {
    o.approvedOn = db.today;
    if (type === 'ngo') {
      o.tier = tierFor(o); o.score = 60; o.tierSince = db.today;
      // one NGO still has creches waiting for a sample visit
      o.checkedCreches = id === 'ngo-gram' ? 0 : Number(o.form.crechesRun);
      o.capacityConfirmed = id === 'ngo-sahyog';
      rescore(o);
    }
    if (type !== 'agency') { o.onboarding = sampleForm(ONBOARDING[type], type === 'funder' ? { sites: district, prefStates: [String(form.state)] } : {}); o.onboardedOn = db.today; }
  }
  if (status === 'checking') o.submittedOn = '2026-11-27';
  user({ id: `u-${id}`, role: type, username, name, orgId: id });
}

/** the sample data is the same on every start, including the random choice of audit agency */
export function seed() {
  const random = Math.random;
  Math.random = () => 0;
  try { build(); } finally { Math.random = random; }
}

function build() {
  Object.assign(db, {
    today: '2026-06-01', accounts: [], secrets: {}, orgs: [], needs: [], ngoRequests: [], requests: [], choices: [], connections: [], grievances: [], actions: [], notices: [], presets: [], log: [], otps: {}, seq: 100,
    guidelines: [
      { id: 'gl-1', title: 'Minimum standard (safety critical)', version: 1, startsOn: '2026-06-01', text: 'Safe building with two exits; one trained worker for ten children; drinking water and a clean toilet; no child left without an adult; background checks before joining; serious incidents reported within 24 hours. Breaking this standard is serious.' },
      { id: 'gl-2', title: 'Who can join', version: 1, startsOn: '2026-06-01', text: 'NGOs registered as a Trust, Society or Section 8 Company with at least 3 years of experience, 12A, 80G and CSR-1. Funders are companies or company foundations with CSR-1. Audit agencies are listed after the Ministry validates their documents.' },
    ],
    rules: [{ id: 'rule-1', version: 1, startsOn: '2026-06-01', status: 'Active', distance: { slum: 50, rural: 100, construction: 75, industrial: 75 }, weights: { nearness: 3, experience: 3, performance: 2, capacity: 1, community: 1, fairShare: 0.5 }, funderWeights: 'To be set by the Ministry' }],
    views: [], rate: { crecheCost: { slum: STANDARD_COST, rural: STANDARD_COST, construction: STANDARD_COST, industrial: STANDARD_COST }, auditVisitFee: 12000, auditReportFee: 8000, effectiveOn: '2026-06-01', version: 1 },
  });
  user({ id: 'u-ministry', role: 'ministry', username: 'ministry@demo.test', name: 'Ministry Administrator' });
  for (const [id, state] of [['u-od', 'Odisha'], ['u-mh', 'Maharashtra'], ['u-jh', 'Jharkhand']]) user({ id, role: 'state', username: `state.${state.toLowerCase()}@demo.test`, name: `State of ${state}`, state, mustReset: id === 'u-jh' });

  organisation('ngo-sahyog', 'ngo', 'Sahyog Childcare Trust', 'sahyog@demo.test', { regNo: 'REG/OD/1001', pan: 'AABTS1001K', district: 'Keonjhar', years: 9, crechesRun: 18, capacity: 30, types: ['Rural', 'Industrial', 'Urban slum'], income1: 42000000, income2: 38000000, income3: 34000000, address: 'Station Road, Keonjhar', signMobile: '9800000001', account: '110000000001', account2: '110000000001', centres: 'Odisha, Keonjhar, Harichandanpur, Rural, 20, 2019' }, 'approved');
  organisation('ngo-gram', 'ngo', 'Gram Seva Society', 'gramseva@demo.test', { regNo: 'REG/OD/1002', pan: 'AABTG1002L', district: 'Sundargarh', years: 4, crechesRun: 2, capacity: 6, types: ['Rural'], income1: 2800000, income2: 2400000, income3: 2100000, address: 'Market Lane, Sundargarh', signName: 'Secretary', signMobile: '9800000002', account: '110000000002', account2: '110000000002', centres: 'Odisha, Sundargarh, Bonai, Rural, 40, 2022' }, 'approved');
  organisation('ngo-saksham', 'ngo', 'Saksham Early Years Foundation', 'saksham@demo.test', { regNo: 'REG/MH/2001', pan: 'AACCS2001M', orgType: 'Section 8 Company', state: 'Maharashtra', district: 'Pune', years: 12, crechesRun: 64, capacity: 40, types: ['Urban slum', 'Construction site', 'Rural', 'Industrial'], workStates: ['Maharashtra', 'Odisha'], income1: 140000000, income2: 120000000, income3: 110000000, address: 'Camp Area, Pune', signName: 'Chief Executive', signMobile: '9800000003', account: '110000000003', account2: '110000000003', centres: 'Maharashtra, Pune, Yerwada, Urban slum, 600, 2015' }, 'approved');
  organisation('ngo-nayi', 'ngo', 'Nayi Disha Samiti', 'nayidisha@demo.test', { regNo: 'REG/JH/3001', pan: 'AABTN3001P', state: 'Jharkhand', district: 'West Singhbhum', years: 6, crechesRun: 5, capacity: 8, address: 'Main Road, Chaibasa', signName: 'President', signMobile: '9800000004', account: '110000000004', account2: '110000000004' }, 'checking');
  organisation('fun-eastern', 'funder', 'Eastern Steel Foundation', 'eastern@demo.test', { regNo: 'REG/CO/9001', pan: 'AACCE9001F', orgType: 'Company Foundation', district: 'Keonjhar', signMobile: '9800000011', address: 'Works Colony, Keonjhar' }, 'approved');
  organisation('fun-coastal', 'funder', 'Coastal Energy Limited', 'coastal@demo.test', { regNo: 'REG/CO/9002', pan: 'AACCC9002F', orgType: 'Company', state: 'Maharashtra', district: 'Pune', signName: 'Company Secretary', signMobile: '9800000012', address: 'Business Park, Pune' }, 'approved');
  organisation('fun-horizon', 'funder', 'Horizon Infra Foundation', 'horizon@demo.test', {}, 'new');
  for (const [id, name, mail, n, states] of [['agy-verity', 'Verity Audit Associates', 'verity@demo.test', '1', ['Odisha', 'Jharkhand', 'Maharashtra']], ['agy-samiksha', 'Samiksha and Company', 'samiksha@demo.test', '2', ['Odisha', 'Maharashtra']], ['agy-eastline', 'Eastline Assurance', 'eastline@demo.test', '3', ['Odisha', 'Jharkhand']]] as const) {
    organisation(id, 'agency', name, mail, { regNo: `REG/AU/80${n}`, pan: `AAFFV800${n}Q`, workStates: [...states], signName: `Partner ${n}`, signMobile: `980000002${n}`, address: `Audit House ${n}` }, 'approved');
  }
  organisation('agy-nirikshan', 'agency', 'Nirikshan Partners', 'nirikshan@demo.test', { regNo: 'REG/AU/809', pan: 'AAFFN8009Q', signName: 'Managing Partner', signMobile: '9800000029', address: 'Audit House 9' }, 'checking');
  // one creche worker login for each approved NGO, in the local language
  user({ id: 'u-worker', role: 'worker', username: '9000000001', name: 'Creche worker, Sahyog', orgId: 'ngo-sahyog', state: 'Odisha', language: 'or' });
  user({ id: 'u-worker-gram', role: 'worker', username: '9000000021', name: 'Creche worker, Gram Seva', orgId: 'ngo-gram', state: 'Odisha', language: 'or' });
  user({ id: 'u-worker-saksham', role: 'worker', username: '9000000031', name: 'Creche worker, Saksham', orgId: 'ngo-saksham', state: 'Maharashtra', language: 'mr' });

  const act = (table: Record<string, (x: { p: Record<string, unknown>; by: string }) => unknown>, name: string, by: string, p: Record<string, unknown>) => table[name]({ p, by }) as Record<string, string>;
  const m = (name: string, by: string, p: Record<string, unknown>) => act(marketActions, name, by, p);
  const d = (name: string, by: string, p: Record<string, unknown>) => act(deliveryActions, name, by, p);
  const addNeed = (by: string, district: string, block: string, type: string, creches: number, priority: string, publish = true) => {
    const { id } = m('need.save', by, { district, block, anganwadi: `${block} Anganwadi centre`, type, creches, priority, indicators: 'Stunting 36%, wasting 24%, underweight 37%', source: 'State survey (sample figures)', sourceDate: '2026-05-15', buildings: 'One free community building', otherFunds: 'None recorded' });
    if (publish) m('need.publish', by, { id });
    return id;
  };
  const n1 = addNeed('u-od', 'Keonjhar', 'Harichandanpur', 'rural', 5, 'High');
  const n2 = addNeed('u-od', 'Jajpur', 'Danagadi', 'industrial', 4, 'Medium');
  const n3 = addNeed('u-mh', 'Pune', 'Yerwada', 'slum', 10, 'High');
  addNeed('u-od', 'Sundargarh', 'Bonai', 'rural', 8, 'High');
  addNeed('u-mh', 'Thane', 'Mumbra', 'construction', 6, 'Medium');
  addNeed('u-od', 'Koraput', 'Lamtaput', 'rural', 6, 'Low', false);

  // connection 1: running since July, with records, a report and a passed audit
  const c1 = m('choice.create', 'u-fun-eastern', { needId: n1, ngoId: 'ngo-sahyog', creches: 3, years: 1 }).id;
  const k1 = m('choice.respond', 'u-ngo-sahyog', { choiceId: c1, accept: true }).id;
  goTo('2026-06-05');
  for (const by of ['u-fun-eastern', 'u-ngo-sahyog', 'u-od']) d('agreement.sign', by, { connId: k1, method: 'DSC' });
  const conn1 = db.connections.find((c) => c.id === k1)!;
  const pay = (connId: string, part: number, ref: string, funder: string, ngo: string) => {
    const c = db.connections.find((x) => x.id === connId)!;
    const p = c.payments.find((x) => x.part === part)!;
    if (part > 1) { d('release.sign', funder, { connId, payId: p.id }); d('release.sign', ngo, { connId, payId: p.id }); }
    d('payment.mark', funder, { connId, payId: p.id, amount: p.amount, date: db.today, ref, connNumber: c.number });
    d('payment.confirm', ngo, { connId, payId: p.id, received: true });
    return p.id;
  };
  const first = pay(k1, 1, 'UTR2606001', 'u-fun-eastern', 'u-ngo-sahyog');
  d('agency.declare', `u-${conn1.agencyId}`, { connId: k1, interest: false });
  d('payment.match', `u-${conn1.agencyId}`, { connId: k1, payId: first });
  goTo('2026-07-01');
  for (const name of ['Harichandanpur Creche 1', 'Harichandanpur Creche 2', 'Harichandanpur Creche 3']) d('creche.add', 'u-ngo-sahyog', { connId: k1, name, address: `${name}, Keonjhar`, anganwadi: 'Harichandanpur Anganwadi centre', building: 'Community hall', hours: '8 am to 4 pm', workers: 2, startDate: '2026-07-01', bankAccount: '220000000141', bankIfsc: 'DEMO0001234' });
  d('start.report', 'u-ngo-sahyog', { connId: k1, note: 'All three creches open', photos: '3 photos with date and place' });
  d('start.confirm', 'u-od', { connId: k1 });
  conn1.crecheList.forEach((k) => (k.enrolled = 20));
  pay(k1, 2, 'UTR2607002', 'u-fun-eastern', 'u-ngo-sahyog');
  goTo('2026-09-28');
  d('report.submit', 'u-ngo-sahyog', { connId: k1, reportId: conn1.reports[0].id, moneyUsed: 760000, certificate: 'money-use-q1.pdf', trainedWorkers: 6, training: '6 workers completed refresher training', wagesPaidOnTime: true });
  d('report.review', 'u-od', { connId: k1, reportId: conn1.reports[0].id, accept: true });
  d('audit.submit', `u-${conn1.agencyId}`, { connId: k1, auditId: conn1.audits[0].id, visit: '2026-09-25', findings: 'Standard met; registers match bank statements.', evidence: 'visit-photos.pdf', result: 'Passed' });
  pay(k1, 3, 'UTR2609003', 'u-fun-eastern', 'u-ngo-sahyog');
  d('growth.add', 'u-od', { connId: k1, indicator: 'Underweight children', period: 'Start', source: 'State growth records', value: '37%' });
  goTo('2026-11-20');
  // connection 2: agreement waiting for signatures
  const c2 = m('choice.create', 'u-fun-coastal', { needId: n3, ngoId: 'ngo-saksham', creches: 4, years: 2 }).id;
  goTo('2026-11-22');
  const k2 = m('choice.respond', 'u-ngo-saksham', { choiceId: c2, accept: true }).id;
  d('agreement.sign', 'u-fun-coastal', { connId: k2, method: 'DSC' });
  // connections 3 and 4: one newly opened creche for each of the other two NGOs, so every creche worker has one
  const opened = ([
    { state: 'u-od', district: 'Sundargarh', block: 'Lahunipara', type: 'rural', funder: 'u-fun-coastal', ngo: 'ngo-gram', creche: 'Lahunipara Creche', account: '220000000143', ref: 'UTR2611001', pick: 0.9 },
    { state: 'u-mh', district: 'Nashik', block: 'Satpur', type: 'slum', funder: 'u-fun-eastern', ngo: 'ngo-saksham', creche: 'Satpur Creche', account: '220000000144', ref: 'UTR2611002', pick: 0.5 },
  ]).map((x) => {
    const need = addNeed(x.state, x.district, x.block, x.type, 1, 'Medium');
    const choice = m('choice.create', x.funder, { needId: need, ngoId: x.ngo, creches: 1, years: 1 }).id;
    const id = m('choice.respond', `u-${x.ngo}`, { choiceId: choice, accept: true }).id;
    const before = Math.random;
    Math.random = () => x.pick; // a different listed audit agency for each
    for (const by of [x.funder, `u-${x.ngo}`, x.state]) d('agreement.sign', by, { connId: id, method: 'DSC' });
    Math.random = before;
    pay(id, 1, x.ref, x.funder, `u-${x.ngo}`);
    d('creche.add', `u-${x.ngo}`, { connId: id, name: x.creche, address: `${x.block}, ${x.district}`, anganwadi: `${x.block} Anganwadi centre`, building: 'Community hall', hours: '8 am to 4 pm', workers: 2, startDate: db.today, bankAccount: x.account, bankIfsc: 'DEMO0001234' });
    d('start.report', `u-${x.ngo}`, { connId: id, note: 'The creche is open', photos: '2 photos with date and place' });
    d('start.confirm', x.state, { connId: id });
    const c = db.connections.find((k) => k.id === id)!;
    c.crecheList.forEach((k) => (k.enrolled = 20));
    return c;
  });
  // daily records for the last days
  goTo(END);
  for (const c of [conn1, ...opened]) {
    for (let i = 7; i >= 1; i--) {
      const date = addDays(END, -i);
      if (date < c.startConfirmedOn!) continue;
      for (const [j, k] of c.crecheList.entries()) {
        if (i === 2 && j === 2) continue; // one missing day
        c.daily.unshift({ id: nextId('day'), crecheId: k.id, date, present: 16 + ((i + j) % 4), meals: 16 + ((i + j) % 4), photos: 2, activities: 'Songs, stories and play', meetings: i === 5 ? 'Mothers’ meeting' : '', training: '', vhnd: i === 4 ? 12 : 0, incident: '', flags: [] });
      }
    }
  }
  // a funding request, a choice waiting for the NGO, an NGO report and a preset
  m('request.post', 'u-ngo-gram', { needId: db.needs.find((n) => n.block === 'Bonai')!.id, creches: 2, workers: 4, building: 'Panchayat room available', rent: 0, money: 800000 });
  m('choice.create', 'u-fun-eastern', { needId: n2, ngoId: 'ngo-sahyog', creches: 2, years: 1 });
  m('ngoRequest.add', 'u-ngo-gram', { type: 'New need', text: 'Bonai hamlets 4 km from the Anganwadi centre need a creche.', state: 'Odisha' });
  oversightActions['preset.save']({ by: 'u-od', p: { name: 'Odisha village creche', type: 'rural', hours: '8 hours', meals: '2 meals and 1 snack', ageGroup: '6 months to 3 years', staff: '2 workers for 20 children', building: 'Within the Anganwadi centre area', cost: STANDARD_COST, extra: 'Monthly health day' } });
  oversightActions['grievance.otp']({ by: '', p: { mobile: '9811111111' } });
  oversightActions['grievance.public']({ by: '', p: { mobile: '9811111111', code: db.otps['public:9811111111'].code, againstId: 'ngo-sahyog', state: 'Odisha', connectionId: k1, type: 'Delivery', matter: 'Creche opened late', description: 'The creche opened an hour late twice last week.', proof: '' } });
  for (const o of db.orgs) if (o.type === 'ngo' && o.status === 'Approved') rescore(o);
  db.notices.forEach((x, i) => { if (i > 25) x.read = true; });
}
