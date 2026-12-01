// Fixed lists, limits and form definitions taken from the FRS. Used by both the API and the web app.
import type { CrecheType, FormData, LangCode, OrgType, Role } from './types.js';

export const LANGUAGES: { code: LangCode; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'or', label: 'ଓଡ଼ିଆ' },
  { code: 'mr', label: 'मराठी' },
  { code: 'bn', label: 'বাংলা' },
  { code: 'ta', label: 'தமிழ்' },
];

export const STATES = ['Odisha', 'Maharashtra', 'Jharkhand', 'Madhya Pradesh', 'Tamil Nadu', 'West Bengal', 'Karnataka', 'Uttar Pradesh', 'Rajasthan', 'Gujarat', 'Bihar'];
export const STATE_CODE: Record<string, string> = { Odisha: 'OD', Maharashtra: 'MH', Jharkhand: 'JH', 'Madhya Pradesh': 'MP', 'Tamil Nadu': 'TN', 'West Bengal': 'WB', Karnataka: 'KA', 'Uttar Pradesh': 'UP', Rajasthan: 'RJ', Gujarat: 'GJ', Bihar: 'BR' };

/** the local language of a State; the creche worker screens open in it */
export const LOCAL_LANGUAGE: Record<string, LangCode> = { Odisha: 'or', Maharashtra: 'mr', Jharkhand: 'hi', 'Madhya Pradesh': 'hi', 'Tamil Nadu': 'ta', 'West Bengal': 'bn', 'Uttar Pradesh': 'hi', Rajasthan: 'hi', Bihar: 'hi' };

/** actions a user added by an organisation may use; the Administrator (signing person) may use all */
const EVERYONE = ['password.change', 'language.set', 'notice.read', 'view.open', 'match.run'];
const PERMITTED: Record<string, string[]> = {
  Programme: ['request.post', 'request.withdraw', 'choice.create', 'choice.respond', 'basket.commit', 'filters.save', 'interest.add', 'message.send', 'ngoRequest.add', 'creche.add', 'start.report', 'report.submit', 'fixplan.submit', 'audit.dispute', 'agreement.comment', 'amendment.add', 'grievance.raise', 'grievance.reply', 'grievance.appeal', 'action.reply', 'agency.declare', 'audit.submit', 'audit.second', 'audit.final'],
  Finance: ['payment.mark', 'payment.confirm', 'payment.proof', 'payment.match', 'report.submit', 'message.send', 'grievance.raise'],
  'View only': [],
};
export const PERMISSIONS = [['Programme', 'Programme: matching, creches, reports and audits'], ['Finance', 'Finance: payments and reports'], ['View only', 'View only']] as [string, string][];
export const canDo = (permission: string | undefined, action: string) => !permission || permission === 'Administrator' || EVERYONE.includes(action) || !!PERMITTED[permission]?.includes(action);
/** weights of the last four quarters in the performance score, newest first */
export const QUARTER_WEIGHTS = [40, 30, 20, 10];
export const IMPACT_INDICATORS = ['Children underweight', 'Children stunted', 'Average attendance'];

export const CRECHE_TYPES: { id: CrecheType; label: string; distanceKm: number }[] = [
  { id: 'slum', label: 'Urban slum', distanceKm: 50 },
  { id: 'rural', label: 'Rural', distanceKm: 100 },
  { id: 'construction', label: 'Construction site', distanceKm: 75 },
  { id: 'industrial', label: 'Industrial', distanceKm: 75 },
];
export const typeName = (t: CrecheType) => CRECHE_TYPES.find((x) => x.id === t)?.label ?? t;
export const CHILDREN_PER_CRECHE = 20;
export const STANDARD_COST = 400000;

export const ROLE_NAME: Record<Role, string> = { ministry: 'Ministry Administrator', state: 'State Government', ngo: 'NGO', worker: 'Creche Worker', funder: 'CSR Funder', agency: 'Audit Agency' };

