// Ministry Administrator: compliance check, rules, agencies, users, national dashboard and records.
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CHILDREN_PER_CRECHE, CRECHE_TYPES, DAYS, OPEN_POINTS, REGISTRATION, ROLE_NAME, STATES, addDays, money, showDate, typeName } from '../../shared/frs';
import type { FormData, Org } from '../../shared/types';
import { Act, FieldInput, type UiField } from '../components/forms';
import { Button, Card, Chart, Empty, Modal, Note, PageHeader, Pill, SectionTitle, Segmented, Status, Table } from '../components/ui';
import { Restricted, WhoLooked } from '../components/Restricted';
import { api } from '../lib/api';
import { saveFile, toCsv } from '../lib/download';
import { useSession } from '../lib/session';
import { Details } from './Registration';

type Tab = 'queue' | 'rules' | 'presets' | 'agencies' | 'users' | 'national' | 'requests' | 'records';

export default function Ministry() {
  const { data } = useSession();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'queue';
  return (
    <div className="space-y-5">
      <PageHeader title="Ministry administration" sub="Common rules, compliance checks and monitoring." />
      <Segmented id="min" size="sm" value={tab} onChange={(v) => setParams({ tab: v })} options={[{ value: 'queue', label: 'Compliance queue' }, { value: 'rules', label: 'Guidelines, rates, rules' }, { value: 'presets', label: 'Creche presets' }, { value: 'agencies', label: 'Audit agencies' }, { value: 'users', label: 'Users' }, { value: 'national', label: 'National dashboard' }, { value: 'requests', label: 'NGO requests' }, { value: 'records', label: 'Records and demo' }]} />
      {tab === 'queue' && <Queue selected={params.get('org') ?? ''} select={(org) => setParams({ tab: 'queue', org })} data={data!} />}
      {tab === 'rules' && <Rules />}
      {tab === 'presets' && <Presets />}
      {tab === 'agencies' && <Agencies />}
      {tab === 'users' && <Users />}
      {tab === 'national' && <National />}
      {tab === 'requests' && <Requests />}
      {tab === 'records' && <Records />}
    </div>
  );
}

