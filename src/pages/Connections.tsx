// The shared record of a connection: agreement, payments, delivery and reports, audit, closing.
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useEffect } from 'react';
import { Check } from 'lucide-react';
import { DAYS, IMPACT_INDICATORS, TARGETS, addDays, daysBetween, money, showDate, typeName } from '../../shared/frs';
import type { Audit, Connection, Party, Payment, Signature } from '../../shared/types';
import { CsrReport } from '../components/CsrReport';
import { Act, type UiField } from '../components/forms';
import { Message } from '../components/Message';
import { Restricted, WhoLooked } from '../components/Restricted';
import { api } from '../lib/api';
import { Button, Card, Empty, Facts, Note, PageHeader, Pill, SectionTitle, Segmented, Status, Table } from '../components/ui';
import { saveFile } from '../lib/download';
import { useSession } from '../lib/session';

export default function Connections() {
  const { data, orgName } = useSession();
  return (
    <div className="space-y-5">
      <PageHeader title="Connections" sub="One funder, one NGO, one need. The funder, NGO and State sign one agreement; money moves bank to bank." />
      <Card>
        <Table head={['Connection number', 'Funder', 'NGO', 'State', 'Creches', 'Status', 'Next']} empty="No connection yet" rows={data!.connections.map((c) => [
          <Link key="l" className="text-brand-700 underline" to={`/connections/${c.id}`}>{c.number}</Link>, orgName(c.funderId), orgName(c.ngoId), c.state, c.creches, <Status key="s" value={c.status} />,
          c.status === 'Issued' ? `Sign by ${showDate(c.signBy)}` : c.status === 'Active' ? `Ends ${showDate(c.endsOn)}` : '—',
        ])} />
      </Card>
      {data!.me!.role === 'funder' && <CsrReport />}
    </div>
  );
}

type Tab = 'agreement' | 'payments' | 'delivery' | 'audit' | 'closing' | 'record';
const impactFields: UiField[] = [1, 2, 3].flatMap((i) => ([['ind', 'indicator'], ['start', 'start figure'], ['middle', 'middle figure'], ['end', 'end figure']] as const).map(([key, label]) => ({ key: `${key}${i}`, label: `Indicator ${i}: ${label}`, type: 'text' as const, when: (d: Record<string, unknown>) => !!d.impact })));
const METHOD: UiField = { key: 'method', label: 'How you sign', type: 'select', required: true, options: [['DSC', 'Digital signature certificate (DSC)'], ['Signed upload', 'Download, sign and upload']] };
const sign = (label: string, action: string, fixed: Record<string, unknown>, note: string) => <Act label={label} action={action} fixed={fixed} fields={[METHOD]} initial={{ method: 'DSC' }} note={`${note} The signature is simulated in this demo.`} done="Signed" />;

function Signatures({ s }: { s: Partial<Record<Party, Signature>> }) {
  return (
    <div className="grid gap-2 sm:grid-cols-3">
      {(['funder', 'ngo', 'state'] as Party[]).map((p) => (
        <div key={p} className={`rounded-xl border p-3 text-xs ${s[p] ? 'border-emerald-200 bg-emerald-50' : 'border-dashed border-brand-200'}`}>
          <div className="flex items-center gap-1 text-sm font-bold">{s[p] && <Check className="h-4 w-4 text-ok" />}{p === 'ngo' ? 'NGO' : p === 'funder' ? 'CSR funder' : 'State (third party)'}</div>
          <div className="text-muted">{s[p] ? `${s[p]!.by} · ${s[p]!.method} · ${showDate(s[p]!.on)}` : 'Not signed yet'}</div>
        </div>
      ))}
    </div>
  );
}

