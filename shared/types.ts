// Domain types of the Open Creche Network portal, following the FRS (records and status values: Annexure B).

export interface LatLng { lat: number; lng: number }

export type Role = 'ministry' | 'state' | 'ngo' | 'worker' | 'funder' | 'agency';
export type OrgType = 'ngo' | 'funder' | 'agency';
export type LangCode = 'en' | 'hi' | 'or' | 'mr' | 'bn' | 'ta';
export type CrecheType = 'slum' | 'rural' | 'construction' | 'industrial';
export type Priority = 'High' | 'Medium' | 'Low';
export type FormData = Record<string, string | number | boolean | string[] | undefined>;

/** what a user added by an organisation may do; the signing person is the Administrator */
export type Permission = 'Administrator' | 'Programme' | 'Finance' | 'View only';

export interface RestrictedView { id: string; on: string; by: string; role: Role; orgIds: string[]; connId?: string; what: string }
export interface BankChange { bankName: string; account: string; ifsc: string; cheque: string; on: string; status: 'Waiting' | 'Refused'; comments?: string }
export interface ImpactRow { indicator: string; start: string; middle: string; end: string }

export interface Account {
  permission?: Permission;
  id: string;
  role: Role;
  username: string;
  name: string;
  orgId?: string;
  state?: string;
  language: LangCode;
  mustReset: boolean;
  active: boolean;
}

export type AppStatus = 'Registered' | 'Being checked' | 'Sent Back' | 'On hold' | 'Approved' | 'Active' | 'Rejected' | 'Paused' | 'Removed' | 'Banned' | 'Restricted' | 'Withdrawn';

export interface Org {
  /** creches run that were checked by documents, a State support letter or a sample visit; the rest count half */
  checkedCreches?: number;
  /** stated capacity is confirmed at the first quarterly audit; until then it counts half in ranking */
  capacityConfirmed?: boolean;
  /** quarterly scores behind the performance score, newest first */
  quarters?: { label: string; weight: number; score: number }[];
  tierSince?: string;
  noNewConnections?: boolean;
  bankChange?: BankChange;
  id: string;
  type: OrgType;
  applicationId: string;
  name: string;
  status: AppStatus;
  /** registration form answers (draft until submitted) */
  form: FormData;
  version: number;
  history: { at: string; text: string }[];
  reviewComments: string;
  submittedOn?: string;
  approvedOn?: string;
  flags: string[];
  onboarding?: FormData;
  onboardedOn?: string;
  // NGO
  tier?: 1 | 2 | 3 | 4;
  score?: number;
  scoreParts?: { part: string; share: number; got: number; howToRegain: string }[];
  badges?: string[];
  state?: string;
  district?: string;
  lat?: number;
  lng?: number;
  banUntil?: string;
}

export type NeedStatus = 'Draft' | 'Open' | 'Partly filled' | 'Filled' | 'Running' | 'Closed';
export interface Need {
  /** set when funding stopped midway and a new funder is wanted */
  newFunderSought?: string;
  /** a State may change the distance limit for one need */
  distanceKm?: number;
 
  id: string;
  state: string;
  district: string;
  block: string;
  anganwadi: string;
  lat: number;
  lng: number;
  type: CrecheType;
  creches: number;
  priority: Priority;
  children: number;
  indicators: string;
  source: string;
  sourceDate: string;
  addedReason: string;
  hours: string;
  meals: string;
  buildings: string;
  otherFunds: string;
  extraStandards: string;
  status: NeedStatus;
  createdOn: string;
  publishedOn?: string;
  closeReason?: string;
  noResponseNotified?: boolean;
  /** computed for the viewer */
  openCreches?: number;
}

export interface NgoRequest { id: string; ngoId: string; type: 'New need' | 'New feature' | 'Change'; text: string; state: string; status: 'Sent' | 'Seen' | 'Done'; on: string }

