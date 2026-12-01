// Registration form (before approval), onboarding form (after approval) and the profile page.
import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { DAYS, ONBOARDING, PERMISSIONS, REGISTRATION, ROLE_NAME, addDays, money, sampleForm, showDate, validateForm } from '../../shared/frs';
import type { FormData, Org } from '../../shared/types';
import { Act, Sections } from '../components/forms';
import { WhoLooked } from '../components/Restricted';
import { Button, Card, Facts, Note, PageHeader, SectionTitle, Status, Table } from '../components/ui';
import { useSession } from '../lib/session';
import { useT } from '../lib/i18n';
import { useToast } from '../lib/toast';

function History({ o }: { o: Org }) {
  return <Card><SectionTitle title="History" /><Table head={['Date', 'What happened']} rows={o.history.map((h) => [showDate(h.at), h.text])} /></Card>;
}

export function Registration() {
  const { data } = useSession();
  const o = data?.org;
  if (!o || data.me?.role === 'worker') return <Navigate to="/" replace />;
  const editable = o.status === 'Registered' || o.status === 'Sent Back';
  return editable ? <RegistrationForm key={`${o.id}-${o.version}-${o.status}`} o={o} /> : (
    <div className="space-y-5">
      <PageHeader eyebrow={o.applicationId} title="Registration" right={<Status value={o.status} />}
        sub={o.status === 'Being checked' ? `Submitted on ${showDate(o.submittedOn)}. The Ministry checks it by ${showDate(addDays(o.submittedOn!, DAYS.review))}.` : o.status === 'On hold' ? 'Documents or facts are in doubt. The Ministry has recorded the reason.' : o.status === 'Rejected' ? 'The Ministry rejected this application.' : 'The Ministry has decided on this application.'} />
      {o.reviewComments && <Note tone="warn">Ministry comments: {o.reviewComments}</Note>}
      <Details o={o} />
      <History o={o} />
    </div>
  );
}

function RegistrationForm({ o }: { o: Org }) {
  const { data, act } = useSession();
  const toast = useToast();
  const sections = REGISTRATION[o.type];
  const [form, setForm] = useState<FormData>(o.form);
  const [errors, setErrors] = useState<{ section: string; key: string; error: string }[]>([]);
  const byKey = Object.fromEntries(errors.map((e) => [e.key, e.error]));
  const submit = async () => {
    const found = validateForm(sections, form, data!.today);
    setErrors(found);
    if (found.length) return toast(`${found.length} item(s) to correct, listed above the form`, 'error');
    await act('reg.submit', { form }, 'Application submitted');
  };
  return (
    <div className="space-y-5">
      <PageHeader eyebrow={`${o.applicationId} · version ${o.status === 'Sent Back' ? o.version + 1 : o.version}`} title="Registration form"
        sub="Fill in all your own details and upload the documents. Save a draft at any stage and continue later."
        right={<Button variant="ghost" onClick={() => { setForm(sampleForm(sections, { ...form, orgName: String(form.orgName || o.name), regNo: `REG/DEMO/${o.applicationId.slice(-5)}`, pan: `AABTD${o.applicationId.slice(-4)}K`, account: `5000${o.applicationId.slice(-5)}`, account2: `5000${o.applicationId.slice(-5)}`, address: `Demo address ${o.applicationId.slice(-5)}` })); toast('Sample details filled'); }}>Fill sample details</Button>} />
      {o.status === 'Sent Back' && <Note tone="warn">Sent back for correction: {o.reviewComments}</Note>}
      {errors.length > 0 && (
        <Card className="!border-red-200"><SectionTitle title="Correct these before submitting" /><ul className="list-disc space-y-0.5 pl-5 text-xs text-bad">{errors.map((e) => <li key={e.section + e.key + e.error}><b>{e.section}:</b> {e.error}</li>)}</ul></Card>
      )}
      <Sections sections={sections} data={form} set={setForm} errors={byKey} />
      <div className="flex flex-wrap gap-3">
        <Button variant="ghost" onClick={() => void act('reg.save', { form }, 'Draft saved')}>Save draft</Button>
        <Button onClick={() => void submit()}>Check and submit</Button>
      </div>
    </div>
  );
}