export function ConnectionPage() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { data, orgName, userId } = useSession();
  const c = data!.connections.find((x) => x.id === id);
  const viewer = data!.me!.role;
  // a record read by someone other than the funder or NGO is noted for them
  useEffect(() => { if (c && (viewer === 'state' || viewer === 'agency' || viewer === 'ministry')) void api.act(userId, 'view.open', { connId: c.id }).catch(() => {}); }, [c?.id, userId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!c) return <Empty title="Connection not found or not visible to you" action={<Link to="/connections" className="font-bold text-brand-700">Back</Link>} />;
  const me = data!.me!;
  const party: Party | null = me.role === 'funder' ? 'funder' : me.role === 'ngo' ? 'ngo' : me.role === 'state' ? 'state' : null;
  const tab = (params.get('tab') as Tab) || 'agreement';
  const need = data!.needs.find((n) => n.id === c.needId);
  const props = { c, party };
  return (
    <div className="space-y-5">
      <PageHeader eyebrow={`${orgName(c.funderId)} · ${orgName(c.ngoId)} · State of ${c.state}`} title={c.number}
        sub={`${c.creches} ${typeName(c.type)} creche(s)${need ? ` in ${need.district}, ${need.block}` : ''} · ${c.years} year(s) · ${money(c.costPerCreche)} a creche a year · quote this number on every bank payment`} right={<Status value={c.status} />} />
      <Segmented id="ct" value={tab} onChange={(v) => setParams({ tab: v }, { replace: true })} options={[{ value: 'agreement', label: 'Agreement' }, { value: 'payments', label: 'Payments' }, { value: 'delivery', label: 'Delivery and reports' }, { value: 'audit', label: 'Audit' }, { value: 'closing', label: 'Closing and renewal' }, { value: 'record', label: 'Shared record' }]} />
      <div className="flex flex-wrap gap-2">
        {party && <Message connId={c.id} label={party === 'state' ? 'Message funder and NGO' : party === 'funder' ? 'Message the NGO' : 'Message the funder'} />}
        {party === 'state' && (c.status === 'Active' || c.status === 'On hold') && <Act label="Move creches to another NGO" action="connection.move" variant="danger" fixed={{ connId: c.id }} fields={[{ key: 'ngoId', label: 'New NGO', type: 'select', required: true, options: data!.orgs.filter((x) => x.type === 'ngo' && x.status === 'Approved' && x.id !== c.ngoId).map((x) => [x.id, x.name]) }, { key: 'reason', label: 'Decision and reason', type: 'area', required: true }]} note="Only after a pause or serious breach, or when creches are not running in 90 days. This connection ends; the new NGO accepts and a new agreement is signed." done="Creches moved" />}
        {party === 'state' && c.status === 'Active' && c.agencyId && !c.finalReport && <Act label="Replace the audit agency" action="agency.replace" variant="ghost" fixed={{ connId: c.id }} fields={[{ key: 'reason', label: 'Which report is late', type: 'area', required: true }]} done="Another agency is picked" />}
      </div>
      {c.fundingStop && <Note tone="warn">Funding stopped on {showDate(c.fundingStop.on)}: {c.fundingStop.reason}. Dues recorded: {money(c.fundingStop.amount)}. A new funder is sought.</Note>}
      {!c.fundingStop && c.fundingDeclared && <Note tone="warn">The funder said on {showDate(c.fundingDeclared.on)} that funding cannot continue: {c.fundingDeclared.reason}</Note>}
      {tab === 'agreement' && <Agreement {...props} />}
      {tab === 'payments' && <Payments {...props} />}
      {tab === 'delivery' && <Delivery {...props} />}
      {tab === 'audit' && <Audits {...props} />}
      {tab === 'closing' && <ClosingTab {...props} />}
      {tab === 'record' && <><Card><SectionTitle title="Shared record" sub="Every change, who and when; it cannot be edited." /><Table head={['Date', 'Who', 'What']} rows={c.log.map((l) => [showDate(l.at), l.by, l.text])} /></Card>
        {viewer !== 'state' && viewer !== 'agency' && <WhoLooked views={data!.views.filter((v) => v.connId === c.id)} title="Who looked at this record" />}</>}
    </div>
  );
}

type P = { c: Connection; party: Party | null };