export const TIERS = [
  { tier: 1 as const, name: 'Established', years: 10, creches: 50, income: 100000000, types: ['slum', 'rural', 'construction', 'industrial'] as CrecheType[] },
  { tier: 2 as const, name: 'Growing', years: 7, creches: 15, income: 30000000, types: ['slum', 'rural', 'construction', 'industrial'] as CrecheType[] },
  { tier: 3 as const, name: 'Emerging', years: 5, creches: 3, income: 5000000, types: ['slum', 'rural'] as CrecheType[] },
  { tier: 4 as const, name: 'Starter', years: 3, creches: 1, income: 2000000, types: ['rural'] as CrecheType[] },
];
export const TIER_MOVES = [
  ['Move up one Tier', 'Four quarters in the Tier; score of 75 or more in the last two quarters; one audit passed; no open warning of step 2 or higher for 12 months; next Tier’s conditions met', 'Automatic'],
  ['Stay', 'Score of 50 to 74, or an open step 1 warning', 'Automatic'],
  ['No new connections', 'Score below 50 two quarters in a row; current work continues under watch', 'Automatic; State notified'],
  ['Move down one Tier', 'Not fixed in two more quarters, or a pause (step 3)', 'State'],
  ['Trial period', 'First connection of a Tier 3 or 4 NGO: monthly report, checked at each quarterly audit', 'Automatic'],
];

export const ACTION_STEPS = [
  { step: 0, name: 'Watch', example: 'One target missed in a month, or a report up to 7 days late', effect: 'Automatic reminder; 15 days to reply', by: 'System' },
  { step: 1, name: 'Fix plan', example: 'Same target missed two months running, or an audit says “at risk”', effect: 'Plan due in 10 days; next payment held until it is accepted; no move up a Tier', by: 'State officer' },
  { step: 2, name: 'Formal notice', example: 'Plan not followed, repeated misses, missing proof', effect: '15 days to reply; score cut by 10 points; Tier frozen; not suggested in that State', by: 'State' },
  { step: 3, name: 'Pause', example: 'Proven serious breach: creche not running, money without proof, child safety failure', effect: 'All payments stop; no new connections anywhere', by: 'State; shown to the Ministry within 2 days' },
  { step: 4, name: 'Removal', example: 'Not fixed 90 days after a pause, or a proven serious breach', effect: 'Approval cancelled; connections moved; may apply again after 12 months', by: 'State' },
  { step: 5, name: 'Ban', example: 'Proven fraud, misuse of money or a crime against a child', effect: 'Barred for a period set by the State; visible in all States', by: 'State, after a hearing' },
];

export const TARGETS = [
  ['Enrolment', 'Children enrolled out of 20', '85% or more', 'Monthly'],
  ['Attendance', 'Average daily attendance out of those enrolled', '80% or more', 'Monthly'],
  ['Meals', 'Days meals were served out of days the creche is open', '95% or more', 'Monthly'],
  ['Growth checks', 'Children measured in the month', '90% or more', 'Monthly'],
  ['Staff', 'Trained workers in place out of those required', '100%', 'Quarterly'],
  ['Wages', 'Staff paid on time', '100%', 'Quarterly'],
  ['Safety', 'Serious incidents reported within 24 hours', 'None unreported', 'Each event'],
  ['Health result', 'Fall in underweight children, start against month 12', 'About 25%, as in the pilot proposal', 'Quarterly'],
  ['VHND', 'Children mobilised for the Village Health and Nutrition Day', 'To be set', 'Monthly'],
  ['Activities', 'Community meetings, early learning and worker training held', 'To be set', 'Monthly'],
];

export const SCORE_PARTS = [
  { part: 'Targets met', share: 35, regain: 'Meet enrolment, attendance, meals and growth check targets each month.' },
  { part: 'Reports on time and accepted', share: 20, regain: 'Send each report before its due date and correct returned ones.' },
  { part: 'Audit results', share: 20, regain: 'Close fix plans and pass the next quarterly audit.' },
  { part: 'Money handling', share: 15, regain: 'Attach money-use certificates and pay staff on time.' },
  { part: 'Feedback and grievances', share: 10, regain: 'Close grievances within 15 days.' },
];

