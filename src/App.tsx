import { useEffect } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Baby, BarChart3, Bell, Briefcase, ClipboardList, Compass, Home as HomeIcon, Landmark, LogOut, MessageSquareWarning, Search, UserRound } from 'lucide-react';
import { LANGUAGES, ROLE_NAME, showDate } from '../shared/frs';
import type { LangCode, Role } from '../shared/types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PartnerLogos } from './components/PartnerLogos';
import { Loading, cn } from './components/ui';
import { useT } from './lib/i18n';
import { useSession } from './lib/session';
import Auth, { FirstPassword } from './pages/Auth';
import Connections, { ConnectionPage } from './pages/Connections';
import Daily from './pages/Daily';
import Dashboard, { Notices } from './pages/Dashboard';
import Grievances from './pages/Grievances';
import Matching from './pages/Match';
import Ministry from './pages/Ministry';
import Needs, { NeedPage } from './pages/Needs';
import Public, { PublicGrievance } from './pages/Public';
import { Onboarding, Profile, Registration } from './pages/Registration';
import Scores from './pages/Scores';

const NAV: { to: string; label: string; icon: typeof HomeIcon; roles: Role[] }[] = [
  { to: '/', label: 'Dashboard', icon: HomeIcon, roles: ['ministry', 'state', 'ngo', 'worker', 'funder', 'agency'] },
  { to: '/needs', label: 'Needs', icon: Compass, roles: ['ministry', 'state', 'ngo', 'funder', 'agency'] },
  { to: '/match', label: 'Matching', icon: Search, roles: ['ngo', 'funder'] },
  { to: '/connections', label: 'Connections', icon: Briefcase, roles: ['ministry', 'state', 'ngo', 'funder', 'agency'] },
  { to: '/daily', label: 'Daily record', icon: ClipboardList, roles: ['worker'] },
  { to: '/grievances', label: 'Grievances', icon: MessageSquareWarning, roles: ['ministry', 'state', 'ngo', 'worker', 'funder', 'agency'] },
  { to: '/scores', label: 'Tiers and scores', icon: BarChart3, roles: ['ministry', 'state', 'ngo', 'funder'] },
  { to: '/ministry', label: 'Ministry', icon: Landmark, roles: ['ministry'] },
];

function Logo() {
  return (
    <Link to="/" className="flex items-center gap-3" aria-label="Open Creche Network">
      <div className="grid h-10 w-10 place-items-center rounded-xl bg-brand-gradient text-white shadow-lg shadow-brand-600/30"><Baby className="h-5 w-5" strokeWidth={2.4} /></div>
      <div className="hidden leading-tight sm:block">
        <div className="text-[15px] font-extrabold tracking-tight text-ink">Open <span className="text-gradient">Creche</span> Network</div>
        <div className="text-[11px] font-medium text-muted">Childcare, funded and checked in one place</div>
      </div>
    </Link>
  );
}