export function Onboarding() {
  const { data } = useSession();
  const o = data?.org;
  if (!o || o.type === 'agency') return <Navigate to="/" replace />;
  if (o.status !== 'Approved' && o.status !== 'Active') return <div><PageHeader title="Onboarding" /><Note tone="warn">Onboarding opens after the Ministry approves your application.</Note></div>;
  return <OnboardingForm key={o.id} o={o} />;
}

function OnboardingForm({ o }: { o: Org }) {
  const { act } = useSession();
  const sections = ONBOARDING[o.type as 'ngo' | 'funder'];
  const [form, setForm] = useState<FormData>(o.onboarding ?? {});
  return (
    <div className="space-y-5">
      <PageHeader title="Onboarding form" sub="Registration showed that you are eligible. Onboarding adds only the new details needed to take part. Funding features stay locked until it is complete."
        right={<Button variant="ghost" onClick={() => setForm(sampleForm(sections, form))}>Fill sample details</Button>} />
      {o.onboardedOn && <Note>Completed on {showDate(o.onboardedOn)}. You can change preferences and contacts and submit again.</Note>}
      <Sections sections={sections} data={form} set={setForm} />
      <div className="flex flex-wrap gap-3">
        <Button variant="ghost" onClick={() => void act('onboarding.submit', { form, draft: true }, 'Draft saved')}>Save draft</Button>
        <Button onClick={() => void act('onboarding.submit', { form }, 'Onboarding complete')}>Sign and submit</Button>
      </div>
    </div>
  );
}

/** the saved answers of a form, read only */
export function Details({ o }: { o: Org }) {
  return (
    <>
      {REGISTRATION[o.type].map((s) => {
        const items = s.fields.filter((f) => o.form[f.key] !== undefined && o.form[f.key] !== '' && f.key !== 'account2').map((f) => {
          const v = o.form[f.key];
          return [f.label, Array.isArray(v) ? v.join(', ') : typeof v === 'boolean' ? (v ? 'Yes' : 'No') : f.key.startsWith('income') ? money(Number(v)) : f.type === 'date' ? showDate(String(v)) : String(v)] as [string, string];
        });
        return items.length ? <Card key={s.title}><SectionTitle title={s.title} /><Facts items={items} /></Card> : null;
      })}
    </>
  );
}