export const CREDIT_LEVELS = [
  { level: 'Patron', min: 2000 }, { level: 'Champion', min: 500 }, { level: 'Partner', min: 100 }, { level: 'Supporter', min: 1 },
];

export const IMPACT_STAGES = [
  ['Plan', 'From day one', 'Creches, children, total cost and cost per child', 'Planned'],
  ['Pilot result', 'From day one', 'The Odisha pilot’s reported 25% fall in underweight children', 'Pilot result, not a promise'],
  ['Likely range', 'After 4 audited quarters and 30 similar creches', 'Middle result and usual range', 'Based on 30 creches over 4 quarters'],
  ['Forecast', 'After several years', 'Range adjusted for NGO and place', 'Forecast'],
];

/** time limits, all in days */
export const DAYS = { review: 10, reviewReminder: 7, accept: 5, rehold: 5, sign: 15, signReminder: 10, noResponse: 30, confirmPayment: 3, paymentLate: 21, paymentDispute: 30, missedRecord: 2, auditReply: 10, grievanceReply: 15, appeal: 30, notice: 15, actionAppeal: 30, refund: 30, closingSign: 15, renewalBefore: 90, notRunning: 90, reportReminder: 5 };

export const OPEN_POINTS = [
  'Agreement signing: online or offline', 'Contingency fund before renewal and after closing', 'Parent identity on the public grievance page', 'Amount held back until closing',
  'Password, one-time code, login and session rules', 'Who confirms that a creche is running', 'Weights of the funder score', 'Where portal data is kept',
];

// ---------------------------------------------------------------- forms
export interface Field {
  key: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'select' | 'multi' | 'check' | 'file' | 'area';
  required?: boolean;
  options?: string[];
  pattern?: [RegExp, string];
  hint?: string;
  /** shown and required only when this returns true */
  when?: (d: FormData) => boolean;
  sample?: string | number | boolean | string[];
}
export interface Section { title: string; fields: Field[] }

const PAN: [RegExp, string] = [/^[A-Z]{5}[0-9]{4}[A-Z]$/, 'PAN is 5 letters, 4 digits, 1 letter'];
const MOBILE: [RegExp, string] = [/^[6-9][0-9]{9}$/, 'Mobile number is 10 digits starting 6 to 9'];
const EMAIL: [RegExp, string] = [/^\S+@\S+\.\S+$/, 'Enter a valid email'];
const CSR1: [RegExp, string] = [/^CSR[0-9]{8}$/, 'CSR-1 number is "CSR" followed by 8 digits'];
const IFSC: [RegExp, string] = [/^[A-Z]{4}0[A-Z0-9]{6}$/, 'IFSC is 4 letters, "0", then 6 letters or digits'];
const PIN: [RegExp, string] = [/^[0-9]{6}$/, 'PIN code is 6 digits'];

const organisation = (types: string[]): Section => ({
  title: 'Organisation detail',
  fields: [
    { key: 'orgName', label: 'Organisation name', type: 'text', required: true },
    { key: 'orgType', label: 'Organisation type', type: 'select', options: types, required: true, sample: types[0] },
    { key: 'regNo', label: 'Registration number', type: 'text', required: true, sample: 'REG/2012/04417' },
    { key: 'regDate', label: 'Date of registration', type: 'date', required: true, sample: '2012-06-18' },
    { key: 'address', label: 'Registered address', type: 'area', required: true, sample: 'Plot 14, Station Road' },
    { key: 'state', label: 'State', type: 'select', options: STATES, required: true, sample: 'Odisha' },
    { key: 'district', label: 'District', type: 'text', required: true, sample: 'Keonjhar' },
    { key: 'pin', label: 'PIN code', type: 'text', required: true, pattern: PIN, sample: '758001' },
    { key: 'signName', label: 'Signing person: name', type: 'text', required: true, sample: 'Authorised Signatory' },
    { key: 'signRole', label: 'Signing person: designation', type: 'text', required: true, sample: 'Director' },
    { key: 'signEmail', label: 'Signing person: email', type: 'text', required: true, pattern: EMAIL, sample: 'signatory@example.org' },
    { key: 'signMobile', label: 'Signing person: mobile', type: 'text', required: true, pattern: MOBILE, sample: '9876500000' },
    { key: 'website', label: 'Website', type: 'text' },
  ],
});

