// Need identification and publishing, funding requests, and choosing an NGO for a need.
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CRECHE_TYPES, STATES, money, showDate, typeName } from '../../shared/frs';
import { PLACES } from '../../shared/geo';
import type { MatchRow, Need } from '../../shared/types';
import MapView from '../components/MapView';
import { Message } from '../components/Message';
import { Act, FieldInput, type UiField } from '../components/forms';
import { Card, Empty, Facts, Note, PageHeader, Pill, ProgressBar, ScoreRing, SectionTitle, Select, Status, Table, Input } from '../components/ui';
import { api } from '../lib/api';
import { useSession } from '../lib/session';

const typeOptions: [string, string][] = CRECHE_TYPES.map((t) => [t.id, t.label]);

function needFields(state: string, n?: Need): UiField[] {
  return [
    { key: 'district', label: 'District', type: 'select', required: true, options: PLACES.filter((p) => p.state === state).map((p) => p.name) },
    { key: 'block', label: 'Block', type: 'text', required: true },
    { key: 'anganwadi', label: 'Anganwadi centre', type: 'text', required: true },
    { key: 'indicators', label: 'Indicator values (SAM, MAM, stunting, underweight)', type: 'text', required: true },
    { key: 'source', label: 'Source of the figures', type: 'text', required: true, hint: 'Survey, field officials, Anganwadi workers or community meetings' },
    { key: 'sourceDate', label: 'Date of the figures', type: 'date' },
    { key: 'added', label: 'This is an added area (such as hard to reach)', type: 'check' },
    { key: 'addedReason', label: 'Reason for adding the area', type: 'area', required: true, when: (d) => !!d.added },
    { key: 'children', label: 'Children aged 6 months to 3 years', type: 'number' },
    { key: 'type', label: 'Creche type', type: 'select', required: true, options: typeOptions },
    { key: 'creches', label: 'Number of creches (20 children each)', type: 'number', required: true },
    { key: 'priority', label: 'Priority', type: 'select', required: true, options: ['High', 'Medium', 'Low'] },
    { key: 'hours', label: 'Opening hours', type: 'text', hint: n?.hours ?? '8 hours' },
    { key: 'meals', label: 'Meals', type: 'text' },
    { key: 'buildings', label: 'Free buildings', type: 'text', hint: 'Within the Anganwadi centre’s area' },
    { key: 'otherFunds', label: 'Money already coming from other sources', type: 'text' },
    { key: 'extraStandards', label: 'Extra standards', type: 'text' },
  ];
}