export interface FundingRequest {
  id: string;
  ngoId: string;
  needId: string;
  creches: number;
  workers: number;
  building: string;
  rent: number;
  money: number;
  funded: number;
  status: 'Open' | 'Partly funded' | 'Funded' | 'Withdrawn';
  on: string;
}

export interface Choice {
  id: string;
  needId: string;
  funderId: string;
  ngoId: string;
  creches: number;
  years: number;
  requestId?: string;
  status: 'Chosen' | 'Accepted' | 'Declined' | 'Expired';
  on: string;
  holdUntil: string;
  reason?: string;
  warnings: string[];
}

export type Party = 'funder' | 'ngo' | 'state';
export interface Signature { by: string; method: 'DSC' | 'Signed upload'; on: string }

export interface Payment {
  id: string;
  part: 1 | 2 | 3 | 4;
  label: string;
  percent: number;
  amount: number;
  dueOn?: string;
  status: 'Promised' | 'Marked paid' | 'Received' | 'Matched' | 'Late' | 'Disputed';
  paidAmount?: number;
  paidOn?: string;
  bankRef?: string;
  release: Partial<Record<'funder' | 'ngo', string>>;
  dispute?: { on: string; ngoProof?: string; funderProof?: string; decision?: string };
  reminded?: string[];
}

export interface Creche { id: string; name: string; address: string; anganwadi: string; building: string; hours: string; workers: number; startDate: string; enrolled: number }

export interface DailyRecord {
  id: string;
  crecheId: string;
  date: string;
  present: number;
  meals: number;
  photos: number;
  activities: string;
  meetings: string;
  training: string;
  vhnd: number;
  incident: string;
  lateReason?: string;
  flags: string[];
}

export interface Report {
  id: string;
  period: string;
  dueOn: string;
  status: 'Due' | 'Submitted' | 'Accepted' | 'Late' | 'Returned';
  moneyUsed?: number;
  trainedWorkers?: number;
  training?: string;
  wagesPaidOnTime?: boolean;
  certificate?: string;
  comment?: string;
  onTime?: boolean;
}

export interface Audit {
  id: string;
  quarter: string;
  agencyId: string;
  sample: string[];
  status: 'Planned' | 'In progress' | 'Passed' | 'At risk' | 'Disputed';
  findings?: string;
  on?: string;
  replyBy?: string;
  fixPlan?: string;
  planAccepted?: boolean;
  second?: { agencyId: string; result?: 'Passed' | 'At risk'; findings?: string };
}

export interface Closing {
  moneyCertificate?: string;
  assetList?: string;
  refund?: string;
  attachedOn?: string;
  signatures: Partial<Record<Party, Signature>>;
  signedOn?: string;
  ministryTold?: boolean;
}

export interface Connection {
  id: string;
  number: string;
  choiceId: string;
  needId: string;
  funderId: string;
  ngoId: string;
  state: string;
  type: CrecheType;
  creches: number;
  years: number;
  costPerCreche: number;
  status: 'Issued' | 'Active' | 'On hold' | 'Completed' | 'Ended';
  issuedOn: string;
  signBy: string;
  signedOn?: string;
  endsOn: string;
  version: number;
  comments: { by: string; on: string; text: string }[];
  signatures: Partial<Record<Party, Signature>>;
  amendments: { id: string; text: string; reason: string; signatures: Partial<Record<Party, Signature>> }[];
  agencyId?: string;
  declaration?: 'Pending' | 'No interest';
  excludedAgencies: string[];
  payments: Payment[];
  crecheList: Creche[];
  startReport?: { on: string; note: string };
  startConfirmedOn?: string;
  daily: DailyRecord[];
  measures: { month: string; crecheId: string; measured: number; under: number; over: number }[];
  reports: Report[];
  growth: { id: string; indicator: string; period: string; source: string; value: string }[];
  audits: Audit[];
  finalReport?: { on: string; note: string; impact?: ImpactRow[] };
  /** separate bank account of this connection, visible to the funder and audit agency */
  bankAccount?: { account: string; ifsc: string };
  fundingDeclared?: { on: string; reason: string };
  fundingStop?: { on: string; reason: string; dues: string[]; amount: number };
  closing: Closing;
  renewal?: 'Renewed' | 'Not renewed';
  log: { at: string; by: string; text: string }[];
  notified: string[];
}