function Language() {
  const { lang, setLang } = useT();
  const { data, act } = useSession();
  return (
    <select aria-label="Language" value={lang} onChange={(e) => { const l = e.target.value as LangCode; setLang(l); if (data?.me) void act('language.set', { language: l }, 'Language saved'); }}
      className="rounded-full border border-brand-200 bg-white px-2.5 py-1.5 text-xs font-bold text-brand-800">
      {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
    </select>
  );
}

function Header() {
  const { data, signOut } = useSession();
  const { tr } = useT();
  const nav = useNavigate();
  const me = data?.me;
  const unread = data?.notices.filter((n) => !n.read).length ?? 0;
  return (
    <header className="sticky top-0 z-[1000] border-b border-brand-100 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1300px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Logo />
        <div className="flex items-center gap-2">
          <Language />
          {me ? (
            <>
              <Link to="/notifications" aria-label={`${tr('Notifications')}: ${unread}`} className="relative grid h-9 w-9 place-items-center rounded-full border border-brand-200 bg-white text-brand-800">
                <Bell className="h-4 w-4" />
                {unread > 0 && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-blush-600 px-1 text-center text-[10px] font-bold leading-5 text-white">{unread}</span>}
              </Link>
              <Link to="/profile" className="flex items-center gap-2 rounded-full border border-brand-200 bg-white py-1 pl-1 pr-3">
                <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-100 text-brand-800"><UserRound className="h-4 w-4" /></span>
                <span className="hidden max-w-[170px] leading-tight md:block">
                  <span className="block truncate text-xs font-extrabold">{me.name}</span>
                  <span className="block text-[10px] font-semibold text-muted">{tr(ROLE_NAME[me.role])}{me.permission ? ` · ${me.permission}` : ''}</span>
                </span>
              </Link>
              <button onClick={() => { signOut(); nav('/'); }} aria-label={tr('Sign out')} className="grid h-9 w-9 place-items-center rounded-full border border-brand-200 bg-white text-muted hover:text-bad"><LogOut className="h-4 w-4" /></button>
            </>
          ) : (
            <>
              <Link to="/grievance" className="hidden rounded-full px-3 py-2 text-xs font-bold text-brand-800 hover:bg-brand-50 sm:block">{tr('Public grievance page')}</Link>
              <Link to="/login" className="rounded-full bg-brand-gradient px-4 py-2 text-xs font-bold text-white">{tr('Sign in')}</Link>
            </>
          )}
        </div>
      </div>
      {me && (
        <nav className="scroll-thin mx-auto flex max-w-[1300px] gap-1 overflow-x-auto px-4 pb-2 sm:px-6" aria-label="Main">
          {NAV.filter((n) => n.roles.includes(me.role)).map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => cn('flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold', isActive ? 'bg-brand-gradient text-white' : 'text-brand-800 hover:bg-brand-50')}>
              <Icon className="h-4 w-4" /> {tr(label)}
            </NavLink>
          ))}
        </nav>
      )}
    </header>
  );
}

export default function App() {
  const location = useLocation();
  const { data, refresh, userId } = useSession();
  useT(); // re-render every screen when the language changes
  useEffect(() => {
    window.scrollTo({ top: 0 });
    if (userId) void refresh();
  }, [location.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  const me = data?.me ?? null;
  const open = ['/', '/login', '/signup', '/forgot', '/grievance'].includes(location.pathname);

  return (
    <div className="flex min-h-screen flex-col bg-[radial-gradient(1100px_480px_at_85%_-10%,#dfeaff_0%,transparent_60%),radial-gradient(900px_420px_at_0%_0%,#fde6f0_0%,transparent_55%)]">
      <Header />
      <main id="main" className="mx-auto w-full max-w-[1300px] flex-1 px-4 pb-12 pt-6 sm:px-6">
        <ErrorBoundary resetKey={location.pathname}>
          {!data ? <Loading />
            : me?.mustReset ? <FirstPassword />
            : !me && !open ? <Navigate to="/login" replace />
            : (
              <Routes>
                <Route path="/" element={me ? <Dashboard /> : <Public />} />
                <Route path="/login" element={me ? <Navigate to="/" replace /> : <Auth mode="login" />} />
                <Route path="/signup" element={me ? <Navigate to="/" replace /> : <Auth mode="signup" />} />
                <Route path="/forgot" element={me ? <Navigate to="/" replace /> : <Auth mode="forgot" />} />
                <Route path="/grievance" element={<PublicGrievance />} />
                <Route path="/registration" element={<Registration />} />
                <Route path="/onboarding" element={<Onboarding />} />
                <Route path="/profile" element={<Profile />} />
                <Route path="/notifications" element={<Notices />} />
                <Route path="/needs" element={<Needs />} />
                <Route path="/needs/:id" element={<NeedPage />} />
                <Route path="/match" element={<Matching />} />
                <Route path="/connections" element={<Connections />} />
                <Route path="/connections/:id" element={<ConnectionPage />} />
                <Route path="/daily" element={<Daily />} />
                <Route path="/grievances" element={<Grievances />} />
                <Route path="/scores" element={<Scores />} />
                <Route path="/ministry" element={me?.role === 'ministry' ? <Ministry /> : <Navigate to="/" replace />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            )}
        </ErrorBoundary>
      </main>
      <footer className="border-t border-brand-100 bg-white/60 py-4">
        <div className="mx-auto flex max-w-[1300px] flex-col items-center gap-2 px-4 text-center text-xs text-muted sm:px-6">
          <PartnerLogos variant="plain" className="flex flex-col items-center" />
          <p>Concept prototype · made-up data · one-time codes, signatures, file checks, emails and texts are simulated · do not enter real personal details{data ? ` · Demo date ${showDate(data.today)}` : ''}</p>
        </div>
      </footer>
    </div>
  );
}
