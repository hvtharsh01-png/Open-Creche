import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DEMO_PASSWORD, LANGUAGES, ROLE_NAME } from '../../shared/frs';
import type { FormData, Role } from '../../shared/types';
import { FieldInput, type UiField } from '../components/forms';
import { Button, Card, Note, PageHeader, cn } from '../components/ui';
import { api } from '../lib/api';
import { useT } from '../lib/i18n';
import { useSession } from '../lib/session';
import { useToast } from '../lib/toast';

/** demo accounts by user type: username, name, what to see there */
const DEMO: [Role, [string, string, string][]][] = [
  ['ministry', [['ministry@demo.test', 'Ministry Administrator', 'Applications, guidelines, rate cards']]],
  ['state', [
    ['state.odisha@demo.test', 'State of Odisha', 'Needs, running creches, grievances'],
    ['state.maharashtra@demo.test', 'State of Maharashtra', 'An agreement waiting to be signed'],
    ['state.jharkhand@demo.test', 'State of Jharkhand', 'First login: set a new password'],
  ]],
  ['ngo', [
    ['sahyog@demo.test', 'Sahyog Childcare Trust', 'Tier 2, running creches'],
    ['gramseva@demo.test', 'Gram Seva Society', 'Starter Tier, funding request'],
    ['saksham@demo.test', 'Saksham Early Years Foundation', 'Agreement to sign'],
  ]],
  ['worker', [
    ['9000000001', 'Creche worker, Sahyog', 'Three creches in Keonjhar, in Odia'],
    ['9000000021', 'Creche worker, Gram Seva', 'One creche in Sundargarh, in Odia'],
    ['9000000031', 'Creche worker, Saksham', 'One creche in Nashik, in Marathi'],
  ]],
  ['funder', [
    ['eastern@demo.test', 'Eastern Steel Foundation', 'Funds, pays, follows results'],
    ['coastal@demo.test', 'Coastal Energy Limited', 'Agreement waiting for signatures'],
    ['horizon@demo.test', 'Horizon Infra Foundation', 'Registration not yet sent'],
  ]],
  ['agency', [
    ['verity@demo.test', 'Verity Audit Associates', 'Audits the Keonjhar creches'],
    ['samiksha@demo.test', 'Samiksha and Company', 'A new connection in Nashik'],
    ['eastline@demo.test', 'Eastline Assurance', 'A new connection in Sundargarh'],
  ]],
];