function Agreement({ c, party }: P) {
  const { orgName } = useSession();
  const terms: [string, string][] = [
    ['Parties', `${orgName(c.funderId)} (funder), ${orgName(c.ngoId)} (NGO), State of ${c.state} (third party)`],
    ['Place and cost', `${c.creches} ${typeName(c.type)} creche(s); ${money(c.creches * c.costPerCreche)} a year`],
    ['Payment dates', '30% at signing, 40% once the creche is confirmed running, 30% after the first quarterly audit passes; 5% of the last part is held until closing (to be confirmed)'],
    ['Targets and proof', 'Enrolment, attendance, meals, growth checks, staff, wages, safety; reports with a money-use certificate'],
    ['Separate bank account', 'One for each connection, visible to the funder and audit agency; wages paid by bank'],
    ['Audit access', 'Quarterly audit by an agency assigned at random; surprise visits allowed'],
    ['Refund and takeover', 'Unspent money is returned or moved within 30 days; the State can move the creche to another NGO'],
    ['Disputes and CSR terms', 'Notice with time to fix; takeover, refund and penalty; CSR rules apply'],
  ];
  return (
    <div className="space-y-5">
      <Card>
        <SectionTitle title={`Agreement, version ${c.version}`} sub={c.status === 'Issued' ? `Signing window ends ${showDate(c.signBy)} (15 days from the NGO’s acceptance). Unsigned agreements expire and creches reopen.` : c.signedOn ? `Signed by all on ${showDate(c.signedOn)}` : 'This connection ended before signing; its number is not used again.'} />
        <Facts items={terms} />
        <div className="mt-4"><Signatures s={c.signatures} /></div>
        <div className="mt-3"><Button size="sm" variant="ghost" onClick={() => saveFile(`${c.number}-agreement.txt`, [`Open Creche Network agreement ${c.number}, version ${c.version}`, '', ...terms.map(([k, v]) => `${k}: ${v}`), '', 'Signature (funder):', 'Signature (NGO):', 'Signature (State):'].join('\n'))}>Download the agreement</Button></div>
        {c.status === 'Issued' && party && (
          <div className="mt-4 flex flex-wrap gap-2">
            {!c.signatures[party] && sign('Sign the agreement', 'agreement.sign', { connId: c.id }, 'Only authorised signing persons sign.')}
            <Act label="Send the draft back" action="agreement.comment" variant="ghost" fixed={{ connId: c.id }} fields={[{ key: 'text', label: 'Comments', type: 'area', required: true }]} note="The draft is re-issued within the same signing window and signatures start again." />
            <Act label="Withdraw" action="connection.withdraw" variant="danger" fixed={{ connId: c.id }} fields={[{ key: 'reason', label: 'Reason', type: 'area', required: true }]} note="Withdrawal is free before the agreement is signed." />
          </div>
        )}
      </Card>
      {c.comments.length > 0 && <Card><SectionTitle title="Comments" /><Table head={['Date', 'By', 'Comment']} rows={c.comments.map((m) => [showDate(m.on), m.by, m.text])} /></Card>}
      {c.signedOn && (
        <Card>
          <SectionTitle title="Amendments" sub="Every change is signed by the funder, NGO and State. Earlier versions are kept." right={party && c.status === 'Active' ? <Act label="Propose an amendment" action="amendment.add" fixed={{ connId: c.id }} fields={[{ key: 'text', label: 'Change', type: 'area', required: true }, { key: 'reason', label: 'Reason', type: 'area', required: true }]} /> : undefined} />
          {c.amendments.length === 0 && <Empty title="No amendment" />}
          {c.amendments.map((m) => <div key={m.id} className="mb-3 space-y-2"><p className="text-sm"><b>{m.text}</b> <span className="text-muted">({m.reason})</span></p><Signatures s={m.signatures} />{party && !m.signatures[party] && sign('Sign the amendment', 'amendment.sign', { connId: c.id, id: m.id }, '')}</div>)}
        </Card>
      )}
    </div>
  );
}