function Queue({ selected, select, data }: { selected: string; select: (id: string) => void; data: NonNullable<ReturnType<typeof useSession>['data']> }) {
  const waiting = data.orgs.filter((o) => o.status === 'Being checked' || o.status === 'On hold');
  const o: Org | undefined = data.orgs.find((x) => x.id === selected) ?? waiting[0];
  const { userId } = useSession();
  // opening an application shows restricted details, so they are fetched here and the view is recorded
  const [seen, setSeen] = useState<{ id: string; form: FormData } | null>(null);
  const reviewing = o && (o.status === 'Being checked' || o.status === 'On hold') ? o.id : '';
  useEffect(() => {
    if (!reviewing) return;
    api.act<{ form: FormData }>(userId, 'view.open', { orgId: reviewing }).then((r) => setSeen({ id: reviewing, form: r.form })).catch(() => setSeen(null));
  }, [reviewing, userId]);
  const changes = data.orgs.filter((x) => x.bankChange?.status === 'Waiting');
  const decide = (label: string, decision: string, needs = true, variant: 'primary' | 'ghost' | 'danger' = 'ghost') => (
    <Act label={label} action="ministry.review" variant={variant} size="md" fixed={{ orgId: o!.id, decision }} initial={decision === 'approve' && o!.type === 'ngo' ? { checked: Number(o!.form.crechesRun) || 0 } : {}} fields={[...(decision === 'approve' && o!.type === 'ngo' ? [{ key: 'checked', label: `Creches run that were checked, out of ${Number(o!.form.crechesRun) || 0} (documents, State support letter, sample visit)`, type: 'number' as const, required: true, hint: 'Unchecked creches count half in matching' }] : []), { key: 'comments', label: 'Observations and comments', type: 'area', required: needs }]} done="Decision recorded; the applicant is notified" />
  );
  return (
    <div className="space-y-5">
      <Card>
        <SectionTitle title="Applications to check" sub={`Checked within ${DAYS.review} days, with a reminder on day ${DAYS.reviewReminder}. An application still open on day ${DAYS.review} shows as late.`} />
        <Table head={['Applicant', 'Type', 'Submitted', 'Due', 'Status', 'Flags', '']} empty="No application is waiting" rows={waiting.map((x) => [x.name, ROLE_NAME[x.type], showDate(x.submittedOn), x.submittedOn ? showDate(addDays(x.submittedOn, DAYS.review)) : '—', <Status key="s" value={x.status} />,
          <span key="f" className="flex flex-wrap gap-1">{x.flags.filter((f) => !/^(reminded|12A|80G)/.test(f)).map((f) => <Pill key={f} tone="warn">{f}</Pill>)}</span>, <Button key="o" size="sm" variant="ghost" onClick={() => select(x.id)}>Open</Button>])} />
      </Card>
      {o && (o.status === 'Being checked' || o.status === 'On hold') && (
        <>
          <Card>
            <SectionTitle title={`${o.name}: review`} sub={`${o.applicationId} · version ${o.version}. Check every section against the guidelines, record observations, then decide.`} />
            <Note>Required for this user type: {REGISTRATION[o.type].flatMap((s) => s.fields).filter((f) => f.type === 'file' && f.required).map((f) => f.label).join(', ')}. Checks run by hand in this demo.</Note>
            <div className="mt-3 flex flex-wrap gap-2">
              {decide('Approve', 'approve', false, 'primary')}
              {o.type !== 'agency' && <>{decide('Send back for correction', 'sendback')}{decide('Put on hold', 'hold')}</>}
              {o.type === 'agency' && decide('Reject', 'reject', true, 'danger')}
            </div>
          </Card>
          {seen?.id === o.id ? <Details o={{ ...o, form: seen.form }} /> : <Details o={o} />}
        </>
      )}
      {changes.length > 0 && (
        <Card>
          <SectionTitle title="Bank account changes to check" sub="Confirm the new account with a small test transfer (simulated) before approving. The old account stays in use until then." />
          <Table head={['NGO', 'Asked on', 'Note', '']} rows={changes.map((x) => [x.name, showDate(x.bankChange!.on), x.bankChange!.comments ?? '—',
            <span key="a" className="flex flex-wrap gap-1"><Restricted org={x} label="View the new account" /><Act label="Approve" action="bank.review" fixed={{ orgId: x.id, approve: true }} fields={[{ key: 'testTransfer', label: 'The small test transfer confirmed the account name', type: 'check', required: true }]} done="Bank account changed" /><Act label="Refuse" action="bank.review" variant="danger" fixed={{ orgId: x.id, approve: false }} fields={[{ key: 'comments', label: 'Reason', type: 'area', required: true }]} /></span>])} />
        </Card>
      )}
      <Card><SectionTitle title="All organisations" /><Table head={['Name', 'Type', 'State', 'Tier', 'Status', '']} rows={data.orgs.map((x) => [x.name, ROLE_NAME[x.type], x.state ?? '—', x.tier ?? '—', <Status key="s" value={x.status} />, <Restricted key="r" org={x} />])} /></Card>
    </div>
  );
}

function Rules() {
  const { data } = useSession();
  const rate = data!.rate;
  const rule = data!.rules.find((r) => r.status === 'Active')!;
  const rateFields: UiField[] = [...CRECHE_TYPES.map((t) => ({ key: t.id, label: `Yearly cost of one ${t.label.toLowerCase()} creche (₹)`, type: 'number' as const, required: true })), { key: 'auditVisitFee', label: 'Audit fee per visit (₹)', type: 'number', required: true }, { key: 'auditReportFee', label: 'Audit fee per report (₹)', type: 'number', required: true }, { key: 'effectiveOn', label: 'Effective date', type: 'date', required: true }];
  return (
    <div className="space-y-5">
      <Card>
        <SectionTitle title="Guidelines" sub="Who can join, Tier conditions, CSR rules, agreement forms and the minimum standard. Versions have a start date; running connections keep their version."
          right={<Act label="Issue a guideline" action="guideline.save" fields={[{ key: 'title', label: 'Title', type: 'text', required: true }, { key: 'text', label: 'Text', type: 'area', required: true }, { key: 'startsOn', label: 'Start date', type: 'date', required: true }]} initial={{ startsOn: data!.today }} />} />
        <Table head={['Title', 'Version', 'From', 'Text']} rows={data!.guidelines.map((g) => [g.title, g.version, showDate(g.startsOn), g.text])} />
      </Card>
      <Card>
        <SectionTitle title={`Rate card, version ${rate.version}`} sub={`Effective ${showDate(rate.effectiveOn)}`}
          right={<RateButton fields={rateFields} />} />
        <Table head={['Item', 'Amount']} rows={[...CRECHE_TYPES.map((t) => [`${t.label} creche, a year`, money(rate.crecheCost[t.id])]), ['Audit fee per visit', money(rate.auditVisitFee)], ['Audit fee per report', money(rate.auditReportFee)]]} />
      </Card>
      <Card>
        <SectionTitle title={`Matching rule version ${rule.version}`} sub="Distance limits, ranking weights and score weights are kept in numbered rule versions. Matching uses fixed rules and no artificial intelligence." right={<RuleButton />} />
        <Table head={['Setting', 'Value']} rows={[...CRECHE_TYPES.map((t) => [`Distance limit: ${t.label}`, `${rule.distance[t.id]} km`]), ...Object.entries(rule.weights).map(([k, v]) => [`Weight: ${k}`, v]), ['NGO score', 'Targets 35, reports 20, audits 20, money 15, grievances 10'], ['Funder score weights', rule.funderWeights]]} />
      </Card>
    </div>
  );
}

