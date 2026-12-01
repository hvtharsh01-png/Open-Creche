// Home page for people who are not signed in, and the public grievance page.
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CREDIT_LEVELS, STATES, showDate } from '../../shared/frs';
import type { FormData, PublicInfo } from '../../shared/types';
import { FieldInput, type UiField } from '../components/forms';
import { Button, Card, Facts, Note, PageHeader, SectionTitle, Segmented, Status, Table } from '../components/ui';
import { api } from '../lib/api';
import { useT } from '../lib/i18n';
import { useSession } from '../lib/session';
import { useToast } from '../lib/toast';
import { useCode } from './Auth';

const STEPS = [
  ['State publishes needs', 'Where creches are needed, how many and of what type.'],
  ['NGOs, funders and audit agencies sign up', 'The Ministry checks every application.'],
  ['Funder and NGO connect', 'An NGO asks for funds, or a funder chooses an NGO.'],
  ['One agreement, three signatures', 'Funder, NGO and State. Money moves bank to bank in parts.'],
  ['Creches run and are audited', 'Daily records, reports and an audit every quarter.'],
  ['Close or renew', 'Closing certificate, handover and renewal.'],
];

export default function Public() {
  const { tr } = useT();
  const [info, setInfo] = useState<PublicInfo | null>(null);
  useEffect(() => { api.publicInfo().then(setInfo).catch(() => setInfo(null)); }, []);
  return (
    <div className="space-y-5">
      <Card className="bg-brand-gradient !text-white">
        <h1 className="max-w-3xl text-3xl font-extrabold tracking-tight sm:text-4xl">Safe, quality childcare, funded and checked on one network</h1>
        <p className="mt-2 max-w-2xl text-sm text-white/90">The portal connects State governments, NGOs, creche workers, CSR funders and audit agencies under common rules set by the Ministry. It records and supports; it never receives or holds money.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link to="/login" className="rounded-full bg-white px-5 py-2.5 text-sm font-bold text-brand-800">{tr('Sign in')}</Link>
          <Link to="/signup" className="rounded-full bg-blush-600 px-5 py-2.5 text-sm font-bold text-white">{tr('Sign up')}: NGO · CSR funder · Audit agency</Link>
          <Link to="/grievance" className="rounded-full border border-white/60 px-5 py-2.5 text-sm font-bold">{tr('Public grievance page')}</Link>
        </div>
      </Card>
      {info && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {([['Open needs', info.needs], ['Creches still needed', info.creches], ['Creches running', info.running], ['Children covered', info.children], ['Approved NGOs', info.ngos]] as const).map(([l, v]) => (
            <Card key={l}><div className="text-2xl font-extrabold text-brand-800">{v}</div><div className="text-xs font-semibold text-muted">{l}</div></Card>
          ))}
        </div>
      )}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <SectionTitle title="How it works" />
          <ol className="space-y-3">
            {STEPS.map(([t, d], i) => (
              <li key={t} className="flex gap-3"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-100 text-xs font-extrabold text-brand-800">{i + 1}</span><span><b className="block text-sm">{t}</b><span className="text-xs text-muted">{d}</span></span></li>
            ))}
          </ol>
        </Card>
        <div className="space-y-5">
          <Card>
            <SectionTitle title="Public information and help" />
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
              <li>Onboarding starts with a workshop and awareness session; no document is collected there.</li>
              <li>The portal is available in multiple Indian languages. Change the language at the top at any time.</li>
              <li>A standard creche has 20 children and costs about ₹4 lakh a year.</li>
              <li>Parents and the public can raise a grievance without a login and follow its status.</li>
            </ul>
          </Card>
          <Card>
            <SectionTitle title="Funders credited" sub={`Shown only with consent and on-time payment of 90% or more. Levels: ${[...CREDIT_LEVELS].reverse().map((l) => `${l.level} ${l.min}+`).join(', ')} children.`} />
            <Table head={['Funder', 'Level', 'Children']} rows={(info?.funderCredit ?? []).map((f) => [f.name, f.level, f.children])} />
          </Card>
        </div>
      </div>
    </div>
  );
}

interface Tracked { ack: string; status: string; against: string; state: string; matter: string; on: string; replyBy: string; handler: string; reply?: { on: string; text: string }; appeal?: { on: string; text: string; decideBy: string }; decision?: { on: string; text: string } }