export default function Needs() {
  const { data, orgName } = useSession();
  const nav = useNavigate();
  const me = data!.me!;
  const o = data!.org;
  const [f, setF] = useState({ state: '', type: '', priority: '', stage: '', eligible: false });
  const myTypes = String(o?.form.types ?? '');
  const items = data!.needs.filter((n) => (!f.state || n.state === f.state) && (!f.type || n.type === f.type) && (!f.priority || n.priority === f.priority) && (!f.stage || n.status === f.stage)
    && (!f.eligible || myTypes.includes(typeName(n.type)) && (n.openCreches ?? 0) > 0));
  const sel = (key: 'state' | 'type' | 'priority' | 'stage', label: string, options: (string | [string, string])[]) => (
    <Select aria-label={label} className="!w-auto" value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })}>
      <option value="">{label}: all</option>
      {options.map((x) => { const [v, l] = Array.isArray(x) ? x : [x, x]; return <option key={v} value={v}>{l}</option>; })}
    </Select>
  );
  const asks = data!.ngoRequests.filter((r) => r.type === 'New need' || me.role !== 'state');
  return (
    <div className="space-y-5">
      <PageHeader title={me.role === 'state' ? `Hotspots and needs: ${me.state}` : 'Open needs in every State'}
        sub="Phase 1 has no data link: each State uses its own data and statistical method. A published need stays open until met."
        right={me.role === 'state' ? <Act label="Add a need" action="need.save" size="md" fields={needFields(me.state!)} done="Saved as draft" onDone={(r) => nav(`/needs/${r.id}`)} />
          : me.role === 'ngo' && o?.onboardedOn ? <Act label="Tell the State or ask for a change" action="ngoRequest.add" size="md" variant="ghost" fields={[{ key: 'type', label: 'Type', type: 'select', required: true, options: ['New need', 'New feature', 'Change'] }, { key: 'state', label: 'State', type: 'select', options: STATES }, { key: 'text', label: 'Details', type: 'area', required: true }]} done="Sent" /> : undefined} />
      <Card><MapView items={items} onSelect={(id) => nav(`/needs/${id}`)} /></Card>
      <Card>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {me.role !== 'state' && sel('state', 'State', STATES)}
          {sel('type', 'Type', typeOptions)}
          {sel('priority', 'Priority', ['High', 'Medium', 'Low'])}
          {sel('stage', 'Status', me.role === 'state' || me.role === 'ministry' ? ['Draft', 'Open', 'Partly filled', 'Filled', 'Running', 'Closed'] : ['Open', 'Partly filled', 'Filled', 'Running', 'Closed'])}
          {me.role === 'ngo' && <label className="flex items-center gap-2 text-xs font-bold"><input type="checkbox" checked={f.eligible} onChange={(e) => setF({ ...f, eligible: e.target.checked })} /> Only where I am eligible</label>}
        </div>
        <Table head={['Place', 'Type', 'Creches open', 'Priority', 'Status']} rows={items.map((n) => [
          <Link key="l" className="text-brand-700 underline" to={`/needs/${n.id}`}>{n.district}, {n.block} ({n.state})</Link>, typeName(n.type), `${n.openCreches ?? 0} of ${n.creches}`, <Pill key="p" tone={n.priority === 'High' ? 'blush' : 'brand'}>{n.priority}</Pill>, <Status key="s" value={n.status} />,
        ])} />
      </Card>
      {asks.length > 0 && (
        <Card>
          <SectionTitle title={me.role === 'ngo' ? 'My requests' : 'Requests from NGOs'} sub="Needs reported by NGOs are reviewed by the State and the useful ones added." />
          <Table head={['NGO', 'Type', 'Details', 'Date', 'Status', '']} rows={asks.map((r) => [orgName(r.ngoId), r.type, r.text, showDate(r.on), <Status key="s" value={r.status} />,
            (me.role === 'state' || me.role === 'ministry') && r.status !== 'Done' ? <span key="a" className="flex gap-1">{r.status === 'Sent' && <Act label="Mark seen" action="ngoRequest.status" fixed={{ id: r.id, status: 'Seen' }} variant="ghost" />}<Act label="Done" action="ngoRequest.status" fixed={{ id: r.id, status: 'Done' }} /></span> : ''])} />
        </Card>
      )}
    </div>
  );
}