/** pick the user type, then one of its accounts; one click signs in */
function DemoAccounts({ busy, onPick }: { busy: string; onPick: (username: string) => void }) {
  const { tr } = useT();
  const [type, setType] = useState<Role>('ministry');
  const accounts = DEMO.find(([role]) => role === type)![1];
  return (
    <Card>
      <h2 className="text-[15px] font-bold">Demo accounts</h2>
      <p className="mb-4 text-xs text-muted">Choose a user type, then click an account to sign in. All use the demo password <code className="rounded bg-brand-50 px-1">{DEMO_PASSWORD}</code>.</p>
      <fieldset>
        <legend className="mb-2 text-xs font-bold text-ink">1. User type</legend>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {DEMO.map(([role]) => (
            <label key={role} className={cn('flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-bold transition', type === role ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-brand-100 text-ink hover:border-brand-400')}>
              <input type="radio" name="demo-type" className="h-4 w-4 shrink-0 accent-brand-600" checked={type === role} onChange={() => setType(role)} />
              {tr(ROLE_NAME[role])}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-5">
        <div className="mb-2 text-xs font-bold text-ink">2. Account</div>
        <div className="space-y-2">
          {accounts.map(([user, name, hint]) => (
            <button key={user} onClick={() => onPick(user)} disabled={!!busy} className="flex w-full items-center justify-between gap-3 rounded-xl border border-brand-100 px-3 py-2.5 text-left transition hover:border-brand-400 hover:bg-brand-50 disabled:opacity-60">
              <span className="min-w-0">
                <span className="block text-sm font-bold text-ink">{name}</span>
                <span className="block text-[11px] text-muted">{hint}</span>
              </span>
              <span className="shrink-0 text-xs font-bold text-brand-700">{busy === user ? 'Signing in…' : tr('Sign in')}</span>
            </button>
          ))}
        </div>
        {type === 'worker' && <p className="mt-2 text-[11px] text-muted">Each NGO has one creche worker login, used for all its creches.</p>}
        {type === 'ministry' && <p className="mt-2 text-[11px] text-muted">There is one Ministry Administrator account.</p>}
      </div>
    </Card>
  );
}

/** codes and messages are simulated, so a one-time code is shown on screen */
export function useCode() {
  const [code, setCode] = useState('');
  return { code, setCode, note: code ? <Note tone="warn">Demo only: your one-time code is <b>{code}</b> (6 digits, valid 10 minutes). In the live portal it arrives by text and email.</Note> : null };
}

export default function Auth({ mode }: { mode: 'login' | 'signup' | 'forgot' }) {
  return mode === 'login' ? <Login /> : mode === 'signup' ? <SignUp /> : <Forgot />;
}

function Login() {
  const { signIn } = useSession();
  const { tr } = useT();
  const toast = useToast();
  const nav = useNavigate();
  const [f, set] = useState({ username: '', password: '' });
  const [busy, setBusy] = useState('');
  const go = async (username: string, password: string) => {
    setBusy(username);
    try { await signIn(username, password); nav('/'); } catch (e) { toast((e as Error).message, 'error'); }
    setBusy('');
  };
  return (
    <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
      <Card>
        <h1 className="mb-4 text-xl font-extrabold">{tr('Sign in')}</h1>
        <form className="space-y-3" onSubmit={(e: FormEvent) => { e.preventDefault(); void go(f.username, f.password); }}>
          <FieldInput f={{ key: 'u', label: 'Username', type: 'text', hint: 'Email, or the mobile number for the creche worker' }} value={f.username} onChange={(v) => set({ ...f, username: String(v) })} />
          <FieldInput f={{ key: 'p', label: 'Password', type: 'password' }} value={f.password} onChange={(v) => set({ ...f, password: String(v) })} />
          <Button type="submit" className="w-full" loading={busy === f.username && !!busy}>{tr('Sign in')}</Button>
        </form>
        <div className="mt-4 flex justify-between text-xs font-bold text-brand-700">
          <Link to="/forgot">Forgot password</Link>
          <Link to="/signup">{tr('Sign up')} (NGO, funder, agency)</Link>
        </div>
        <p className="mt-3 text-[11px] text-muted">An account is locked for 30 minutes after 5 failed attempts. A session ends after 20 minutes without activity.</p>
      </Card>
      <DemoAccounts busy={busy} onPick={(user) => void go(user, DEMO_PASSWORD)} />
    </div>
  );
}

function SignUp() {
  const { signIn } = useSession();
  const { tr, lang, setLang } = useT();
  const toast = useToast();
  const nav = useNavigate();
  const { code, setCode, note } = useCode();
  const [f, set] = useState<FormData>({ language: lang, type: '', name: '', mobile: '', email: '', code: '', password: '', accept: false });
  const field = (spec: UiField) => <FieldInput f={spec} value={f[spec.key]} onChange={(v) => { set({ ...f, [spec.key]: v }); if (spec.key === 'language') setLang(v as typeof lang); }} />;
  const call = async (fn: () => Promise<void>) => { try { await fn(); } catch (e) { toast((e as Error).message, 'error'); } };
  return (
    <div className="mx-auto max-w-xl">
      <PageHeader eyebrow="New user registration" title="Open an account" sub="NGOs, CSR funders and audit agencies verify mobile number and email by one-time code, accept the platform terms and open an account. States have logins by default." />
      <Card>
        <form className="space-y-4" onSubmit={(e: FormEvent) => { e.preventDefault(); void call(async () => { await api.act(null, 'account.open', f); await signIn(String(f.email), String(f.password)); toast('Account opened'); nav('/registration'); }); }}>
          {field({ key: 'language', label: 'Language', type: 'select', required: true, options: LANGUAGES.map((l) => [l.code, l.label]) })}
          {field({ key: 'type', label: 'User type', type: 'select', required: true, options: [['ngo', 'NGO'], ['funder', 'CSR Funder'], ['agency', 'Audit Agency']] })}
          {field({ key: 'name', label: 'Organisation name', type: 'text' })}
          {field({ key: 'mobile', label: 'Mobile number', type: 'text', required: true })}
          {field({ key: 'email', label: 'Email', type: 'text', required: true, hint: 'This becomes your username' })}
          <Button variant="ghost" onClick={() => void call(async () => { const r = await api.act<{ code: string }>(null, 'otp.send', f); setCode(r.code); })}>{tr('Send one-time code')}</Button>
          {note}
          {field({ key: 'code', label: 'One-time code', type: 'text', required: true })}
          {field({ key: 'password', label: 'Password', type: 'password', required: true, hint: 'At least 10 characters with upper case, lower case, a number and a special character. Use a new demo password.' })}
          {field({ key: 'accept', label: 'I accept the platform terms: true details, data use and sharing (who can see what), penalties and no side deals', type: 'check', required: true })}
          <Button type="submit" className="w-full">Open account</Button>
        </form>
      </Card>
    </div>
  );
}

function Forgot() {
  const toast = useToast();
  const nav = useNavigate();
  const { code, setCode, note } = useCode();
  const [f, set] = useState<FormData>({ username: '', code: '', password: '' });
  const field = (spec: UiField) => <FieldInput f={spec} value={f[spec.key]} onChange={(v) => set({ ...f, [spec.key]: v })} />;
  const call = async (fn: () => Promise<void>) => { try { await fn(); } catch (e) { toast((e as Error).message, 'error'); } };
  return (
    <div className="mx-auto max-w-md">
      <PageHeader title="Forgot password" sub="A one-time code goes to your registered email or mobile. Then set a new password." />
      <Card>
        <form className="space-y-4" onSubmit={(e: FormEvent) => { e.preventDefault(); void call(async () => { await api.act(null, 'password.reset', f); toast('Password changed. Sign in.'); nav('/login'); }); }}>
          {field({ key: 'username', label: 'Username', type: 'text', required: true })}
          <Button variant="ghost" onClick={() => void call(async () => { const r = await api.act<{ code: string }>(null, 'password.forgot', f); setCode(r.code); })}>Send one-time code</Button>
          {note}
          {field({ key: 'code', label: 'One-time code', type: 'text', required: true })}
          {field({ key: 'password', label: 'New password', type: 'password', required: true })}
          <Button type="submit" className="w-full">Set password</Button>
        </form>
      </Card>
    </div>
  );
}

/** a temporary password forces a reset before any other access */
export function FirstPassword() {
  const { act, signOut } = useSession();
  const [p, set] = useState({ a: '', b: '' });
  const toast = useToast();
  return (
    <div className="mx-auto max-w-md">
      <PageHeader title="Set your own password" sub="You signed in with a temporary password. Set a new one to continue." />
      <Card>
        <form className="space-y-4" onSubmit={(e: FormEvent) => { e.preventDefault(); if (p.a !== p.b) return toast('The two passwords do not match', 'error'); void act('password.change', { password: p.a }, 'Password set'); }}>
          <FieldInput f={{ key: 'a', label: 'New password', type: 'password', required: true, hint: 'At least 10 characters with upper case, lower case, a number and a special character; not one of the last 3.' }} value={p.a} onChange={(v) => set({ ...p, a: String(v) })} />
          <FieldInput f={{ key: 'b', label: 'New password again', type: 'password', required: true }} value={p.b} onChange={(v) => set({ ...p, b: String(v) })} />
          <Button type="submit" className="w-full">Set password</Button>
          <Button variant="ghost" className="w-full" onClick={() => signOut()}>Sign out</Button>
        </form>
      </Card>
    </div>
  );
}
