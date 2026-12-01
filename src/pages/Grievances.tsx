// Grievances between any two parties, appeals, and the action steps taken by a State.
import { Navigate } from 'react-router-dom';
import { ACTION_STEPS, STATES, showDate } from '../../shared/frs';
import type { ActionStep, Grievance } from '../../shared/types';
import { Act, type UiField } from '../components/forms';
import { Card, Empty, Facts, PageHeader, Pill, SectionTitle, Status, Table } from '../components/ui';
import { useSession } from '../lib/session';

export default function Grievances() {
  const { data, orgName } = useSession();
  const me = data?.me;
  if (!me) return <Navigate to="/grievance" replace />;
  const selfId = me.orgId ?? (me.role === 'state' ? `state:${me.state}` : me.id);
  const parties: [string, string][] = [
    ...data!.orgs.map((o) => [o.id, o.name] as [string, string]),
    ...STATES.slice(0, 6).map((s) => [`state:${s}`, `State officer, ${s}`] as [string, string]),
    ['ministry', 'Ministry'] as [string, string],
    // a creche worker login does not list other organisations; its own NGO's State and the Ministry remain
  ].filter(([v]) => v !== selfId);
  const form: UiField[] = [
    { key: 'againstId', label: 'Against', type: 'select', required: true, options: parties },
    { key: 'state', label: 'State', type: 'select', required: true, options: STATES },
    { key: 'connectionId', label: 'Creche or connection concerned', type: 'select', options: data!.connections.map((c) => [c.id, c.number]) },
    { key: 'type', label: 'Type', type: 'select', required: true, options: ['Money', 'Delivery', 'Child safety', 'Staff', 'Score or Tier', 'Other'] },
    { key: 'matter', label: 'Matter', type: 'text', required: true },
    { key: 'description', label: 'Description', type: 'area', required: true },
    { key: 'proof', label: 'Proof', type: 'file' },
  ];
  const canHandle = (g: Grievance) => (g.handler === 'Ministry Administrator' ? me.role === 'ministry' : me.role === 'state' && me.state === g.state);
  return (
    <div className="space-y-5">
      <PageHeader title="Grievances and action" sub="Any entity can raise a grievance against another. The State officer replies within 15 days (child safety within 24 hours); appeals go to the State appeals committee."
        right={<Act label="Raise a grievance" action="grievance.raise" size="md" fields={form} initial={{ state: me.state ?? data!.org?.state }} done="Grievance raised" />} />
      {data!.grievances.length === 0 && <Empty title="No grievance" />}
      {data!.grievances.map((g) => (
        <Card key={g.id}>
          <SectionTitle title={`${g.ack} · ${g.matter}`} sub={`${g.type} · raised on ${showDate(g.on)} · handled by ${g.handler}`} right={<span className="flex gap-2">{g.type === 'Child safety' && <Pill tone="bad">Child safety</Pill>}<Status value={g.status} /></span>} />
          <Facts items={[['Raised by', g.raisedBy], ['Against', g.against], ['State', g.state], ['Connection', data!.connections.find((c) => c.id === g.connectionId)?.number], ['Description', g.description], ['Proof', g.proof], ['Reply due', showDate(g.replyBy)], ['Reply', g.reply?.text], ['Appeal', g.appeal ? `${g.appeal.text} (decide by ${showDate(g.appeal.decideBy)})` : undefined], ['Decision', g.decision?.text]]} />
          <div className="mt-3 flex flex-wrap gap-2">
            {canHandle(g) && g.status === 'Open' && <Act label="Reply" action="grievance.reply" fixed={{ id: g.id }} fields={[{ key: 'text', label: 'Reply after checking the proof', type: 'area', required: true }]} />}
            {canHandle(g) && g.status === 'Appealed' && <Act label="Decide the appeal" action="grievance.decide" fixed={{ id: g.id }} fields={[{ key: 'text', label: 'Decision with reasons', type: 'area', required: true }]} note="The State appeals committee has one outside member." />}
            {canHandle(g) && g.status === 'Replied' && <Act label="Close after appeal time" action="grievance.close" variant="ghost" fixed={{ id: g.id }} />}
            {g.raisedById === selfId && g.status === 'Replied' && <Act label="Appeal" action="grievance.appeal" fixed={{ id: g.id }} fields={[{ key: 'text', label: 'Why you appeal', type: 'area', required: true }]} />}
          </div>
        </Card>
      ))}
      {me.role !== 'worker' && <ActionSteps />}
    </div>
  );

  function ActionSteps() {
    const ngos = data!.orgs.filter((o) => o.type === 'ngo' && o.state);
    return (
      <>
        <Card>
          <SectionTitle title="Action steps" sub="Action rises step by step, cites proof from the record and comes in writing with reasons. Only a person applies the steps."
            right={me!.role === 'state' ? <Act label="Start an action" action="action.start" variant="pink" fields={[
              { key: 'ngoId', label: 'NGO', type: 'select', required: true, options: ngos.map((o) => [o.id, o.name]) },
              { key: 'step', label: 'Step', type: 'select', required: true, options: ACTION_STEPS.map((s) => [String(s.step), `${s.step}. ${s.name}`]) },
              { key: 'proof', label: 'Proof from the record', type: 'area', required: true },
              { key: 'decision', label: 'Written decision with reasons', type: 'area', required: true, when: (d) => Number(d.step) >= 3 },
              { key: 'hearing', label: 'A hearing was held', type: 'check', required: true, when: (d) => d.step === '5' },
              { key: 'until', label: 'Banned until', type: 'date', required: true, when: (d) => d.step === '5' },
            ]} /> : undefined} />
          <div className="space-y-3">
            {data!.actions.length === 0 && <Empty title="No action on record" />}
            {data!.actions.map((x: ActionStep) => (
              <div key={x.id} className="rounded-xl border border-brand-100 p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2"><b>{orgName(x.ngoId)} · Step {x.step}: {ACTION_STEPS[x.step].name}</b><Status value={x.status} /><span className="text-xs text-muted">{x.state} · {showDate(x.on)}</span></div>
                <Facts items={[['Proof', x.proof], ['Reply by', x.replyBy ? showDate(x.replyBy) : undefined], ['Reply', x.reply], ['Decision', x.decision], ['Appeal', x.appeal?.text], ['Appeal outcome', x.appeal?.outcome]]} />
                <div className="mt-2 flex flex-wrap gap-2">
                  {me!.role === 'ngo' && x.status === 'Open' && <Act label="Reply or ask for a hearing" action="action.reply" fixed={{ id: x.id }} fields={[{ key: 'text', label: 'Reply', type: 'area', required: true }]} />}
                  {me!.role === 'ngo' && x.step >= 3 && !x.appeal && x.status !== 'Closed' && <Act label="Appeal within 30 days" action="action.appeal" variant="ghost" fixed={{ id: x.id }} fields={[{ key: 'text', label: 'Grounds', type: 'area', required: true }]} />}
                  {me!.role === 'state' && me!.state === x.state && x.status !== 'Closed' && x.status !== 'Appealed' && <Act label="Record decision" action="action.decide" fixed={{ id: x.id }} fields={[{ key: 'text', label: 'Decision with reasons', type: 'area', required: true }, { key: 'close', label: 'Close this action', type: 'check' }]} />}
                  {me!.role === 'state' && me!.state === x.state && x.status === 'Appealed' && <Act label="Committee decision" action="action.appealDecide" fixed={{ id: x.id }} fields={[{ key: 'lift', label: 'Lift the penalty', type: 'check' }, { key: 'text', label: 'Decision with reasons', type: 'area', required: true }]} />}
                </div>
              </div>
            ))}
          </div>
        </Card>
        <Card><SectionTitle title="The steps" /><Table head={['Step', 'Example', 'What happens', 'Decided by']} rows={ACTION_STEPS.map((s) => [`${s.step}. ${s.name}`, s.example, s.effect, s.by])} /></Card>
      </>
    );
  }
}