function Payments({ c, party }: P) {
  const { data, org } = useSession();
  const ngo = org(c.ngoId);
  const role = data!.me!.role;
  const action = (p: Payment) => {
    const fixed = { connId: c.id, payId: p.id };
    const out: React.ReactNode[] = [];
    if (p.part > 1 && p.part < 4 && p.dueOn && (party === 'funder' || party === 'ngo') && !p.release[party]) out.push(<Act key="r" label="Sign release note" action="release.sign" fixed={fixed} note="You confirm the last payment was received and used, and the next stage is checked." done="Release note signed" />);
    if (party === 'funder' && p.dueOn && (p.status === 'Promised' || p.status === 'Late')) out.push(<Act key="m" label="Mark paid" action="payment.mark" fixed={fixed} initial={{ amount: p.amount, date: data!.today, connNumber: c.number }} fields={[{ key: 'connNumber', label: 'Connection number quoted on the payment', type: 'text', required: true }, { key: 'amount', label: 'Amount (₹)', type: 'number', required: true }, { key: 'date', label: 'Payment date', type: 'date', required: true }, { key: 'ref', label: 'Bank reference (unique)', type: 'text', required: true }]} note="Pay through your own bank first. The portal only records the payment." done="Marked paid" />);
    if (party === 'ngo' && p.status === 'Marked paid') out.push(<Act key="c" label="Confirm receipt" action="payment.confirm" fixed={{ ...fixed, received: true }} done="Confirmed" />, <Act key="d" label="Not received" action="payment.confirm" variant="danger" fixed={{ ...fixed, received: false }} fields={[{ key: 'proof', label: 'Bank proof', type: 'file', required: true }]} />);
    if ((party === 'funder' || party === 'ngo') && p.status === 'Disputed') out.push(<Act key="p" label="Upload bank proof" action="payment.proof" variant="ghost" fixed={fixed} fields={[{ key: 'proof', label: 'Bank proof', type: 'file', required: true }]} />);
    if (party === 'state' && p.status === 'Disputed') out.push(<Act key="s" label="Decide dispute" action="payment.decide" fixed={fixed} fields={[{ key: 'received', label: 'The proof shows the money was received', type: 'check' }, { key: 'reason', label: 'Decision and reason', type: 'area', required: true }]} />);
    if (role === 'agency' && p.status === 'Received') out.push(<Act key="x" label="Match with bank statement" action="payment.match" fixed={fixed} done="Matched" />);
    return <span className="flex flex-wrap gap-1.5">{out}</span>;
  };
  const late = c.payments.some((p) => p.status === 'Late' && p.dueOn && daysBetween(p.dueOn, data!.today) >= DAYS.paymentLate);
  const running = c.status === 'Active' || c.status === 'On hold';
  return (
    <div className="space-y-5">
    {(c.bankAccount || (party === 'funder' && ngo)) && (
      <Card>
        <SectionTitle title="Where to pay" sub="A separate bank account for each connection, visible to the funder and audit agency." right={(party === 'funder' || role === 'agency') && ngo ? <Restricted org={ngo} label="View NGO bank details" /> : undefined} />
        {c.bankAccount ? <Facts items={[['Account of this connection', c.bankAccount.account], ['IFSC', c.bankAccount.ifsc]]} /> : <p className="text-sm text-muted">The account of this connection is given when the first creche is registered.</p>}
        {ngo?.bankChange?.status === 'Waiting' && <div className="mt-2"><Note tone="warn">The NGO asked to change its bank account on {showDate(ngo.bankChange.on)}. Use the checked details until the Ministry decides.</Note></div>}
      </Card>
    )}
    {running && (party === 'funder' || party === 'state') && (
      <Card>
        <SectionTitle title="If funding stops midway" sub={`All are notified, dues are recorded and a new funder is sought. The State records it when the funder says so or a payment is ${DAYS.paymentLate} days late. No contingency fund (to be confirmed).`}
          right={party === 'funder' ? (c.fundingDeclared ? undefined : <Act label="We cannot continue funding" action="funding.declare" variant="danger" fixed={{ connId: c.id }} fields={[{ key: 'reason', label: 'Reason', type: 'area', required: true }]} />)
            : c.fundingDeclared || late ? <Act label="Record funding stop" action="funding.stop" variant="danger" fixed={{ connId: c.id }} fields={[{ key: 'reason', label: 'Decision and reason', type: 'area', required: true }]} note="This connection ends, unpaid dues stay payable and the creches reopen to other funders." done="Funding stop recorded" /> : undefined} />
      </Card>
    )}
    <Card>
      <SectionTitle title="Payment schedule and record" sub="A part falls due on the agreement date or when its stage is checked, whichever is later. The funder pays by bank; the NGO confirms within 3 days. Reminders go 7 days and 1 day before, and after 7 days late; at 21 days the State is told." />
      <Table head={['Part', 'Amount', 'Due', 'Status', 'Payment record', 'Action']} rows={c.payments.map((p) => [
        <span key="l">{p.part === 4 ? 'Held' : `Part ${p.part}`} · {p.percent}%<span className="block text-xs font-normal text-muted">{p.label}</span></span>, money(p.amount), p.dueOn ? showDate(p.dueOn) : 'Stage not checked', <Status key="s" value={p.status} />,
        <span key="r" className="text-xs">{p.bankRef && <>{money(p.paidAmount!)} on {showDate(p.paidOn)}, ref {p.bankRef}<br /></>}{p.part > 1 && p.part < 4 && <>Release note: funder {p.release.funder ? '✓' : '—'}, NGO {p.release.ngo ? '✓' : '—'}</>}{p.dispute && <><br />Dispute from {showDate(p.dispute.on)}. NGO proof {p.dispute.ngoProof ?? '—'}, funder proof {p.dispute.funderProof ?? '—'}. {p.dispute.decision}</>}</span>,
        c.status === 'Active' || (c.status === 'Completed' && p.status !== 'Matched') || role === 'agency' || c.fundingStop?.dues.includes(p.id) ? action(p) : '',
      ])} />
    </Card>
    </div>
  );
}