export function PublicGrievance() {
  const { data } = useSession();
  const { tr, lang } = useT();
  const toast = useToast();
  const [tab, setTab] = useState<'raise' | 'track'>('raise');
  const raise = useCode();
  const appeal = useCode();
  const [f, set] = useState<FormData>({});
  const [ack, setAck] = useState('');
  const [found, setFound] = useState<Tracked | null>(null);
  const [a, setA] = useState<FormData>({});
  const call = async (fn: () => Promise<void>) => { try { await fn(); } catch (e) { toast((e as Error).message, 'error'); } };
  const field = (spec: UiField, v = f, s = set) => <FieldInput f={spec} value={v[spec.key]} onChange={(x) => s({ ...v, [spec.key]: x })} />;
  const state = String(f.state ?? '');
  const parties: [string, string][] = [
    ...(data?.orgs ?? []).filter((o) => o.type !== 'funder' && (!state || o.type === 'agency' || o.state === state)).map((o) => [o.id, o.name] as [string, string]),
    ...(state ? [[`state:${state}`, `State officer, ${state}`] as [string, string]] : []),
    ['ministry', 'Ministry'],
  ];
  const track = (n: string) => call(async () => setFound(await api.act<Tracked>(null, 'grievance.track', { ack: n })));
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader eyebrow={tr('No login needed')} title={tr('Public grievance page')} sub="For parents and the public. You can write in any portal language." />
      <div className="mb-4"><Segmented id="pg" value={tab} onChange={setTab} options={[{ value: 'raise', label: tr('Raise a grievance') }, { value: 'track', label: tr('Track a grievance') }]} /></div>
      {tab === 'raise' ? (
        <Card>
          <form className="space-y-4" onSubmit={(e: FormEvent) => { e.preventDefault(); void call(async () => { const r = await api.act<{ ack: string }>(null, 'grievance.public', { ...f, language: lang }); setAck(r.ack); set({}); raise.setCode(''); setTab('track'); void track(r.ack); }); }}>
            {field({ key: 'mobile', label: 'Mobile number', type: 'text', required: true })}
            <Button variant="ghost" onClick={() => void call(async () => raise.setCode((await api.act<{ code: string }>(null, 'grievance.otp', f)).code))}>{tr('Send one-time code')}</Button>
            {raise.note}
            {field({ key: 'code', label: 'One-time code', type: 'text', required: true })}
            {field({ key: 'state', label: 'State', type: 'select', required: true, options: STATES })}
            {field({ key: 'againstId', label: 'Against', type: 'select', required: true, options: parties })}
            {field({ key: 'type', label: 'Type', type: 'select', required: true, options: ['Money', 'Delivery', 'Child safety', 'Staff', 'Other'] })}
            {f.type === 'Child safety' && <Note tone="warn">A child safety grievance is notified to the State at once and reviewed within 24 hours.</Note>}
            {field({ key: 'matter', label: 'Matter', type: 'text', required: true })}
            {field({ key: 'description', label: 'Description', type: 'area', required: true })}
            {field({ key: 'proof', label: 'Proof', type: 'file' })}
            <Button type="submit" className="w-full">{tr('Submit')}</Button>
          </form>
        </Card>
      ) : (
        <div className="space-y-4">
          <Card>
            {ack && <Note tone="warn">{tr('Acknowledgement number')}: <b>{ack}</b>. Keep it to follow the status.</Note>}
            <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={(e: FormEvent) => { e.preventDefault(); void track(ack); }}>
              <div className="min-w-[220px] flex-1"><FieldInput f={{ key: 'ack', label: 'Acknowledgement number', type: 'text' }} value={ack} onChange={(v) => setAck(String(v))} /></div>
              <Button type="submit">{tr('Track a grievance')}</Button>
            </form>
          </Card>
          {found && (
            <Card>
              <SectionTitle title={found.matter} sub={found.ack} right={<Status value={found.status} />} />
              <Facts items={[['Against', found.against], ['State', found.state], ['Raised on', showDate(found.on)], ['Reply due', showDate(found.replyBy)], ['Handled by', found.handler], ['Reply', found.reply?.text], ['Appeal', found.appeal?.text], ['Decision', found.decision?.text]]} />
              {found.status === 'Replied' && (
                <div className="mt-4 space-y-3 border-t border-brand-100 pt-4">
                  <SectionTitle title="Appeal within 30 days" />
                  {field({ key: 'mobile', label: 'Mobile number', type: 'text' }, a, setA)}
                  <Button variant="ghost" onClick={() => void call(async () => appeal.setCode((await api.act<{ code: string }>(null, 'grievance.otp', a)).code))}>{tr('Send one-time code')}</Button>
                  {appeal.note}
                  {field({ key: 'code', label: 'One-time code', type: 'text' }, a, setA)}
                  {field({ key: 'text', label: 'Why you appeal', type: 'area' }, a, setA)}
                  <Button onClick={() => void call(async () => { await api.act(null, 'grievance.publicAppeal', { ...a, ack: found.ack }); toast('Appeal sent'); void track(found.ack); })}>Send appeal</Button>
                </div>
              )}
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
