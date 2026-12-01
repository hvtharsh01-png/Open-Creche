// The creche worker screen: one login for the NGO, used for all its creches, in the local language.
import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { addDays, showDate } from '../../shared/frs';
import type { FormData } from '../../shared/types';
import { FieldInput, type UiField } from '../components/forms';
import { Button, Card, Empty, Note, PageHeader, Pill, SectionTitle, Segmented, Select } from '../components/ui';
import { useT } from '../lib/i18n';
import { useSession } from '../lib/session';

export default function Daily() {
  const { data, act } = useSession();
  const { tr } = useT();
  const creches = (data?.connections ?? []).filter((c) => c.status === 'Active').flatMap((c) => c.crecheList.map((k) => ({ ...k, conn: c })));
  const [id, setId] = useState(creches[0]?.id ?? '');
  const [tab, setTab] = useState<'day' | 'month'>('day');
  const [f, set] = useState<FormData>({});
  const [m, setM] = useState<FormData>({});
  const [flags, setFlags] = useState<string[]>([]);
  if (data?.me?.role !== 'worker') return <Navigate to="/" replace />;
  const k = creches.find((x) => x.id === id) ?? creches[0];
  if (!k) return <div><PageHeader title={tr('Daily record')} /><Empty title="No creche is registered yet" /></div>;
  const today = data.today;
  const date = String(f.date ?? today);
  const done = k.conn.daily.find((r) => r.crecheId === k.id && r.date === date);
  const field = (spec: UiField, v = f, s = set) => <FieldInput f={spec} value={v[spec.key] ?? (spec.key === 'date' ? today : undefined)} onChange={(x) => s({ ...v, [spec.key]: x })} />;
  const last7 = Array.from({ length: 7 }, (_, i) => addDays(today, -i)).filter((d) => k.conn.startConfirmedOn && d >= k.conn.startConfirmedOn && new Date(d + 'T00:00:00Z').getUTCDay() !== 0);
  const month = k.conn.measures.find((x) => x.crecheId === k.id && x.month === today.slice(0, 7));
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageHeader title={tr('Daily record')} sub={showDate(today)} />
      <Card>
        <label className="mb-1 block text-xs font-bold">{tr('Creche')}</label>
        <Select value={k.id} onChange={(e) => { setId(e.target.value); set({}); setM({}); setFlags([]); }}>{creches.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.enrolled}/20)</option>)}</Select>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {last7.map((d) => { const has = k.conn.daily.some((r) => r.crecheId === k.id && r.date === d); const late = d < addDays(today, -2); return <button key={d} onClick={() => { setTab('day'); set({ date: d }); }}><Pill tone={has ? 'ok' : late ? 'bad' : 'warn'}>{d.slice(8)}/{d.slice(5, 7)} {has ? tr('Entered') : late ? tr('Missing') : '…'}</Pill></button>; })}
        </div>
      </Card>
      <Segmented id="daily" value={tab} onChange={setTab} options={[{ value: 'day', label: tr('Daily record') }, { value: 'month', label: tr('Monthly enrolment and measurements') }]} />
      {tab === 'day' ? (
        <Card>
          {flags.length > 0 && <Note tone="warn">Flagged for review: {flags.join(', ')}</Note>}
          {!k.conn.startConfirmedOn ? <Empty title="Records start once the State confirms the creche is running" /> : done ? <Note>{tr('Entered')}: {showDate(done.date)} · {tr('Children present')} {done.present} · {tr('Meals served')} {done.meals}</Note> : null}
          {k.conn.startConfirmedOn && (
            <form className="mt-3 space-y-4" onSubmit={async (e: FormEvent) => { e.preventDefault(); const r = await act<{ flags: string[] }>('daily.save', { ...f, date, connId: k.conn.id, crecheId: k.id }, 'Saved'); if (r) { setFlags(r.flags); set({}); } }}>
              {field({ key: 'date', label: 'Date', type: 'date' })}
              {date < today && field({ key: 'lateReason', label: 'Reason for late entry', type: 'text', required: true })}
              <div className="grid grid-cols-2 gap-3">{field({ key: 'present', label: 'Children present', type: 'number', required: true })}{field({ key: 'meals', label: 'Meals served', type: 'number', required: true })}</div>
              {field({ key: 'photos', label: 'Photos', type: 'number', hint: 'Number of photos; date and place are added to each' })}
              {Number(f.photos) > 0 && field({ key: 'consent', label: 'Guardian has consented to photos', type: 'check', required: true })}
              {field({ key: 'activities', label: 'Activities', type: 'text' })}
              {field({ key: 'meetings', label: 'Community meeting', type: 'text' })}
              {field({ key: 'training', label: 'Worker training', type: 'text' })}
              {field({ key: 'vhnd', label: 'Children taken to the Health and Nutrition Day (VHND)', type: 'number' })}
              {field({ key: 'incident', label: 'Serious incident', type: 'area', hint: 'The State and the funder are told at once' })}
              <Button type="submit" className="w-full">{tr('Save the day')}</Button>
            </form>
          )}
        </Card>
      ) : (
        <Card>
          <SectionTitle title={tr('Monthly enrolment and measurements')} sub="Totals only. Child records stay with the NGO." />
          {month && <Note>{today.slice(0, 7)}: {month.under + month.over} enrolled, {month.measured} measured</Note>}
          <form className="mt-3 space-y-4" onSubmit={async (e: FormEvent) => { e.preventDefault(); if (await act('measure.save', { ...m, connId: k.conn.id, crecheId: k.id }, 'Saved')) setM({}); }}>
            {field({ key: 'under', label: 'Aged 6 to 18 months', type: 'number', required: true }, m, setM)}
            {field({ key: 'over', label: 'Aged 18 months to 3 years', type: 'number', required: true }, m, setM)}
            {field({ key: 'measured', label: 'Children measured this month', type: 'number', required: true }, m, setM)}
            <Button type="submit" className="w-full">{tr('Save')}</Button>
          </form>
        </Card>
      )}
    </div>
  );
}