export const REGISTRATION: Record<OrgType, Section[]> = {
  ngo: [
    organisation(['Trust', 'Society', 'Section 8 Company']),
    { title: 'Legal registrations', fields: [
      { key: 'regCert', label: 'Registration certificate', type: 'file', required: true },
      { key: 'pan', label: 'PAN', type: 'text', required: true, pattern: PAN, sample: 'AABTS4521K' },
      { key: 'panFile', label: 'PAN card', type: 'file', required: true },
      { key: 'darpan', label: 'NGO Darpan ID', type: 'text', required: true, sample: 'OD/2017/0160021' },
      { key: 'csr1', label: 'CSR-1 number', type: 'text', required: true, pattern: CSR1, sample: 'CSR00012345' },
      { key: 'csr1File', label: 'CSR-1 certificate', type: 'file', required: true },
      { key: 'a12', label: '12A number', type: 'text', required: true, sample: '12A/CTC/2014/55' },
      { key: 'a12Valid', label: '12A valid until', type: 'date', required: true, sample: '2029-03-31' },
      { key: 'a12File', label: '12A certificate', type: 'file', required: true },
      { key: 'g80', label: '80G number', type: 'text', required: true, sample: '80G/CTC/2014/77' },
      { key: 'g80Valid', label: '80G valid until', type: 'date', required: true, sample: '2029-03-31' },
      { key: 'g80File', label: '80G certificate', type: 'file', required: true },
      { key: 'gstReg', label: 'Registered under GST', type: 'check' },
      { key: 'gst', label: 'GST number', type: 'text', required: true, when: (d) => !!d.gstReg, pattern: [/^[0-9A-Z]{15}$/, 'GST number is 15 characters'] },
      { key: 'empanel', label: 'Empanelment certificate (if any)', type: 'file' },
    ] },
    { title: 'Experience and capacity', fields: [
      { key: 'years', label: 'Years of experience (minimum 3)', type: 'number', required: true, sample: 8 },
      { key: 'childYears', label: 'Years with children under 6', type: 'number', required: true, sample: 6 },
      { key: 'csrYears', label: 'Years of similar work (CSR eligibility)', type: 'number', required: true, sample: 8 },
      { key: 'crechesRun', label: 'Creches run so far', type: 'number', required: true, sample: 18 },
      { key: 'centres', label: 'Creches run: State, district, location, type, children, since when', type: 'area', required: true, sample: 'Odisha, Keonjhar, Harichandanpur, Rural, 20, 2019' },
      { key: 'mentor', label: 'Mentor NGO', type: 'text', required: true, when: (d) => Number(d.crechesRun) === 0, hint: 'Needed if you have not yet run a creche' },
      { key: 'mentorConsent', label: 'Mentor NGO has consented', type: 'check', required: true, when: (d) => Number(d.crechesRun) === 0 },
      { key: 'workStates', label: 'States of work', type: 'multi', options: STATES, required: true, sample: ['Odisha'] },
      { key: 'languages', label: 'Languages', type: 'multi', options: LANGUAGES.map((l) => l.label), required: true, sample: ['English', 'ଓଡ଼ିଆ'] },
      { key: 'travelKm', label: 'Distance you can cover (km)', type: 'number', required: true, sample: 90 },
      { key: 'staff', label: 'Staff and trained creche workers', type: 'number', required: true, sample: 42 },
      { key: 'types', label: 'Creche types offered', type: 'multi', options: CRECHE_TYPES.map((t) => t.label), required: true, sample: ['Rural', 'Urban slum'] },
      { key: 'capacity', label: 'Creches you can add in the next 12 months', type: 'number', required: true, sample: 12 },
    ] },
    { title: 'Money and bank details', fields: [
      { key: 'income1', label: 'Income, last year (₹)', type: 'number', required: true, sample: 42000000 },
      { key: 'income2', label: 'Income, year before (₹)', type: 'number', required: true, sample: 36000000 },
      { key: 'income3', label: 'Income, third year (₹)', type: 'number', required: true, sample: 30000000 },
      { key: 'itr', label: 'Income tax returns, 3 years', type: 'file', required: true },
      { key: 'accounts', label: 'Audited accounts, 3 years', type: 'file', required: true },
      { key: 'grants', label: 'Largest grant, current grants and audit remarks', type: 'area', required: true, sample: 'Largest ₹80 lakh; two current grants; no serious remark' },
      { key: 'bankName', label: 'Bank account name', type: 'text', required: true, hint: 'Must match the organisation name' },
      { key: 'account', label: 'Account number', type: 'text', required: true, pattern: [/^[0-9]{9,18}$/, 'Account number is 9 to 18 digits'], sample: '000111222333' },
      { key: 'account2', label: 'Account number again', type: 'text', required: true, sample: '000111222333' },
      { key: 'ifsc', label: 'IFSC', type: 'text', required: true, pattern: IFSC, sample: 'DEMO0001234' },
      { key: 'cheque', label: 'Cancelled cheque', type: 'file', required: true },
    ] },
    { title: 'Child safety and consent', fields: [
      { key: 'cpp', label: 'Child protection policy', type: 'file', required: true },
      { key: 'pocso', label: 'We comply with the law protecting children from sexual offences', type: 'check', required: true },
      { key: 'background', label: 'Staff background checks', type: 'area', required: true, sample: 'Police verification before joining' },
      { key: 'complaints', label: 'Complaint process', type: 'file', required: true },
      { key: 'food', label: 'Food safety steps', type: 'file', required: true },
      { key: 'standard', label: 'We accept the minimum standard and code of conduct', type: 'check', required: true },
    ] },
  ],
  funder: [
    organisation(['Company', 'Company Foundation']),
    { title: 'Company and CSR details', fields: [
      { key: 'cin', label: 'Company registration number (CIN)', type: 'text', required: true, pattern: [/^[A-Z0-9]{21}$/, 'CIN is 21 characters'], sample: 'U27100OR2008PLC009999' },
      { key: 'pan', label: 'PAN', type: 'text', required: true, pattern: PAN, sample: 'AACCE1234F' },
      { key: 'csr1', label: 'CSR-1 number', type: 'text', required: true, pattern: CSR1, sample: 'CSR00054321' },
      { key: 'csrContact', label: 'CSR contact (name, email, mobile)', type: 'text', required: true, sample: 'CSR Lead, csr@example.com, 9876511111' },
      { key: 'finContact', label: 'Finance contact (name, email, mobile)', type: 'text', required: true, sample: 'Finance Lead, finance@example.com, 9876522222' },
      { key: 'credit', label: 'Public credit choice', type: 'select', options: ['Named', 'Unnamed', 'None'], required: true, sample: 'Named' },
      { key: 'regCert', label: 'Company registration', type: 'file', required: true },
      { key: 'panFile', label: 'PAN card', type: 'file', required: true },
      { key: 'csr1File', label: 'CSR-1 certificate', type: 'file', required: true },
      { key: 'authority', label: 'Proof of signing authority', type: 'file', required: true },
    ] },
  ],
  agency: [
    organisation(['Firm']),
    { title: 'Firm and team details', fields: [
      { key: 'pan', label: 'PAN', type: 'text', required: true, pattern: PAN, sample: 'AAFFA7788Q' },
      { key: 'team', label: 'Team qualifications', type: 'area', required: true, sample: '4 chartered accountants, 3 child development specialists' },
      { key: 'workStates', label: 'States covered', type: 'multi', options: STATES, required: true, sample: ['Odisha', 'Jharkhand'] },
      { key: 'languages', label: 'Languages covered', type: 'multi', options: LANGUAGES.map((l) => l.label), required: true, sample: ['English', 'हिन्दी'] },
      { key: 'regCert', label: 'Firm registration', type: 'file', required: true },
      { key: 'panFile', label: 'PAN card', type: 'file', required: true },
      { key: 'teamFile', label: 'Proof of team qualifications', type: 'file', required: true },
    ] },
  ],
};