function Delivery({ c, party }: P) {
  const { data } = useSession();
  const names = Object.fromEntries(c.crecheList.map((k) => [k.id, k.name]));
  const days = Array.from({ length: 7 }, (_, i) => addDays(data!.today, i - 7)).filter((d) => c.startConfirmedOn && d >= c.startConfirmedOn && new Date(d + 'T00:00:00Z').getUTCDay() !== 0);
  const records = [...c.daily].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 15);
  return (
    <div className="space-y-5">
      <Card>
        <SectionTitle title="Creches and start report" sub={c.startConfirmedOn ? `Confirmed running by the State on ${showDate(c.startConfirmedOn)}` : c.startReport ? `Start report sent on ${showDate(c.startReport.on)}; waiting for the State` : 'A creche not running in 90 days raises an alert.'}
          right={<span className="flex gap-2">
            {party === 'ngo' && c.status === 'Active' && c.crecheList.length < c.creches && <Act label="Register a creche" action="creche.add" fixed={{ connId: c.id }} initial={{ workers: 2, startDate: data!.today, hours: '8 am to 4 pm' }} fields={[...(c.bankAccount ? [] : [{ key: 'bankAccount', label: 'Separate bank account for this connection: number', type: 'text' as const, required: true }, { key: 'bankIfsc', label: 'IFSC of that account', type: 'text' as const, required: true }]), { key: 'name', label: 'Creche name', type: 'text', required: true }, { key: 'address', label: 'Address and location', type: 'text', required: true }, { key: 'anganwadi', label: 'Anganwadi centre', type: 'text', required: true }, { key: 'building', label: 'Building', type: 'text', required: true }, { key: 'hours', label: 'Hours', type: 'text', required: true }, { key: 'workers', label: 'Workers', type: 'number', required: true }, { key: 'startDate', label: 'Start date', type: 'date', required: true }]} />}
            {party === 'ngo' && c.status === 'Active' && c.crecheList.length === c.creches && !c.startReport && <Act label="Send start report" action="start.report" fixed={{ connId: c.id }} fields={[{ key: 'note', label: 'Start report', type: 'area', required: true }, { key: 'photos', label: 'Photos with date and place', type: 'file', required: true }]} />}
            {party === 'state' && c.startReport && !c.startConfirmedOn && <Act label="Confirm the creches are running" action="start.confirm" fixed={{ connId: c.id }} note={c.startReport.note} done="Confirmed" />}
          </span>} />
        <Table head={['Creche', 'Anganwadi centre', 'Workers', 'Enrolled', 'Last 7 days']} empty="No creche registered yet" rows={c.crecheList.map((k) => [k.name, k.anganwadi, k.workers, `${k.enrolled} of 20`,
          <span key="d" className="flex flex-wrap gap-1">{days.map((d) => { const has = c.daily.some((r) => r.crecheId === k.id && r.date === d); return <Pill key={d} tone={has ? 'ok' : daysBetween(d, data!.today) <= 2 ? 'warn' : 'bad'}>{d.slice(8)} {has ? '✓' : daysBetween(d, data!.today) <= 2 ? 'due' : 'Missing'}</Pill>; })}</span>])} />
      </Card>
      {records.length > 0 && <Card><SectionTitle title="Daily records" sub="Totals only. Entries that look wrong are flagged." /><Table head={['Date', 'Creche', 'Present', 'Meals', 'Activities and meetings', 'VHND', 'Flags and incidents']} rows={records.map((r) => [showDate(r.date), names[r.crecheId] ?? '—', r.present, r.meals, [r.activities, r.meetings, r.training].filter(Boolean).join('; '), r.vhnd || '—', <span key="f" className="flex flex-wrap gap-1">{r.flags.map((f) => <Pill key={f} tone="warn">{f}</Pill>)}{r.incident && <Pill tone="bad">{r.incident}</Pill>}{r.lateReason && <Pill tone="neutral">Late: {r.lateReason}</Pill>}</span>])} /></Card>}
      <Card>
        <SectionTitle title="Reports" sub="Trained workers, training and wages go in the report. The State accepts or returns it. A reminder goes 5 days before it is due." />
        <Table head={['Period', 'Due', 'Status', 'Money used', 'Certificate', 'Staff and wages', 'Action']} empty="Reports start once the creches are confirmed running" rows={c.reports.map((r) => [r.period, showDate(r.dueOn), <Status key="s" value={r.status} />, r.moneyUsed !== undefined ? money(r.moneyUsed) : '—', r.certificate ?? '—', r.trainedWorkers !== undefined ? `${r.trainedWorkers} trained; wages ${r.wagesPaidOnTime ? 'on time' : 'late'}; ${r.training}${r.comment ? ` · Returned: ${r.comment}` : ''}` : '—',
          <span key="a">{party === 'ngo' && ['Due', 'Late', 'Returned'].includes(r.status) && c.status === 'Active' && <Act label="Submit" action="report.submit" fixed={{ connId: c.id, reportId: r.id }} initial={{ wagesPaidOnTime: true }} fields={[{ key: 'moneyUsed', label: 'Money used (₹)', type: 'number', required: true }, { key: 'certificate', label: 'Money-use certificate', type: 'file', required: true }, { key: 'trainedWorkers', label: 'Trained workers in place', type: 'number', required: true }, { key: 'training', label: 'Training held', type: 'text', required: true }, { key: 'wagesPaidOnTime', label: 'Staff were paid on time', type: 'check' }]} note="Bills are kept for audit and are not uploaded one by one." />}
            {party === 'state' && r.status === 'Submitted' && <span className="flex gap-1"><Act label="Accept" action="report.review" fixed={{ connId: c.id, reportId: r.id, accept: true }} /><Act label="Return" action="report.review" variant="danger" fixed={{ connId: c.id, reportId: r.id, accept: false }} fields={[{ key: 'comment', label: 'What to correct', type: 'area', required: true }]} /></span>}</span>])} />
      </Card>
      <Card>
        <SectionTitle title="Growth results" sub="Added by the State from government records. The NGO cannot edit them." right={party === 'state' ? <Act label="Add figures" action="growth.add" fixed={{ connId: c.id }} fields={[{ key: 'indicator', label: 'Indicator', type: 'text', required: true }, { key: 'period', label: 'Period', type: 'text', required: true }, { key: 'source', label: 'Source', type: 'text', required: true }, { key: 'value', label: 'Value', type: 'text', required: true }]} /> : undefined} />
        <Table head={['Indicator', 'Period', 'Value', 'Source']} rows={c.growth.map((g) => [g.indicator, g.period, g.value, g.source])} />
      </Card>
      <Card><SectionTitle title="Targets for each creche" /><Table head={['Measure', 'How measured', 'Target', 'How often']} rows={TARGETS.map((t) => [...t])} /></Card>
    </div>
  );
}

