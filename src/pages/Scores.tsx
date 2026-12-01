// Tiers, performance score, funder credit and impact.
import { CHILDREN_PER_CRECHE, CREDIT_LEVELS, IMPACT_STAGES, TIERS, TIER_MOVES, daysBetween, money, showDate } from '../../shared/frs';
import type { Org } from '../../shared/types';
import { Act } from '../components/forms';
import { Restricted } from '../components/Restricted';
import { Card, Empty, Note, PageHeader, Pill, ProgressBar, ScoreRing, SectionTitle, Table } from '../components/ui';
import { useSession } from '../lib/session';

function Score({ o }: { o: Org }) {
  return (
    <Card>
      <SectionTitle title="Performance score" sub="0 to 100, updated each quarter from proof. A new NGO starts at 60 until the first quarterly review." right={<ScoreRing score={o.score ?? 60} size={64} />} />
      {(o.badges ?? []).map((b) => <Pill key={b} tone="ok">{b}</Pill>)}
      {o.noNewConnections && <Note tone="warn">Score below 50 two quarters in a row: no new connections; current work continues under watch.</Note>}
      {o.quarters?.length ? <div className="mt-3"><div className="mb-1 text-xs font-bold text-muted">Last four quarters carry 40, 30, 20 and 10%. A quarter without proof is left out and its weight is shared.</div><Table head={['Quarter', 'Score', 'Weight']} rows={o.quarters.map((q) => [q.label, q.score, `${q.weight}%`])} /></div> : null}
      <div className="mt-3 space-y-3">
        {(o.scoreParts ?? []).map((p) => (
          <div key={p.part}>
            <div className="flex justify-between text-sm font-semibold"><span>{p.part}</span><span>{p.got} of {p.share}</span></div>
            <ProgressBar value={p.got} max={p.share} />
            {p.got < p.share && <div className="text-xs text-muted">To regain {p.share - p.got}: {p.howToRegain}</div>}
          </div>
        ))}
      </div>
    </Card>
  );
}