function RateButton({ fields }: { fields: UiField[] }) {
  const { data, act } = useSession();
  const rate = data!.rate;
  return <FormButton label="Change the rate card" fields={fields} initial={{ ...rate.crecheCost, auditVisitFee: rate.auditVisitFee, auditReportFee: rate.auditReportFee, effectiveOn: data!.today }}
    onSubmit={(d) => act('ratecard.set', { ...d, crecheCost: Object.fromEntries(CRECHE_TYPES.map((t) => [t.id, d[t.id]])) }, 'Rate card saved')} />;
}
function RuleButton() {
  const { data, act } = useSession();
  const rule = data!.rules.find((r) => r.status === 'Active')!;
  const fields: UiField[] = [...CRECHE_TYPES.map((t) => ({ key: `d_${t.id}`, label: `Distance limit: ${typeName(t.id)} (km)`, type: 'number' as const, required: true })), ...Object.keys(rule.weights).map((k) => ({ key: `w_${k}`, label: `Weight: ${k}`, type: 'number' as const, required: true })), { key: 'funderWeights', label: 'Funder score weights', type: 'text' }, { key: 'startsOn', label: 'Start date', type: 'date', required: true }];
  return <FormButton label="Issue a new version" fields={fields} initial={{ ...Object.fromEntries(CRECHE_TYPES.map((t) => [`d_${t.id}`, rule.distance[t.id]])), ...Object.fromEntries(Object.entries(rule.weights).map(([k, v]) => [`w_${k}`, v])), funderWeights: rule.funderWeights, startsOn: data!.today }}
    onSubmit={(d) => act('rules.save', { distance: Object.fromEntries(CRECHE_TYPES.map((t) => [t.id, d[`d_${t.id}`]])), weights: Object.fromEntries(Object.keys(rule.weights).map((k) => [k, d[`w_${k}`]])), funderWeights: d.funderWeights, startsOn: d.startsOn }, 'New rule version issued')} />;
}

function FormButton({ label, fields, initial, onSubmit }: { label: string; fields: UiField[]; initial: Record<string, string | number>; onSubmit: (d: Record<string, unknown>) => Promise<unknown> }) {
  const [open, setOpen] = useState(false);
  const [d, set] = useState<Record<string, string | number>>(initial);
  return (
    <>
      <Button size="sm" onClick={() => { set(initial); setOpen(true); }}>{label}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={label} wide>
        <div className="grid gap-3 sm:grid-cols-2">{fields.map((f) => <FieldInput key={f.key} f={f} value={d[f.key]} onChange={(v) => set({ ...d, [f.key]: v as string | number })} />)}</div>
        <Button className="mt-4 w-full" onClick={async () => { if (await onSubmit(d)) setOpen(false); }}>{label}</Button>
      </Modal>
    </>
  );
}

