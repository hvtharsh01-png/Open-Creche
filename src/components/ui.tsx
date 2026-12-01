import { useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import HighchartsReactModule from 'highcharts-react-official';
import { Loader2, X } from 'lucide-react';
import { Highcharts } from '../lib/charts';
import { useT } from '../lib/i18n';

// the package is CommonJS; depending on the bundler the default import is either the component or the module object
const HighchartsReact = ((HighchartsReactModule as unknown as { default?: typeof HighchartsReactModule }).default ?? HighchartsReactModule);

export const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export function Card({ children, className, id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <motion.div
      id={id}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className={cn('rounded-2xl border border-brand-100 bg-white p-5 shadow-[0_1px_0_rgba(20,48,107,0.04),0_8px_24px_-12px_rgba(20,48,107,0.16)]', className)}
    >
      {children}
    </motion.div>
  );
}

export function SectionTitle({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3 className="text-[15px] font-bold text-ink">{title}</h3>
        {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function PageHeader({ eyebrow, title, sub, right }: { eyebrow?: string; title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        {eyebrow && <div className="mb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-blush-600">{eyebrow}</div>}
        <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">{title}</h1>
        {sub && <p className="mt-1 max-w-3xl text-sm text-muted">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function Chart({ options, height = 260 }: { options: Highcharts.Options; height?: number }) {
  return <HighchartsReact highcharts={Highcharts} options={{ ...options, chart: { ...options.chart, height } }} containerProps={{ style: { width: '100%' } }} />;
}

export type Tone = 'brand' | 'blush' | 'neutral' | 'ink' | 'ok' | 'warn' | 'bad';
export function Pill({ children, tone = 'brand', className }: { children: ReactNode; tone?: Tone; className?: string }) {
  const tones: Record<Tone, string> = {
    brand: 'bg-brand-100 text-brand-800', blush: 'bg-blush-100 text-blush-700', neutral: 'bg-slate-100 text-slate-600', ink: 'bg-ink text-white',
    ok: 'bg-emerald-50 text-emerald-700', warn: 'bg-amber-50 text-amber-700', bad: 'bg-red-50 text-red-700',
  };
  return <span className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold', tones[tone], className)}>{children}</span>;
}

const OK = ['Approved', 'Active', 'Accepted', 'Received', 'Matched', 'Passed', 'Completed', 'Running', 'Filled', 'Funded', 'Done', 'Strong', 'Signed', 'Entered'];
const BAD = ['Banned', 'Removed', 'Rejected', 'Late', 'Disputed', 'At risk', 'Missing', 'Paused', 'Expired', 'Declined'];
const WARN = ['Sent Back', 'On hold', 'Being checked', 'Chosen', 'Marked paid', 'Issued', 'Appealed', 'Returned', 'Partly filled', 'Partly funded', 'Pending'];
/** one badge for every status value in the FRS */
export function Status({ value }: { value: string }) {
  const { tr } = useT();
  return <Pill tone={OK.includes(value) ? 'ok' : BAD.includes(value) ? 'bad' : WARN.includes(value) ? 'warn' : 'brand'}>{tr(value)}</Pill>;
}

export function Table({ head, rows, empty = 'Nothing here yet' }: { head: string[]; rows: ReactNode[][]; empty?: string }) {
  const { tr } = useT();
  if (!rows.length) return <Empty title={tr(empty)} />;
  return (
    <div className="scroll-thin overflow-x-auto">
      <table className="w-full min-w-[480px] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-brand-100 text-[11px] uppercase tracking-wide text-muted">
            {head.map((h) => <th key={h} className="px-2 py-2 font-bold">{tr(h)}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-brand-50 align-top last:border-0">
              {r.map((c, j) => <td key={j} className={cn('px-2 py-2.5', j === 0 && 'font-semibold text-ink')}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Facts({ items }: { items: [string, ReactNode][] }) {
  const { tr } = useT();
  return (
    <dl className="grid gap-x-5 gap-y-2 text-sm sm:grid-cols-2">
      {items.filter(([, v]) => v !== undefined && v !== '' && v !== null).map(([k, v], i) => (
        <div key={`${k}-${i}`}>
          <dt className="text-[11px] font-bold uppercase tracking-wide text-muted">{tr(k)}</dt>
          <dd className="font-medium text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Segmented<T extends string>({ options, value, onChange, id, size = 'md' }: { options: { value: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; id: string; size?: 'sm' | 'md' }) {
  return (
    <div className="scroll-thin inline-flex max-w-full overflow-x-auto rounded-full bg-brand-100/70 p-1">
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)} aria-pressed={value === o.value}
          className={cn('relative shrink-0 whitespace-nowrap rounded-full font-semibold transition-colors', size === 'md' ? 'px-4 py-2 text-sm' : 'px-3 py-1.5 text-xs', value === o.value ? 'text-white' : 'text-brand-800 hover:text-brand-600')}>
          {value === o.value && <motion.span layoutId={`seg-${id}`} className="absolute inset-0 rounded-full bg-brand-gradient shadow-md" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
          <span className="relative z-10 flex items-center gap-1.5">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

export function ScoreRing({ score, size = 52 }: { score: number; size?: number }) {
  const r = (size - 8) / 2;
  const color = score >= 70 ? '#2f6fdb' : score >= 50 ? '#e5408a' : '#b7c3de';
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`Score ${score} out of 100`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e3ecff" strokeWidth={5} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={5} strokeLinecap="round" strokeDasharray={2 * Math.PI * r} strokeDashoffset={2 * Math.PI * r * (1 - score / 100)} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-[13px] font-extrabold text-ink">{score}</div>
    </div>
  );
}

export function ProgressBar({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-brand-100" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-brand-gradient" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Button({ variant = 'primary', size = 'md', loading, icon, children, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'pink' | 'ghost' | 'dark' | 'danger'; size?: 'sm' | 'md'; loading?: boolean; icon?: ReactNode }) {
  const v = {
    primary: 'bg-brand-gradient text-white shadow-md shadow-brand-600/25 hover:brightness-110',
    pink: 'bg-blush-600 text-white shadow-md shadow-blush-600/25 hover:bg-blush-700',
    ghost: 'border border-brand-200 bg-white text-brand-800 hover:border-brand-400 hover:bg-brand-50',
    dark: 'bg-ink text-white hover:bg-brand-900',
    danger: 'border border-red-200 bg-white text-bad hover:bg-red-50',
  }[variant];
  return (
    <button type="button" {...rest} disabled={rest.disabled || loading}
      className={cn('inline-flex items-center justify-center gap-2 rounded-full font-bold transition disabled:cursor-not-allowed disabled:opacity-50', size === 'md' ? 'px-5 py-2.5 text-sm' : 'px-3.5 py-1.5 text-xs', v, className)}>
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}
      {children}
    </button>
  );
}

const fieldCls = 'w-full rounded-xl border border-brand-200 bg-white px-3 py-2.5 text-sm font-medium text-ink placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200';

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-bold text-ink">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-muted">{hint}</span>}
      {error && <span className="mt-1 block text-[11px] font-semibold text-bad">{error}</span>}
    </label>
  );
}
export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cn(fieldCls, p.className)} />;
export const Select = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cn(fieldCls, 'pr-8', p.className)} />;
export const Area = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea rows={3} {...p} className={cn(fieldCls, p.className)} />;

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[2000] grid place-items-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-brand-950/50 backdrop-blur-sm" onClick={onClose} />
          <motion.div role="dialog" aria-modal="true" aria-label={title} initial={{ y: 24, scale: 0.97 }} animate={{ y: 0, scale: 1 }} exit={{ y: 12, scale: 0.98 }}
            className={cn('scroll-thin relative max-h-[90vh] w-full overflow-y-auto rounded-3xl bg-white p-6 text-left shadow-2xl', wide ? 'max-w-2xl' : 'max-w-md')}>
            <div className="mb-4 flex items-start justify-between gap-3">
              <h2 className="text-lg font-extrabold text-ink">{title}</h2>
              <button type="button" onClick={onClose} aria-label="Close dialog" className="rounded-full p-1.5 text-muted hover:bg-brand-50"><X className="h-5 w-5" /></button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Empty({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="grid place-items-center rounded-2xl border border-dashed border-brand-200 bg-brand-50/50 px-6 py-8 text-center">
      <div className="text-sm font-bold text-ink">{title}</div>
      {sub && <div className="mt-1 max-w-sm text-xs text-muted">{sub}</div>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function Loading() {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm font-semibold text-muted" role="status">
      <Loader2 className="h-4 w-4 animate-spin" /> Loading…
    </div>
  );
}

export function Note({ children, tone = 'brand' }: { children: ReactNode; tone?: 'brand' | 'warn' }) {
  return <div className={cn('rounded-xl border px-3 py-2 text-xs', tone === 'warn' ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-brand-100 bg-brand-50 text-brand-900')}>{children}</div>;
}