export default function Scores() {
  const { data } = useSession();
  const me = data!.me!;
  const own = data!.org;
  const ngos = data!.orgs.filter((o) => o.type === 'ngo' && o.tier);
  const cs = data!.connections.filter((c) => c.startConfirmedOn);
  const creches = cs.reduce((s, c) => s + c.creches, 0);
  const children = creches * CHILDREN_PER_CRECHE;
  const level = CREDIT_LEVELS.find((l) => children >= l.min)?.level;
  const quarters = cs.reduce((s, c) => s + c.audits.filter((a) => a.status === 'Passed' || a.status === 'At risk').length, 0);
  return (
    <div className="space-y-5">
      <PageHeader title="Tiers, scores and recognition" sub="An NGO is checked at sign-up and gets a Tier. There is no upper limit on creches. Only checked details count." />
      {me.role === 'ngo' && own && (
        <>
          <Card>
            <SectionTitle title={`Your Tier: ${own.tier ? `${own.tier} ${TIERS.find((t) => t.tier === own.tier)!.name}` : 'not yet set'}`} sub="Every year you update your income and creches run, and the Tier is checked again. To question a score or Tier, raise a grievance."
              right={own.status === 'Approved' ? <Act label="Yearly update" action="tier.yearly" fields={[{ key: 'income', label: 'Income, last year (₹)', type: 'number', required: true }, { key: 'crechesRun', label: 'Creches run so far', type: 'number', required: true }]} initial={{ income: Number(own.form.income1), crechesRun: Number(own.form.crechesRun) }} /> : undefined} />
            <Table head={['Date', 'What happened']} rows={own.history.map((h) => [showDate(h.at), h.text])} />
          </Card>
          <Score o={own} />
        </>
      )}
      {(me.role === 'state' || me.role === 'ministry') && (
        <Card>
          <SectionTitle title="NGOs" />
          <Table head={['NGO', 'State', 'Tier', 'Score', 'Creches checked', 'Status', '']} rows={ngos.map((o) => [o.name, o.state, o.tier, o.score, `${o.checkedCreches ?? 0} of ${Number(o.form.crechesRun) || 0}`, o.status,
            me.role === 'ministry' || me.state === o.state ? <span key="m" className="flex flex-wrap gap-1">
              {me.role === 'state' && <Act label="Move Tier" action="tier.move" fixed={{ ngoId: o.id }} fields={[{ key: 'tier', label: 'New Tier', type: 'select', required: true, options: TIERS.map((t) => [String(t.tier), `${t.tier} ${t.name}`]) }, { key: 'reason', label: 'Reason', type: 'area', required: true }]} />}
              <Act label="Record experience check" action="experience.check" variant="ghost" fixed={{ ngoId: o.id }} initial={{ creches: Number(o.form.crechesRun) || 0 }} fields={[{ key: 'creches', label: 'Creches run that are now checked', type: 'number', required: true }, { key: 'note', label: 'How: documents, State support letter, sample visit', type: 'area', required: true }]} />
              <Restricted org={o} />
            </span> : ''])} />
        </Card>
      )}
      {me.role === 'funder' && (
        <>
          <Card>
            <SectionTitle title="Your recognition" sub="Public credit is shown only with consent and on-time payment of 90% or more. The weight of each funder score part is to be confirmed." />
            <div className="flex flex-wrap items-center gap-3 text-sm font-bold">
              <Pill tone="ink">{level ?? 'No level yet'}</Pill> {children} children reached · {own?.approvedOn ? Math.floor(daysBetween(own.approvedOn, data!.today) / 365) + 1 : 0} year(s) active · {data!.connections.flatMap((c) => c.audits).filter((a) => a.status === 'Passed').length} audits passed · {money(cs.flatMap((c) => c.payments).filter((p) => p.paidOn).reduce((s, p) => s + p.amount, 0))} paid · Credit choice: {String(own?.form.credit ?? '—')} · On-time payment {data!.insights.find((i) => i.label === 'On-time payment')?.value}
            </div>
            {level && <Note>Certificate: {own?.name} is a {level} of the Open Creche Network, reaching {children} children. A sign with this name can be placed at the creches.</Note>}
          </Card>
          <Card>
            <SectionTitle title="Impact" sub="Groups under 30 creches are hidden from ranges; pilot and platform figures are kept apart." />
            <Table head={['Stage', 'When', 'What you see', 'Label', 'Now']} rows={IMPACT_STAGES.map((s, i) => [s[0], s[1], s[2], s[3],
              i === 0 ? `${creches} creches, ${children} children, ${money(cs.reduce((t, c) => t + c.creches * c.costPerCreche, 0))}` : i === 1 ? '25% fall (pilot)' : i === 2 ? (creches >= 30 && quarters >= 4 ? 'Available' : `Hidden: ${creches} of 30 creches, ${quarters} of 4 quarters`) : 'Not yet'])} />
          </Card>
        </>
      )}
      <Card><SectionTitle title="Tier conditions" /><Table head={['Tier', 'Years', 'Creches run', 'Average income, 3 years', 'Creche types']} rows={TIERS.map((t) => [`${t.tier} ${t.name}`, `${t.years} or more`, t.tier === 4 ? '1 or more, or a mentor NGO' : `${t.creches} or more`, `${money(t.income)} or more`, t.types.length === 4 ? 'All four' : t.types.map((x) => ({ slum: 'Urban slum', rural: 'Rural', construction: 'Construction site', industrial: 'Industrial' })[x]).join(', ')])} /></Card>
      <Card><SectionTitle title="Moving between Tiers" /><Table head={['Change', 'Rule (proposed)', 'Decided by']} rows={TIER_MOVES.map((r) => [...r])} /></Card>
      {me.role === 'funder' && ngos.length === 0 && <Empty title="No NGO visible" />}
    </div>
  );
}