export function NeedPage() {
  const { id } = useParams();
  const { data, userId, orgName } = useSession();
  const nav = useNavigate();
  const me = data!.me!;
  const o = data!.org;
  const n = data!.needs.find((x) => x.id === id);
  const [rows, setRows] = useState<MatchRow[] | null>(null);
  const [creches, setCreches] = useState(1);
  const [find, setFind] = useState('');
  const funding = me.role === 'funder' || me.role === 'ngo';
  useEffect(() => {
    if (!n || !funding) return;
    api.act<{ rows: MatchRow[] }>(userId, 'match.run', { needId: n.id, creches }).then((r) => setRows(r.rows)).catch(() => setRows(null));
  }, [n?.id, creches, o?.onboardedOn, data!.choices.length]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!n) return <Empty title="Need not found" action={<Link to="/needs" className="font-bold text-brand-700">Back to needs</Link>} />;
  const requests = data!.requests.filter((r) => r.needId === n.id && r.status !== 'Withdrawn');
  const choices = data!.choices.filter((c) => c.needId === n.id);
  const mine = requests.find((r) => r.ngoId === o?.id);
  const open = n.openCreches ?? 0;
  const live = n.status === 'Open' || n.status === 'Partly filled';
  const own = me.role === 'state' && me.state === n.state;
  const choose = (ngoId: string, requestId?: string, ask = creches) => (
    <Act label="Choose" action="choice.create" title={`Choose ${orgName(ngoId)}`} fixed={{ needId: n.id, ngoId, requestId }} initial={{ creches: Math.min(ask, open), years: 1 }}
      fields={[{ key: 'creches', label: `Creches (up to ${open})`, type: 'number', required: true }, { key: 'years', label: 'Length in years (1 to 3)', type: 'number', required: true }]}
      note="Creches are held from the choice until signing: up to 5 days for the NGO to accept, then up to 15 days to sign." done="NGO chosen; the NGO and State are notified" />
  );
  return (
    <div className="space-y-5">
      <PageHeader eyebrow={`${n.state} · ${typeName(n.type)}`} title={`${n.district}, ${n.block}`} sub={`${n.creches} creches · ${n.priority} priority · about ${money(data!.rate.crecheCost[n.type])} a creche a year`} right={<Status value={n.status} />} />
      {own && (
        <div className="flex flex-wrap gap-2">
          {n.status === 'Draft' && <Act label="Publish to every State" action="need.publish" fixed={{ id: n.id }} done="Published" size="md" />}
          {(n.status === 'Draft' || n.status === 'Open') && <Act label="Edit" action="need.save" variant="ghost" fixed={{ id: n.id }} fields={needFields(n.state)} initial={{ ...n, added: !!n.addedReason }} />}
          <Act label="Change distance limit" action="need.distance" variant="ghost" fixed={{ id: n.id }} initial={{ km: n.distanceKm ?? data!.rules.find((r) => r.status === 'Active')!.distance[n.type] }} fields={[{ key: 'km', label: 'Distance limit for this need (km)', type: 'number', required: true }]} done="Distance limit saved" />
          {n.status !== 'Closed' && n.status !== 'Draft' && <Act label="Close need" action="need.close" variant="danger" fixed={{ id: n.id }} fields={[{ key: 'reason', label: 'Reason for closing', type: 'area', required: true }]} note="Only unfunded creches are closed; connected creches continue." />}
        </div>
      )}
      {n.newFunderSought && open > 0 && <Note tone="warn">{n.newFunderSought}.</Note>}
      <Card>
        <SectionTitle title="Need and options" />
        <Facts items={[['Anganwadi centre', n.anganwadi], ['Children (6 months to 3 years)', n.children], ['Indicators', n.indicators], ['Source and date', `${n.source}, ${showDate(n.sourceDate)}`], ['Reason for added area', n.addedReason], ['Hours', n.hours], ['Meals', n.meals], ['Free buildings', n.buildings], ['Other funds', n.otherFunds], ['Extra standards', n.extraStandards], ['Closed because', n.closeReason]]} />
        <div className="mt-4"><div className="mb-1 text-xs font-bold text-muted">{n.creches - open} of {n.creches} creches connected or held</div><ProgressBar value={n.creches - open} max={n.creches} /></div>
      </Card>
      <Card>
        <SectionTitle title="Funding requests" sub="Posted by NGOs and open to all funders; more than one funder can fund parts of a request."
          right={me.role === 'ngo' && live && !mine ? <Act label="Post a funding request" action="request.post" fixed={{ needId: n.id }} fields={[{ key: 'creches', label: 'Creches', type: 'number', required: true }, { key: 'workers', label: 'Workers', type: 'number', required: true }, { key: 'building', label: 'Building', type: 'text', required: true }, { key: 'rent', label: 'Rent a month (₹, 0 if free)', type: 'number', required: true }, { key: 'money', label: 'Money asked a year (₹)', type: 'number', required: true }]} initial={{ creches: 1, workers: 2, rent: 0, money: data!.rate.crecheCost[n.type] }} note="No proposal is needed. It binds nobody until a funder approves it and the agreement is signed." done="Request posted to all funders" /> : undefined} />
        <Table head={['NGO', 'Creches', 'Workers', 'Building and rent', 'Money', 'Status', '']} rows={requests.map((r) => [orgName(r.ngoId), `${r.funded} of ${r.creches} funded`, r.workers, `${r.building}; ${money(r.rent)}`, money(r.money), <Status key="s" value={r.status} />,
          me.role === 'funder' && r.status !== 'Funded' && live && open > 0 ? choose(r.ngoId, r.id, r.creches - r.funded) : r.ngoId === o?.id && r.status !== 'Funded' ? <Act key="w" label="Withdraw unfunded part" action="request.withdraw" fixed={{ id: r.id }} variant="danger" /> : ''])} />
      </Card>
      {funding && live && (
        <Card>
          <SectionTitle title={me.role === 'ngo' ? 'Am I eligible?' : 'Choose an NGO'} sub="Matching follows fixed rules and shows its reasons. A must pass check blocks the choice; a warning does not."
            right={<div className="w-40"><FieldInput f={{ key: 'c', label: 'Creches', type: 'number' }} value={creches} onChange={(v) => setCreches(Math.max(1, Number(v) || 1))} /></div>} />
          {me.role === 'funder' && !o?.onboardedOn && <Note tone="warn">Complete onboarding to choose an NGO.</Note>}
          {me.role === 'funder' && <div className="mb-3 max-w-sm"><Input aria-label="Search the NGO by name" placeholder="Search the NGO by name" value={find} onChange={(e) => setFind(e.target.value)} /></div>}
          <div className="space-y-3">{rows?.filter((r) => r.name.toLowerCase().includes(find.trim().toLowerCase())).map((r) => <MatchCard key={r.ngoId} r={r} action={me.role === 'funder' && o?.onboardedOn ? <span className="flex gap-2"><Message to={r.ngoId} />{r.eligible && open > 0 && choose(r.ngoId)}</span> : undefined} />)}</div>
        </Card>
      )}
      {choices.length > 0 && (
        <Card>
          <SectionTitle title="Choices for this need" />
          <Table head={['Funder', 'NGO', 'Creches', 'Date', 'Held until', 'Status', 'Warnings', '']} rows={choices.map((c) => [orgName(c.funderId), orgName(c.ngoId), c.creches, showDate(c.on), c.status === 'Accepted' ? '—' : showDate(c.holdUntil), <Status key="s" value={c.status} />, c.warnings.join('; ') || c.reason || '—', own || c.funderId === o?.id || c.ngoId === o?.id ? <Message key="m" choiceId={c.id} label={own ? 'Message both' : 'Message'} /> : ''])} />
          {data!.connections.filter((c) => c.needId === n.id).map((c) => <button key={c.id} onClick={() => nav(`/connections/${c.id}`)} className="mr-3 mt-2 text-sm font-bold text-brand-700 underline">{c.number}</button>)}
        </Card>
      )}
    </div>
  );
}

export function MatchCard({ r, action }: { r: MatchRow; action?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-brand-100 p-3">
      <div className="flex flex-wrap items-center gap-3">
        <ScoreRing score={r.points} />
        <div className="min-w-[200px] flex-1">
          <div className="flex flex-wrap items-center gap-2"><b>{r.name}</b><Status value={r.label} />{!r.eligible && <Pill tone="bad">Not eligible</Pill>}</div>
          <div className="text-xs text-muted">Tier {r.tier} · {r.years} years · performance {r.score} · {r.distance} · can add {r.capacity}</div>
          <div className="text-xs">{r.reasons.join(' · ')}</div>
        </div>
        {action}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">{r.checks.map((c) => <Pill key={c.check} tone={c.ok ? 'ok' : c.type === 'Warning' ? 'warn' : 'bad'}>{c.ok ? '✓' : c.type === 'Warning' ? '!' : '✗'} {c.check}{c.message ? `: ${c.message}` : ''}</Pill>)}</div>
    </div>
  );
}