function Presets() {
  const { data } = useSession();
  return (
    <Card>
      <SectionTitle title="Creche presets" sub="A State, NGO or funder saves a preset; the Ministry issues it. A preset cannot fall below the minimum standard."
        right={<PresetButton />} />
      <Table head={['Preset', 'Type', 'Hours and meals', 'Age and staff', 'Cost a year', 'Saved by', 'Status', '']} empty="No preset yet" rows={data!.presets.map((p) => [p.name, typeName(p.type), `${p.hours}; ${p.meals}`, `${p.ageGroup}; ${p.staff}; ${p.building}${p.extra ? `; ${p.extra}` : ''}`, money(p.cost), p.savedBy, <Status key="s" value={p.status} />,
        p.status === 'Draft' ? <Act key="a" label="Issue" action="preset.status" fixed={{ id: p.id, status: 'Approved' }} /> : p.status === 'Approved' ? <Act key="r" label="Retire" action="preset.status" variant="ghost" fixed={{ id: p.id, status: 'Retired' }} /> : ''])} />
    </Card>
  );
}
function PresetButton() {
  return <Act label="Add a preset" action="preset.save" initial={{ ageGroup: '6 months to 3 years', cost: 400000 }} fields={[{ key: 'name', label: 'Name', type: 'text', required: true }, { key: 'type', label: 'Creche type', type: 'select', required: true, options: CRECHE_TYPES.map((t) => [t.id, t.label]) }, { key: 'hours', label: 'Hours', type: 'text', required: true }, { key: 'meals', label: 'Meals', type: 'text', required: true }, { key: 'ageGroup', label: 'Age group', type: 'text', required: true }, { key: 'staff', label: 'Staff', type: 'text', required: true }, { key: 'building', label: 'Building', type: 'text', required: true }, { key: 'cost', label: 'Yearly cost of one creche (₹)', type: 'number', required: true }, { key: 'extra', label: 'Extra standards', type: 'text' }]} />;
}

function Agencies() {
  const { data } = useSession();
  return (
    <Card>
      <SectionTitle title="Audit agencies" sub="An agency signs up with its own details. The Ministry validates the documents and approves or rejects. Removal is for repeated failures, with a reason." />
      <Table head={['Agency', 'States', 'Status', 'Connections', '']} rows={data!.orgs.filter((o) => o.type === 'agency').map((o) => [o.name, String(o.form.workStates ?? '—').replaceAll(',', ', '), <Status key="s" value={o.status} />, data!.connections.filter((c) => c.agencyId === o.id).length,
        o.status === 'Approved' ? <Act key="r" label="Remove from list" action="agency.remove" variant="danger" fixed={{ orgId: o.id }} fields={[{ key: 'reason', label: 'Reason', type: 'area', required: true }]} /> : ''])} />
    </Card>
  );
}

function Users() {
  const { data } = useSession();
  return (
    <Card>
      <SectionTitle title="Users" sub="State logins are created by default in the portal. The Ministry creates Ministry accounts with a temporary password valid for 72 hours, and edits Ministry and State users. Organisations manage their own users. No one can change their own access."
        right={<Act label="Add a Ministry user" action="user.create" fixed={{ role: 'ministry' }} fields={[{ key: 'name', label: 'Name', type: 'text', required: true }, { key: 'username', label: 'Email (username)', type: 'text', required: true }, { key: 'password', label: 'Temporary password', type: 'password', required: true }]} done="Account created" />} />
      <Table head={['Name', 'Role', 'Username', 'State', 'Access', '']} rows={data!.users.map((u) => [u.name, u.permission ? `${ROLE_NAME[u.role]} · ${u.permission}` : ROLE_NAME[u.role], u.username, u.state ?? '—', u.active ? (u.mustReset ? 'Temporary password' : 'On') : 'Off',
        u.id !== data!.me!.id ? <span key="t" className="flex gap-1">
          {(u.role === 'ministry' || u.role === 'state') && <Act label="Edit" action="user.edit" variant="ghost" fixed={{ id: u.id }} initial={{ name: u.name, username: u.username, state: u.state ?? '' }} fields={[{ key: 'name', label: 'Name', type: 'text', required: true }, { key: 'username', label: 'Email (username)', type: 'text', required: true }, ...(u.role === 'state' ? [{ key: 'state', label: 'State (area)', type: 'select' as const, required: true, options: STATES }] : [])]} />}
          <Act label={u.active ? 'Switch off' : 'Switch on'} action="user.toggle" variant="ghost" fixed={{ id: u.id }} /></span> : ''])} />
    </Card>
  );
}