export function Profile() {
  const { data } = useSession();
  const { tr } = useT();
  const me = data?.me;
  const o = data?.org;
  if (!me) return <Navigate to="/login" replace />;
  const worker = data.users.find((u) => u.role === 'worker');
  const admin = !me.permission || me.permission === 'Administrator';
  const staff = data.users.filter((u) => u.permission);
  return (
    <div className="space-y-5">
      <PageHeader eyebrow={tr(ROLE_NAME[me.role])} title={me.name} sub={`Username ${me.username}`} right={o && me.role !== 'worker' ? <Status value={o.status} /> : undefined} />
      <Card>
        <SectionTitle title="Account" right={<Act label="Change password" action="password.change" variant="ghost" fields={[{ key: 'password', label: 'New password', type: 'password', required: true }]} done="Password changed" />} />
        <Facts items={[['Application ID', o?.applicationId], ['Approved on', o?.approvedOn ? showDate(o.approvedOn) : undefined], ['Tier', o?.tier], ['State', me.state ?? o?.state]]} />
      </Card>
      {o && me.role !== 'worker' && (
        <>
          {me.role === 'ngo' && admin && (
            <Card>
              <SectionTitle title="Creche worker login" sub="Each NGO gets one creche worker login, with a contact name and mobile number, used for all its creches."
                right={worker ? <span className="flex gap-2"><Act label="Change contact" action="worker.edit" variant="ghost" initial={{ name: worker.name, mobile: worker.username }} fields={[{ key: 'name', label: 'Contact name', type: 'text', required: true }, { key: 'mobile', label: 'Mobile number', type: 'text', required: true }]} done="Contact saved" /><Act label={worker.active ? 'Switch off' : 'Switch on'} action="user.toggle" variant={worker.active ? 'danger' : 'primary'} fixed={{ id: worker.id }} /></span>
                  : o.status === 'Approved' ? <Act label="Set up the login" action="worker.setup" fields={[{ key: 'name', label: 'Contact name', type: 'text', required: true }, { key: 'mobile', label: 'Mobile number', type: 'text', required: true }, { key: 'password', label: 'Temporary password', type: 'password', required: true }]} note="The mobile number is the username. The worker sets a new password at first login." done="Creche worker login ready" /> : undefined} />
              <p className="text-xs text-muted">{worker ? `${worker.name} · username ${worker.username} · ${worker.active ? 'on' : 'switched off'}` : 'No creche worker login yet.'}</p>
            </Card>
          )}
          {admin && (
            <Card>
              <SectionTitle title="Users of your organisation" sub="The signing person is the administrator and adds users with defined access. Only the signing person signs. No one can change their own access."
                right={<Act label="Add a user" action="org.user.create" initial={{ permission: 'Programme' }} fields={[{ key: 'name', label: 'Name', type: 'text', required: true }, { key: 'email', label: 'Email (username)', type: 'text', required: true }, { key: 'permission', label: 'Access', type: 'select', required: true, options: PERMISSIONS }, { key: 'password', label: 'Temporary password', type: 'password', required: true }]} note="The user sets a new password at first login. The temporary password lasts 72 hours." done="User added" />} />
              <Table head={['Name', 'Username', 'Access', 'Status', '']} empty="No other user yet" rows={staff.map((u) => [u.name, u.username, u.permission, u.active ? (u.mustReset ? 'Temporary password' : 'On') : 'Off',
                u.id !== me.id ? <span key="a" className="flex gap-1"><Act label="Edit" action="user.edit" variant="ghost" fixed={{ id: u.id }} initial={{ name: u.name, username: u.username, permission: u.permission! }} fields={[{ key: 'name', label: 'Name', type: 'text', required: true }, { key: 'username', label: 'Email (username)', type: 'text', required: true }, { key: 'permission', label: 'Access', type: 'select', required: true, options: PERMISSIONS }]} /><Act label={u.active ? 'Switch off' : 'Switch on'} action="user.toggle" variant="ghost" fixed={{ id: u.id }} /></span> : ''])} />
            </Card>
          )}
          {me.role === 'ngo' && o.status === 'Approved' && (
            <Card>
              <SectionTitle title="Bank account" sub="Any change needs a new Ministry check. The account on record stays in use until then."
                right={admin && o.bankChange?.status !== 'Waiting' ? <Act label="Change bank account" action="bank.change" initial={{ bankName: o.name }} fields={[{ key: 'bankName', label: 'Bank account name', type: 'text', required: true, hint: 'Must match the organisation name' }, { key: 'account', label: 'Account number', type: 'text', required: true }, { key: 'account2', label: 'Account number again', type: 'text', required: true }, { key: 'ifsc', label: 'IFSC', type: 'text', required: true }, { key: 'cheque', label: 'Cancelled cheque', type: 'file', required: true }]} note="Use made-up numbers in this demo." done="Sent to the Ministry" /> : undefined} />
              <Facts items={[['Account on record', String(o.form.account ?? '—')], ['IFSC', String(o.form.ifsc ?? '')], ['Change asked on', o.bankChange ? showDate(o.bankChange.on) : undefined], ['Change status', o.bankChange?.status], ['Ministry note', o.bankChange?.status === 'Refused' ? o.bankChange.comments : undefined]]} />
            </Card>
          )}
          <WhoLooked views={data.views} />
          <div className="flex flex-wrap gap-3 text-sm font-bold text-brand-700">
            <Link to="/registration">Registration</Link>
            {o.type !== 'agency' && (o.status === 'Approved' || o.status === 'Active') && <Link to="/onboarding">Onboarding</Link>}
          </div>
          {o.status !== 'Registered' && <Details o={o} />}
          <History o={o} />
        </>
      )}
    </div>
  );
}