export interface Grievance {
  id: string;
  ack: string;
  raisedBy: string;
  raisedById?: string;
  publicMobile?: string;
  against: string;
  againstId: string;
  state: string;
  connectionId?: string;
  matter: string;
  type: 'Money' | 'Delivery' | 'Child safety' | 'Staff' | 'Score or Tier' | 'Other';
  description: string;
  proof: string;
  status: 'Open' | 'Replied' | 'Appealed' | 'Closed';
  handler: 'State officer' | 'State appeals committee' | 'Ministry Administrator';
  on: string;
  replyBy: string;
  reply?: { on: string; text: string };
  appeal?: { on: string; text: string; decideBy: string };
  decision?: { on: string; text: string };
  language: LangCode;
}

export interface ActionStep {
  id: string;
  ngoId: string;
  state: string;
  step: 0 | 1 | 2 | 3 | 4 | 5;
  proof: string;
  on: string;
  replyBy?: string;
  reply?: string;
  decision?: string;
  appeal?: { text: string; on: string; outcome?: string };
  status: 'Open' | 'Replied' | 'Decided' | 'Appealed' | 'Closed';
}

export interface Notice { id: string; to: string; title: string; text: string; link: string; on: string; dueOn?: string; read: boolean; urgent?: boolean }
export interface Preset { id: string; name: string; type: CrecheType; hours: string; meals: string; ageGroup: string; staff: string; building: string; cost: number; extra: string; savedBy: string; version: number; status: 'Draft' | 'Approved' | 'Retired' }
export interface Guideline { id: string; title: string; text: string; version: number; startsOn: string }
export interface RuleVersion { id: string; version: number; startsOn: string; status: 'Draft' | 'Approved' | 'Active' | 'Retired'; distance: Record<CrecheType, number>; weights: Record<string, number>; funderWeights: string }
export interface RateCard { crecheCost: Record<CrecheType, number>; auditVisitFee: number; auditReportFee: number; effectiveOn: string; version: number }
export interface Task { title: string; text: string; link: string; dueOn?: string; urgent?: boolean }
export interface Insight { label: string; value: string | number; hint?: string }

/** what one signed-in user is allowed to see (Annexure A), plus their tasks */
export interface Snapshot {
  /** who looked at restricted data: your own organisation's, or all for the Ministry */
  views: RestrictedView[];
  today: string;
  me: Account | null;
  org: Org | null;
  orgs: Org[];
  needs: Need[];
  ngoRequests: NgoRequest[];
  requests: FundingRequest[];
  choices: Choice[];
  connections: Connection[];
  grievances: Grievance[];
  actions: ActionStep[];
  notices: Notice[];
  presets: Preset[];
  guidelines: Guideline[];
  rules: RuleVersion[];
  rate: RateCard;
  users: Account[];
  log: { at: string; by: string; text: string }[];
  tasks: Task[];
  insights: Insight[];
}

export interface PublicInfo {
  today: string;
  needs: number;
  creches: number;
  running: number;
  children: number;
  ngos: number;
  funders: number;
  states: string[];
  funderCredit: { name: string; level: string; children: number }[];
}

export interface MatchRow {
  ngoId: string;
  name: string;
  tier: number;
  score: number;
  years: number;
  capacity: number;
  distance: string;
  distanceKm: number;
  points: number;
  label: 'Strong' | 'Good' | 'Possible';
  reasons: string[];
  checks: { check: string; type: 'Must pass' | 'Warning'; ok: boolean; message: string }[];
  eligible: boolean;
}