function National() {
  const { data } = useSession();
  const d = data!;
  const states = [...new Set(d.needs.map((n) => n.state))];
  const running = (s: string) => d.connections.filter((c) => c.state === s && c.status === 'Active' && c.startConfirmedOn).reduce((t, c) => t + c.creches, 0);
  const unmet = (s: string) => d.needs.filter((n) => n.state === s && n.status !== 'Draft' && n.status !== 'Closed').reduce((t, n) => t + (n.openCreches ?? 0), 0);
  const spend = (s: string) => d.connections.filter((c) => c.state === s).flatMap((c) => c.payments).filter((p) => p.status === 'Received' || p.status === 'Matched').reduce((t, p) => t + p.amount, 0);
  const byStateHead = ['State', 'Running creches', 'Children', 'Spend recorded', 'Unmet need', 'Grievances (open)'];
  const byState = states.map((s) => [s, running(s), running(s) * CHILDREN_PER_CRECHE, money(spend(s)), unmet(s), d.grievances.filter((g) => g.state === s && g.status !== 'Closed').length]);
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">{d.insights.map((i) => <Card key={i.label}><div className="text-xl font-extrabold text-brand-800">{i.value}</div><div className="text-xs font-semibold text-muted">{i.label}</div></Card>)}</div>
      <Card><SectionTitle title="Creches running and still needed, by State" /><Chart options={{ chart: { type: 'column' }, xAxis: { categories: states }, series: [{ type: 'column', name: 'Running', data: states.map(running) }, { type: 'column', name: 'Still needed', data: states.map(unmet) }] }} /></Card>
      <Card><SectionTitle title="By State" right={<Button size="sm" variant="ghost" onClick={() => saveFile('open-creche-national.csv', toCsv([byStateHead, ...byState]), 'text/csv')}>Export CSV</Button>} /><Table head={byStateHead} rows={byState} /></Card>
      <Card>
        <SectionTitle title="Quarterly check of matching" sub="Shows that no Tier, State or NGO size is left out." />
        <Table head={['NGO', 'State', 'Tier', 'Creches it can add', 'Times chosen', 'Creches running']} rows={d.orgs.filter((o) => o.type === 'ngo' && o.status === 'Approved').map((o) => [o.name, o.state, o.tier, String(o.form.capacity ?? '—'), d.choices.filter((c) => c.ngoId === o.id).length, d.connections.filter((c) => c.ngoId === o.id && c.status === 'Active').reduce((t, c) => t + c.creches, 0)])} />
      </Card>
    </div>
  );
}

function Requests() {
  const { data, orgName } = useSession();
  return (
    <Card><SectionTitle title="Requests from NGOs for features or changes" />
      <Table head={['NGO', 'Type', 'Details', 'Date', 'Status', '']} rows={data!.ngoRequests.filter((r) => r.type !== 'New need').map((r) => [orgName(r.ngoId), r.type, r.text, showDate(r.on), <Status key="s" value={r.status} />,
        r.status !== 'Done' ? <span key="a" className="flex gap-1">{r.status === 'Sent' && <Act label="Mark seen" variant="ghost" action="ngoRequest.status" fixed={{ id: r.id, status: 'Seen' }} />}<Act label="Done" action="ngoRequest.status" fixed={{ id: r.id, status: 'Done' }} /></span> : ''])} />
    </Card>
  );
}

function Records() {
  const { data } = useSession();
  const exportCsv = () => {
    const rows = [['Date', 'Who', 'What'], ...data!.log.map((l) => [l.at, l.by, l.text])];
    saveFile('open-creche-record.csv', toCsv(rows), 'text/csv');
  };
  return (
    <div className="space-y-5">
      <Card>
        <SectionTitle title="Demo controls" sub={`Demo date: ${showDate(data!.today)}. Move it forward to see reminders, expiry, late payments and other time limits work.`} />
        <div className="flex flex-wrap gap-2">
          {[1, 5, 16, 30].map((days) => <Act key={days} label={`Forward ${days} day${days > 1 ? 's' : ''}`} action="demo.advance" variant="ghost" fixed={{ days }} done="Date moved" />)}
          <Act label="Reset demo data" action="demo.reset" variant="danger" note="All changes are removed and the sample data is loaded again." done="Demo data reset" />
        </div>
      </Card>
      <WhoLooked views={data!.views} title="Views of restricted data" />
      <Card><SectionTitle title="Points still to be confirmed" sub="The portal uses the default written in the FRS for each." /><ul className="list-disc pl-5 text-sm">{OPEN_POINTS.map((p) => <li key={p}>{p}</li>)}</ul></Card>
      <Card><SectionTitle title="Record of changes" sub="History cannot be edited." right={<Button size="sm" variant="ghost" onClick={exportCsv}>Export CSV</Button>} />{data!.log.length ? <Table head={['Date', 'Who', 'What']} rows={data!.log.map((l) => [showDate(l.at), l.by, l.text])} /> : <Empty title="No change yet" />}</Card>
    </div>
  );
}