function Audits({ c, party }: P) {
  const { data, orgName, org } = useSession();
  const ngo = org(c.ngoId);
  const me = data!.me!;
  const mine = me.role === 'agency' && me.orgId === c.agencyId;
  const resultFields: UiField[] = [{ key: 'result', label: 'Result', type: 'select', required: true, options: ['Passed', 'At risk'] }];
  const actions = (x: Audit) => {
    const fixed = { connId: c.id, auditId: x.id };
    return (
      <span className="flex flex-wrap gap-1.5">
        {mine && c.declaration === 'No interest' && x.status === 'Planned' && c.status === 'Active' && <Act label="File audit" action="audit.submit" fixed={fixed} initial={{ visit: data!.today, result: 'Passed' }} fields={[{ key: 'visit', label: 'Visit date', type: 'date', required: true }, { key: 'findings', label: 'Findings (standard, options, children, staff, records, growth, payments against bank statements)', type: 'area', required: true }, { key: 'evidence', label: 'Evidence', type: 'file', required: true }, ...resultFields]} note={`Sample picked at random: ${x.sample.join(', ') || 'none'}`} />}
        {party === 'ngo' && x.status === 'At risk' && !x.planAccepted && <Act label={x.fixPlan ? 'Change fix plan' : 'Send fix plan'} action="fixplan.submit" fixed={fixed} initial={{ plan: x.fixPlan }} fields={[{ key: 'plan', label: 'Fix plan', type: 'area', required: true }]} />}
        {party === 'state' && x.fixPlan && !x.planAccepted && x.status === 'At risk' && <Act label="Accept fix plan" action="fixplan.accept" fixed={fixed} note={x.fixPlan} done="Accepted; the next payment is released" />}
        {party === 'ngo' && (x.status === 'At risk' || x.status === 'Passed') && !x.second && x.replyBy && data!.today <= x.replyBy && <Act label="Dispute result" action="audit.dispute" variant="danger" fixed={fixed} note="A second listed agency checks a new sample and its result is final. The funder pays it at the rate card fee." />}
        {me.role === 'agency' && x.status === 'Disputed' && x.second?.agencyId === me.orgId && <Act label="File second result" action="audit.second" fixed={fixed} fields={[...resultFields, { key: 'findings', label: 'Findings on the new sample', type: 'area', required: true }]} />}
      </span>
    );
  };
  return (
    <div className="space-y-5">
      <Card>
        <SectionTitle title="Audit agency" sub={`Picked at random when the agreement is signed. Fee: ${money(data!.rate.auditVisitFee)} a visit and ${money(data!.rate.auditReportFee)} a report, paid by the funder.`} right={mine && ngo ? <Restricted org={ngo} label="View NGO documents and accounts" /> : undefined} />
        {c.agencyId ? <Facts items={[['Agency', orgName(c.agencyId)], ['Personal interest declaration', c.declaration]]} /> : <Empty title="No agency yet" />}
        {mine && c.declaration === 'Pending' && <div className="mt-3 flex gap-2"><Act label="I have no personal interest" action="agency.declare" fixed={{ connId: c.id, interest: false }} done="Declaration recorded" /><Act label="I have an interest" action="agency.declare" variant="danger" fixed={{ connId: c.id, interest: true }} done="Another agency is picked" /></div>}
      </Card>
      <Card>
        <SectionTitle title="Quarterly audits" sub="At least 20% of creches, never fewer than one. “At risk” starts a fix plan; the next payment waits until the State officer accepts it." />
        <Table head={['Quarter', 'Sample', 'Result', 'Findings', 'Action']} empty="Audits are planned once the creches are running" rows={c.audits.map((x) => [x.quarter, x.sample.join(', ') || '—', <Status key="s" value={x.status} />,
          <span key="f" className="text-xs">{x.findings ?? '—'}{x.replyBy && x.on ? <><br />NGO reply by {showDate(x.replyBy)}</> : null}{x.fixPlan && <><br />Fix plan: {x.fixPlan} {x.planAccepted ? '(accepted)' : '(waiting)'}</>}{x.second && <><br />Second agency {orgName(x.second.agencyId)}: {x.second.result ?? 'checking'} {x.second.findings}</>}</span>, actions(x)])} />
      </Card>
      <Card>
        <SectionTitle title="Final report" sub="Filed before the closing certificate is signed." right={mine && c.status === 'Active' && !c.finalReport ? <Act label="File final report" action="audit.final" fixed={{ connId: c.id }} initial={Object.fromEntries(IMPACT_INDICATORS.map((x, i) => [`ind${i + 1}`, x]))} fields={[{ key: 'note', label: 'Final report (money-use certificate and assets)', type: 'area', required: true }, { key: 'impact', label: 'Add an impact report with start, middle and end figures', type: 'check' }, ...impactFields]} /> : undefined} />
        {c.finalReport ? <Facts items={[['Filed on', showDate(c.finalReport.on)], ['Report', c.finalReport.note]]} /> : <Empty title="Not filed yet" />}
        {c.finalReport?.impact && <div className="mt-4"><div className="mb-1 text-sm font-bold">Impact report</div><Table head={['Indicator', 'Start', 'Middle', 'End']} rows={c.finalReport.impact.map((r) => [r.indicator, r.start, r.middle, r.end])} /></div>}
      </Card>
    </div>
  );
}