export const ONBOARDING: Record<'ngo' | 'funder', Section[]> = {
  ngo: [
    { title: 'Privacy and legal readiness', fields: [
      { key: 'guardian', label: 'How you take the guardian’s consent for photographs of children', type: 'area', required: true, sample: 'Written consent at enrolment, kept with the child file' },
      { key: 'dataPromise', label: 'We make the data protection promise (only totals about children go on the portal)', type: 'check', required: true },
    ] },
    { title: 'Technical and security readiness', fields: [
      { key: 'techNote', label: 'Notes for the technical team (requirements to be updated by the Technical Team)', type: 'area' },
    ] },
    { title: 'Governance contacts', fields: [
      { key: 'programmeHead', label: 'Programme head (name, email, mobile)', type: 'text', required: true, sample: 'Programme Head, ph@example.org, 9876533333' },
      { key: 'financeContact', label: 'Finance contact (name, email, mobile)', type: 'text', required: true, sample: 'Finance Officer, fo@example.org, 9876544444' },
      { key: 'safetyOfficer', label: 'Child safety officer (name, email, mobile)', type: 'text', required: true, sample: 'Safety Officer, cs@example.org, 9876555555' },
      { key: 'grievanceContact', label: 'Grievance contact (name, email, mobile)', type: 'text', required: true, sample: 'Grievance Officer, go@example.org, 9876566666' },
    ] },
    { title: 'Legal / self declaration (NGO promise)', fields: [
      { key: 'p1', label: 'Money is used only for the funded work, with a separate bank account for each connection', type: 'check', required: true },
      { key: 'p2', label: 'Audits and bank statements are allowed; signing persons answer for false statements', type: 'check', required: true },
      { key: 'p3', label: 'We accept bans for serious breach and will help in recovering money', type: 'check', required: true },
      { key: 'signMethod', label: 'Signed by', type: 'select', options: ['DSC', 'Signed copy uploaded'], required: true, sample: 'DSC' },
      { key: 'signedCopy', label: 'Signed copy', type: 'file', required: true, when: (d) => d.signMethod === 'Signed copy uploaded' },
    ] },
  ],
  funder: [
    { title: 'Privacy and legal readiness', fields: [
      { key: 'dataPromise', label: 'We make the data protection promise', type: 'check', required: true },
    ] },
    { title: 'Technical and security readiness', fields: [
      { key: 'techNote', label: 'Notes for the technical team (requirements to be updated by the Technical Team)', type: 'area' },
    ] },
    { title: 'Funder preferences', fields: [
      { key: 'budget', label: 'Yearly CSR budget (₹)', type: 'number', required: true, sample: 50000000 },
      { key: 'childcare', label: 'Amount for childcare (₹)', type: 'number', required: true, sample: 20000000 },
      { key: 'promised', label: 'Amount already promised (₹)', type: 'number', required: true, sample: 0 },
      { key: 'sites', label: 'Company sites (district names)', type: 'text', required: true, sample: 'Keonjhar' },
      { key: 'prefStates', label: 'Preferred States', type: 'multi', options: STATES, required: true, sample: ['Odisha'] },
      { key: 'prefDistricts', label: 'Preferred districts', type: 'text', sample: 'Keonjhar, Sundargarh' },
      { key: 'prefTypes', label: 'Creche types', type: 'multi', options: CRECHE_TYPES.map((t) => t.label), required: true, sample: ['Rural'] },
      { key: 'minCreches', label: 'Smallest number of creches', type: 'number', required: true, sample: 1 },
      { key: 'maxCreches', label: 'Largest number of creches', type: 'number', required: true, sample: 20 },
      { key: 'minTier', label: 'Minimum Tier', type: 'select', options: ['Any', '1', '2', '3'], required: true, sample: 'Any' },
      { key: 'approvalTime', label: 'Approval time', type: 'text', required: true, sample: '2 weeks' },
      { key: 'payDates', label: 'Payment dates', type: 'text', required: true, sample: 'Within 10 days of each stage' },
      { key: 'reportFormat', label: 'Report format', type: 'text', required: true, sample: 'BRSR' },
      { key: 'interest', label: 'Non-binding interest before the budget year (optional)', type: 'area' },
    ] },
    { title: 'Legal / self declaration (funder terms)', fields: [
      { key: 't1', label: 'We pay on time, quote the connection number and accept recording of payments', type: 'check', required: true },
    ] },
  ],
};

