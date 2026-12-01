import { Link, Navigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { ROLE_NAME, showDate } from '../../shared/frs';
import type { Role } from '../../shared/types';
import { Act } from '../components/forms';
import { Card, Empty, Note, PageHeader, Pill, SectionTitle, Status, cn } from '../components/ui';
import { useT } from '../lib/i18n';
import { useSession } from '../lib/session';

const SHORTCUTS: Record<Role, [string, string][]> = {
  ministry: [['/ministry', 'Compliance queue'], ['/ministry?tab=rules', 'Guidelines, presets and rate cards'], ['/ministry?tab=national', 'National dashboard'], ['/grievances', 'Grievances against the Ministry']],
  state: [['/needs', 'Hotspots and needs'], ['/connections', 'Agreements and delivery'], ['/grievances', 'Grievances, appeals and action steps'], ['/scores', 'NGO Tiers and scores']],
  ngo: [['/needs', 'Open needs in every State'], ['/match', 'Funding requests and choices'], ['/connections', 'Agreements, creches and payments'], ['/scores', 'Tier and score']],
  worker: [['/daily', 'Daily record'], ['/grievances', 'Grievances']],
  funder: [['/match', 'Ask the system'], ['/needs', 'Needs and funding requests'], ['/connections', 'Agreements, payments and reports'], ['/scores', 'Certificates, impact and public credit']],
  agency: [['/connections', 'Assigned connections and audits'], ['/grievances', 'Grievances']],
};

export default function Dashboard() {
  const { data } = useSession();
  const { tr } = useT();
  const me = data!.me!;
  const o = data!.org;
  const locked = o && me.role !== 'worker' && (!(o.status === 'Approved' || o.status === 'Active') || (o.type !== 'agency' && !o.onboardedOn));
  return (
    <div className="space-y-5">
      <PageHeader eyebrow={tr(ROLE_NAME[me.role])} title={me.name} sub={`${tr('Dashboard')} · ${showDate(data!.today)}`} right={o && me.role !== 'worker' ? <Status value={o.status} /> : undefined} />
      {locked && (
        <Note tone="warn">
          {o.status === 'Registered' && <>Your account is open. <Link className="font-bold underline" to="/registration">Complete the registration form</Link> to be checked by the Ministry.</>}
          {o.status === 'Being checked' && 'Your application is with the Ministry. You can look around but are not matched yet.'}
          {o.status === 'Sent Back' && <>Sent back for correction. <Link className="font-bold underline" to="/registration">Open and resubmit</Link>.</>}
          {(o.status === 'Approved' || o.status === 'Active') && <>Approved. <Link className="font-bold underline" to="/onboarding">Complete onboarding</Link> to open the funding features.</>}
          {['On hold', 'Rejected', 'Paused', 'Removed', 'Banned', 'Restricted'].includes(o.status) && `Status: ${o.status}. ${o.reviewComments}`}
        </Note>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {data!.insights.map((i) => <Card key={i.label}><div className="text-xl font-extrabold text-brand-800">{i.value}</div><div className="text-xs font-semibold text-muted">{tr(i.label)}</div></Card>)}
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card>
          <SectionTitle title="Tasks and deadlines" sub="Each action creates a task for the next party with a time limit." />
          {data!.tasks.length === 0 ? <Empty title="Nothing waiting for you" /> : (
            <ul className="divide-y divide-brand-50">
              {data!.tasks.map((t, i) => (
                <li key={i}>
                  <Link to={t.link} className="flex items-center justify-between gap-3 py-2.5 hover:bg-brand-50">
                    <span className="min-w-0"><b className="block truncate text-sm">{t.title}</b><span className="block truncate text-xs text-muted">{t.text}</span></span>
                    <span className="flex shrink-0 items-center gap-2">{t.dueOn && <Pill tone={t.urgent ? 'bad' : 'neutral'}>by {showDate(t.dueOn)}</Pill>}<ArrowRight className="h-4 w-4 text-muted" /></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <div className="space-y-5">
          <Card>
            <SectionTitle title="Your options" />
            <div className="grid gap-2">{SHORTCUTS[me.role].map(([to, label]) => <Link key={to} to={to} className="rounded-xl border border-brand-100 px-3 py-2.5 text-sm font-bold text-brand-800 hover:bg-brand-50">{tr(label)}</Link>)}</div>
          </Card>
          <Card>
            <SectionTitle title="Latest notifications" right={<Link to="/notifications" className="text-xs font-bold text-brand-700">See all</Link>} />
            <NoticeList limit={5} />
          </Card>
        </div>
      </div>
    </div>
  );
}

function NoticeList({ limit }: { limit?: number }) {
  const { data } = useSession();
  const items = (data?.notices ?? []).slice(0, limit);
  if (!items.length) return <Empty title="No notifications yet" />;
  return (
    <ul className="divide-y divide-brand-50">
      {items.map((n) => (
        <li key={n.id}>
          <Link to={n.link} className={cn('block py-2.5 text-sm hover:bg-brand-50', !n.read && 'font-semibold')}>
            <span className="flex items-center gap-2">{!n.read && <span className="h-2 w-2 shrink-0 rounded-full bg-blush-500" />}<b>{n.title}</b>{n.urgent && <Pill tone="bad">Urgent</Pill>}</span>
            <span className="block text-xs text-muted">{n.text}</span>
            <span className="block text-[11px] text-muted">{showDate(n.on)}{n.dueOn ? ` · by ${showDate(n.dueOn)} · also sent by email and text (simulated)` : ''}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function Notices() {
  const { data } = useSession();
  if (!data?.me) return <Navigate to="/login" replace />;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title="Notifications" sub="Alerts appear in the portal. Tasks with deadlines also go by email, and deadlines by text message (both simulated)." right={<Act label="Mark all as read" action="notice.read" variant="ghost" done="Marked as read" />} />
      <Card><NoticeList /></Card>
    </div>
  );
}