function ClosingTab({ c, party }: P) {
  const x = c.closing;
  return (
    <div className="space-y-5">
      <Card>
        <SectionTitle title="Closing certificate" sub="After the final audit report the NGO attaches the documents, all three sign, then the funder pays the held amount. Closing waits while action step 2 or higher, or unmatched payments, are open." />
        {!c.finalReport && <Note tone="warn">Waiting for the final audit report.</Note>}
        {x.attachedOn && <Facts items={[['Money-use certificate', x.moneyCertificate], ['Asset handover list', x.assetList], ['Unspent money returned', x.refund], ['Attached on', showDate(x.attachedOn)], ['Signed on', x.signedOn ? showDate(x.signedOn) : 'Not yet; the Ministry is told after 15 days']]} />}
        {party === 'ngo' && c.finalReport && c.status === 'Active' && !x.attachedOn && <Act label="Attach closing documents" action="closing.attach" fixed={{ connId: c.id }} fields={[{ key: 'moneyCertificate', label: 'Money-use certificate from a chartered accountant', type: 'file', required: true }, { key: 'assetList', label: 'Asset handover list', type: 'file', required: true }, { key: 'refund', label: 'Proof of unspent money returned (within 30 days), or “nil”', type: 'text', required: true }]} />}
        <div className="mt-4"><Signatures s={x.signatures} /></div>
        {party && x.attachedOn && c.status === 'Active' && !x.signatures[party] && <div className="mt-3">{sign('Sign the closing certificate', 'closing.sign', { connId: c.id }, '')}</div>}
      </Card>
      <Card>
        <SectionTitle title="Renewal" sub="Decided about three months before the end. Renewal is a new connection with fresh acceptance and signature; all matching checks run again." />
        {c.renewal ? <p className="text-sm font-bold">{c.renewal}{c.renewal === 'Renewed' && <> · <Link className="text-brand-700 underline" to={`/needs/${c.needId}`}>choose the NGO again</Link></>}</p>
          : party === 'funder' && c.signedOn ? <div className="flex gap-2"><Act label="Renew" action="renewal.decide" fixed={{ connId: c.id, renew: true }} /><Act label="Do not renew" action="renewal.decide" variant="ghost" fixed={{ connId: c.id, renew: false }} /></div>
          : <p className="text-sm text-muted">Funding period ends {showDate(c.endsOn)}. The funder decides.</p>}
      </Card>
    </div>
  );
}