export const visible = (f: Field, d: FormData) => !f.when || f.when(d);

/** errors section by section; empty when the form can be submitted */
export function validateForm(sections: Section[], d: FormData, today: string): { section: string; key: string; error: string }[] {
  const out: { section: string; key: string; error: string }[] = [];
  for (const s of sections) {
    for (const f of s.fields) {
      if (!visible(f, d)) continue;
      const v = d[f.key];
      const empty = v === undefined || v === '' || v === false || (Array.isArray(v) && !v.length);
      const add = (error: string) => out.push({ section: s.title, key: f.key, error });
      if (empty) { if (f.required) add(`${f.label}: required`); continue; }
      if (f.pattern && !f.pattern[0].test(String(v))) add(f.pattern[1]);
      if (f.type === 'number' && !(Number(v) >= 0)) add(`${f.label}: numbers are zero or more`);
      if (f.type === 'file' && !/\.(pdf|jpe?g|png)$/i.test(String(v))) add(`${f.label}: PDF, JPG or PNG only`);
    }
  }
  if (d.regDate && String(d.regDate) > today) out.push({ section: 'Organisation detail', key: 'regDate', error: 'Date of registration cannot be in the future' });
  for (const [key, label] of [['a12Valid', '12A'], ['g80Valid', '80G']]) if (d[key] && String(d[key]) <= today) out.push({ section: 'Legal registrations', key, error: `${label} validity must be in the future` });
  if (d.years !== undefined && d.years !== '' && Number(d.years) < 3) out.push({ section: 'Experience and capacity', key: 'years', error: 'At least 3 years of experience are needed' });
  if (d.account && d.account2 && d.account !== d.account2) out.push({ section: 'Money and bank details', key: 'account2', error: 'The two account numbers do not match' });
  if (d.bankName && d.orgName && String(d.bankName).trim().toLowerCase() !== String(d.orgName).trim().toLowerCase()) out.push({ section: 'Money and bank details', key: 'bankName', error: 'Account name must match the organisation name' });
  return out;
}

/** sample answers, so the demo can be tried without typing real details */
export function sampleForm(sections: Section[], extra: FormData = {}): FormData {
  const out: FormData = {};
  for (const f of sections.flatMap((s) => s.fields)) {
    if (f.sample !== undefined) out[f.key] = f.sample;
    else if (f.type === 'file') out[f.key] = `sample-${f.key}.pdf`;
    else if (f.type === 'check' && f.required) out[f.key] = true;
  }
  const merged = { ...out, ...extra };
  if (merged.orgName && sections.some((s) => s.fields.some((f) => f.key === 'bankName'))) merged.bankName = merged.orgName;
  return merged;
}

/** password of the seeded demo accounts (demo data only) */
export const DEMO_PASSWORD = 'Demo@Creche2026';

export const passwordProblem = (p: string) =>
  p.length >= 10 && /[A-Z]/.test(p) && /[a-z]/.test(p) && /[0-9]/.test(p) && /[^A-Za-z0-9]/.test(p) ? '' : 'Use at least 10 characters with upper case, lower case, a number and a special character';

export function money(n: number): string {
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2).replace(/\.?0+$/, '')} Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(2).replace(/\.?0+$/, '')} lakh`;
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}
export const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
export const showDate = (d?: string) => (d ? new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—');
