// Funder: ask the system with filters, saved choices, funding basket. NGO: choices to accept and own requests.
import { useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { CRECHE_TYPES, LANGUAGES, STATES, money, showDate, typeName } from '../../shared/frs';
import type { MatchRow, Need } from '../../shared/types';
import { Act } from '../components/forms';
import { Message } from '../components/Message';
import { Button, Card, Empty, Input, Note, PageHeader, SectionTitle, Select, Status, Table } from '../components/ui';
import { api } from '../lib/api';
import { useSession } from '../lib/session';
import { useToast } from '../lib/toast';
import { MatchCard } from './Needs';

export default function Matching() {
  const { data } = useSession();
  const role = data?.me?.role;
  if (role === 'funder') return <Funder />;
  if (role === 'ngo') return <Ngo />;
  return <Navigate to="/" replace />;
}

function Ngo() {
  const { data, orgName } = useSession();
  const place = (id: string) => { const n = data!.needs.find((x) => x.id === id); return n ? <Link className="text-brand-700 underline" to={`/needs/${id}`}>{n.district}, {n.block}</Link> : '—'; };
  const waiting = data!.choices.filter((c) => c.status === 'Chosen');
  return (
    <div className="space-y-5">
      <PageHeader title="Funding requests and choices" sub="Post a request for any open need: it is open to all funders. When a funder chooses you, accept or decline within 5 days."
        right={<Act label="Ask for a matching review" action="ngoRequest.add" variant="ghost" fixed={{ type: 'Change' }} fields={[{ key: 'text', label: 'What should be corrected in your matching result', type: 'area', required: true }]} note="Matching runs again on the corrected details." done="Review asked for" />} />
      <Card>
        <SectionTitle title="Choices waiting for you" sub="No reply counts as decline. Declines are not penalised, but three in 90 days prompt a capacity review." />
        <Table head={['Funder', 'Need', 'Creches', 'Years', 'Reply by', '']} empty="No choice is waiting" rows={waiting.map((c) => [orgName(c.funderId), place(c.needId), c.creches, c.years, showDate(c.holdUntil),
          <span key="a" className="flex gap-2"><Act label="Accept" action="choice.respond" fixed={{ choiceId: c.id, accept: true }} done="Accepted; the draft agreement is ready" /><Act label="Decline" action="choice.respond" fixed={{ choiceId: c.id, accept: false }} variant="danger" fields={[{ key: 'reason', label: 'Reason', type: 'area', required: true }]} /></span>])} />
      </Card>
      <Card>
        <SectionTitle title="My funding requests" right={<Link to="/needs" className="text-xs font-bold text-brand-700">Find an open need</Link>} />
        <Table head={['Need', 'Funded', 'Money asked', 'Date', 'Status', '']} empty="No request yet" rows={data!.requests.filter((r) => r.ngoId === data!.org!.id).map((r) => [place(r.needId), `${r.funded} of ${r.creches}`, money(r.money), showDate(r.on), <Status key="s" value={r.status} />,
          r.status === 'Open' || r.status === 'Partly funded' ? <Act key="w" label="Withdraw unfunded part" action="request.withdraw" fixed={{ id: r.id }} variant="danger" /> : ''])} />
      </Card>
      <Card><SectionTitle title="All my choices" /><Table head={['Funder', 'Need', 'Creches', 'Status', 'Reason', '']} rows={data!.choices.map((c) => [orgName(c.funderId), place(c.needId), c.creches, <Status key="s" value={c.status} />, c.reason ?? '—', <Message key="m" choiceId={c.id} />])} /></Card>
    </div>
  );
}

type Weight = '' | 'must' | 'low' | 'medium' | 'high' | 'not';
interface Filter { value: string; weight: Weight }
const KEYS: [string, string, [string, string][] | null][] = [
  ['type', 'Creche type', CRECHE_TYPES.map((t) => [t.id, t.label])],
  ['state', 'State', STATES.map((s) => [s, s])],
  ['district', 'District', null],
  ['proximity', 'Within this many km', null],
  ['tier', 'Tier this good or better', [['1', 'Tier 1'], ['2', 'Tier 2'], ['3', 'Tier 3'], ['4', 'Tier 4']]],
  ['years', 'At least this many years', null],
  ['children', 'Children to cover', null],
  ['score', 'Performance score at least', null],
  ['capacity', 'Spare capacity (creches) at least', null],
  ['language', 'Language', LANGUAGES.map((l) => [l.label, l.label])],
];
const IMPORTANCE: [Weight, string][] = [['must', 'Must have'], ['high', 'Prefer: high'], ['medium', 'Prefer: medium'], ['low', 'Prefer: low'], ['not', 'Do not want']];

function Funder() {
  const { data, userId, act, orgName, org } = useSession();
  const toast = useToast();
  const o = data!.org!;
  const open = data!.needs.filter((n) => (n.status === 'Open' || n.status === 'Partly filled') && (n.openCreches ?? 0) > 0);
  const saved = useMemo(() => { try { return JSON.parse(String(o.onboarding?.savedFilters ?? '{}')) as Record<string, Filter>; } catch { return {}; } }, [o.onboarding?.savedFilters]);
  const [needId, setNeedId] = useState(open[0]?.id ?? '');
  const [filters, setFilters] = useState<Record<string, Filter>>(saved);
  const [rows, setRows] = useState<MatchRow[] | null>(null);
  const [compare, setCompare] = useState<string[]>([]);
  const need = data!.needs.find((n) => n.id === needId);

  const matches = (r: MatchRow, key: string, v: string, n: Need) => {
    const ngo = org(r.ngoId);
    switch (key) {
      case 'type': return String(ngo?.form.types ?? '').includes(typeName(v as Need['type']));
      case 'state': return ngo?.state === v || String(ngo?.form.workStates ?? '').includes(v);
      case 'district': return String(ngo?.district ?? '').toLowerCase() === v.toLowerCase();
      case 'proximity': return r.distanceKm <= Number(v);
      case 'tier': return r.tier <= Number(v);
      case 'years': return r.years >= Number(v);
      case 'children': return r.capacity * 20 >= Number(v) && !!n;
      case 'score': return r.score >= Number(v);
      case 'capacity': return r.capacity >= Number(v);
      default: return String(ngo?.form.languages ?? '').includes(v);
    }
  };
  const result = useMemo(() => {
    if (!rows || !need) return { shown: [] as (MatchRow & { extra: number })[], near: [] as string[] };
    const active = Object.entries(filters).filter(([, f]) => f.value && f.weight);
    const shown: (MatchRow & { extra: number })[] = [];
    const near: string[] = [];
    for (const r of rows) {
      const failed = active.filter(([k, f]) => (f.weight === 'must' && !matches(r, k, f.value, need)) || (f.weight === 'not' && matches(r, k, f.value, need)));
      if (failed.length || !r.eligible) {
        if (failed.length === 1 && r.eligible) near.push(`${r.name}: left out only by “${KEYS.find((k) => k[0] === failed[0][0])![1]}”`);
        if (!r.eligible) near.push(`${r.name}: ${r.checks.find((c) => !c.ok && c.type === 'Must pass')!.message}`);
        continue;
      }
      const extra = active.reduce((s, [k, f]) => s + (matches(r, k, f.value, need) ? { high: 9, medium: 6, low: 3 }[f.weight as 'high'] ?? 0 : 0), 0);
      shown.push({ ...r, extra });
    }
    shown.sort((a, b) => b.points + b.extra - (a.points + a.extra) || b.score - a.score || a.distanceKm - b.distanceKm || a.ngoId.localeCompare(b.ngoId));
    return { shown, near };
  }, [rows, filters, need]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (id = needId) => {
    if (!id) return;
    try { setRows((await api.act<{ rows: MatchRow[] }>(userId, 'match.run', { needId: id, creches: 1 })).rows); } catch (e) { toast((e as Error).message, 'error'); }
  };
  const set = (k: string, p: Partial<Filter>) => setFilters({ ...filters, [k]: { ...(filters[k] ?? { value: '', weight: 'must' }), ...p } });

  if (!o.onboardedOn) return <div><PageHeader title="Matching" /><Note tone="warn">Funding features stay locked until you are approved and <Link className="underline" to="/onboarding">onboarding</Link> is complete.</Note></div>;
  return (
    <div className="space-y-5">
      <PageHeader title="Ask the system" sub="Set filters as Must have, Prefer or Do not want. The same inputs give the same order. To fund an NGO you know, open a need and choose it there." />
      <Card>
        <div className="mb-3"><label className="mb-1 block text-xs font-bold">Need</label>
          <Select value={needId} onChange={(e) => { setNeedId(e.target.value); void run(e.target.value); }}>{open.map((n) => <option key={n.id} value={n.id}>{n.district}, {n.block} ({n.state}) · {typeName(n.type)} · {n.openCreches} open</option>)}</Select>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {KEYS.map(([k, label, options]) => (
            <div key={k} className="flex items-end gap-2">
              <div className="flex-1"><label className="mb-1 block text-xs font-bold">{label}</label>
                {options ? <Select value={filters[k]?.value ?? ''} onChange={(e) => set(k, { value: e.target.value })}><option value="">Any</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
                  : <Input value={filters[k]?.value ?? ''} placeholder="Any" onChange={(e) => set(k, { value: e.target.value })} />}
              </div>
              <Select aria-label={`${label} importance`} className="!w-40" value={filters[k]?.weight || 'must'} onChange={(e) => set(k, { weight: e.target.value as Weight })}>{IMPORTANCE.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button onClick={() => void run()}>Show NGOs</Button>
          <Button variant="ghost" onClick={() => void act('filters.save', { filters: JSON.stringify(filters) }, 'Choices saved')}>Save these choices</Button>
          <Button variant="ghost" onClick={() => { setFilters({}); setCompare([]); }}>Clear</Button>
          {rows && <b className="text-sm text-brand-800">{result.shown.length} NGO(s) match</b>}
        </div>
      </Card>
      {rows && need && (
        <Card>
          <SectionTitle title="Suggestions" sub="Funders see ranges, not full accounts. Pick two or three to compare." />
          <div className="space-y-3">
            {result.shown.length === 0 && <Empty title="No NGO matches these choices" />}
            {result.shown.map((r) => (
              <MatchCard key={r.ngoId} r={r} action={<span className="flex items-center gap-2">
                <Message to={r.ngoId} />
                <label className="flex items-center gap-1 text-xs font-bold"><input type="checkbox" checked={compare.includes(r.ngoId)} disabled={!compare.includes(r.ngoId) && compare.length >= 3} onChange={() => setCompare(compare.includes(r.ngoId) ? compare.filter((x) => x !== r.ngoId) : [...compare, r.ngoId])} /> Compare</label>
                <Act label="Choose" action="choice.create" title={`Choose ${r.name}`} fixed={{ needId: need.id, ngoId: r.ngoId }} initial={{ creches: 1, years: 1 }} fields={[{ key: 'creches', label: `Creches (up to ${need.openCreches})`, type: 'number', required: true }, { key: 'years', label: 'Length in years (1 to 3)', type: 'number', required: true }]} done="NGO chosen" onDone={() => void run()} />
              </span>} />
            ))}
          </div>
          {result.near.length > 0 && <div className="mt-3"><Note>Near misses: {result.near.join(' · ')}</Note></div>}
        </Card>
      )}
      {compare.length > 1 && rows && (
        <Card><SectionTitle title="Compare" />
          <Table head={['What', ...compare.map(orgName)]} rows={(['tier', 'years', 'score', 'capacity', 'distance', 'label'] as const).map((k) => [k[0].toUpperCase() + k.slice(1), ...compare.map((id) => String(rows.find((r) => r.ngoId === id)?.[k] ?? '—'))])} />
        </Card>
      )}
      <Basket needs={open} />
      <Card>
        <SectionTitle title="My choices" right={<Act label="Record non-binding interest" action="interest.add" variant="ghost" fields={[{ key: 'text', label: 'Interest before the budget year', type: 'area', required: true }]} done="Interest recorded" />} />
        <Table head={['NGO', 'Need', 'Creches', 'Held until', 'Status', 'Warnings']} empty="No choice yet" rows={data!.choices.map((c) => [orgName(c.ngoId), <Link key="n" className="text-brand-700 underline" to={`/needs/${c.needId}`}>{data!.needs.find((n) => n.id === c.needId)?.district ?? 'Need'}</Link>, c.creches, c.status === 'Accepted' ? '—' : showDate(c.holdUntil), <Status key="s" value={c.status} />, c.warnings.join('; ') || c.reason || '—'])} />
      </Card>
    </div>
  );
}

/** a funder with a budget and a State: open needs ranked, budget filled in whole creches, an NGO proposed for each */
function Basket({ needs }: { needs: Need[] }) {
  const { data, userId, act, orgName } = useSession();
  const [state, setState] = useState('Odisha');
  const [district, setDistrict] = useState('');
  const [block, setBlock] = useState('');
  const [budget, setBudget] = useState(1600000);
  const [lines, setLines] = useState<{ needId: string; creches: number; ngoId: string; options: MatchRow[] }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const propose = async () => {
    setBusy(true);
    const order = { High: 0, Medium: 1, Low: 2 };
    let left = budget;
    const out: NonNullable<typeof lines> = [];
    for (const n of needs.filter((x) => x.state === state && (!district || x.district === district) && (!block || x.block === block)).sort((a, b) => order[a.priority] - order[b.priority] || a.id.localeCompare(b.id))) {
      const cost = data!.rate.crecheCost[n.type];
      const count = Math.min(n.openCreches ?? 0, Math.floor(left / cost));
      if (!count) continue;
      const rows = (await api.act<{ rows: MatchRow[] }>(userId, 'match.run', { needId: n.id, creches: count })).rows.filter((r) => r.eligible);
      if (!rows.length) continue;
      out.push({ needId: n.id, creches: count, ngoId: rows[0].ngoId, options: rows });
      left -= count * cost;
    }
    setLines(out);
    setBusy(false);
  };
  const total = (lines ?? []).reduce((s, l) => s + l.creches * data!.rate.crecheCost[needs.find((n) => n.id === l.needId)?.type ?? 'rural'], 0);
  return (
    <Card>
      <SectionTitle title="Funding basket" sub="A budget and a State, but no site in mind (or one adopted district or block): open needs are ranked, the budget is filled in whole creches and an NGO is proposed for each. Each line becomes a connection." />
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs font-bold">State<Select value={state} onChange={(e) => { setState(e.target.value); setDistrict(''); setBlock(''); setLines(null); }}>{STATES.map((s) => <option key={s}>{s}</option>)}</Select></label>
        <label className="text-xs font-bold">Adopt a district<Select value={district} onChange={(e) => { setDistrict(e.target.value); setBlock(''); setLines(null); }}><option value="">Any district</option>{[...new Set(needs.filter((x) => x.state === state).map((x) => x.district))].map((s) => <option key={s}>{s}</option>)}</Select></label>
        <label className="text-xs font-bold">Block or town<Select value={block} onChange={(e) => { setBlock(e.target.value); setLines(null); }}><option value="">Any block</option>{[...new Set(needs.filter((x) => x.state === state && (!district || x.district === district)).map((x) => x.block))].map((s) => <option key={s}>{s}</option>)}</Select></label>
        <label className="text-xs font-bold">Budget a year (₹)<Input type="number" value={budget} onChange={(e) => setBudget(Number(e.target.value))} /></label>
        <Button onClick={() => void propose()} loading={busy}>Propose a basket</Button>
      </div>
      {lines && (lines.length === 0 ? <div className="mt-3"><Empty title="No open need fits this budget and State" /></div> : (
        <div className="mt-4 space-y-3">
          <Table head={['Need', 'Creches', 'NGO (you can change it)', 'Amount', '']} rows={lines.map((l, i) => { const n = needs.find((x) => x.id === l.needId); return [n ? `${n.district}, ${n.block}` : l.needId, l.creches,
            <Select key="s" value={l.ngoId} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, ngoId: e.target.value } : x)))}>{l.options.map((r) => <option key={r.ngoId} value={r.ngoId}>{orgName(r.ngoId)} ({r.label})</option>)}</Select>,
            money(l.creches * data!.rate.crecheCost[n?.type ?? 'rural']), <Button key="d" size="sm" variant="danger" onClick={() => setLines(lines.filter((_, j) => j !== i))}>Drop</Button>]; })} />
          <div className="flex flex-wrap items-center gap-3"><b className="text-sm">Total {money(total)}</b><Button onClick={async () => { const r = await act('basket.commit', { lines: lines.map(({ needId, creches, ngoId }) => ({ needId, creches, ngoId })), years: 1 }, 'Basket sent: each NGO is asked to accept'); if (r) setLines(null); }}>Choose all lines</Button></div>
        </div>
      ))}
    </Card>
  );
}
