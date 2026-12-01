// One field renderer for every form, and a button that opens a small form and runs an action.
import { useState, type FormEvent, type ReactNode } from 'react';
import { Paperclip } from 'lucide-react';
import type { Field as Spec, Section } from '../../shared/frs';
import { visible, canDo } from '../../shared/frs';
import type { FormData } from '../../shared/types';
import { useSession } from '../lib/session';
import { useT } from '../lib/i18n';
import { Area, Button, Field, Input, Modal, Note, Select, cn } from './ui';

export interface UiField extends Omit<Spec, 'options' | 'type'> {
  type: Spec['type'] | 'password';
  options?: (string | [string, string])[];
}

export function FieldInput({ f, value, onChange, error }: { f: UiField; value: FormData[string]; onChange: (v: FormData[string]) => void; error?: string }) {
  const { tr } = useT();
  const [fileError, setFileError] = useState('');
  const label = `${tr(f.label)}${f.required ? ' *' : ''}`;
  const opts = (f.options ?? []).map((o) => (Array.isArray(o) ? o : ([o, o] as [string, string])));
  if (f.type === 'check') {
    return (
      <label className="flex items-start gap-2 text-sm font-medium text-ink">
        <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-brand-600" checked={!!value} onChange={(e) => onChange(e.target.checked)} />
        <span>{label}{error && <span className="block text-[11px] font-semibold text-bad">{error}</span>}</span>
      </label>
    );
  }
  if (f.type === 'multi') {
    const picked = Array.isArray(value) ? value : [];
    return (
      <fieldset>
        <legend className="mb-1 text-xs font-bold text-ink">{label}</legend>
        <div className="flex flex-wrap gap-1.5">
          {opts.map(([v, l]) => (
            <button type="button" key={v} aria-pressed={picked.includes(v)} onClick={() => onChange(picked.includes(v) ? picked.filter((x) => x !== v) : [...picked, v])}
              className={cn('rounded-full border px-3 py-1.5 text-xs font-semibold', picked.includes(v) ? 'border-brand-600 bg-brand-600 text-white' : 'border-brand-200 bg-white text-brand-800')}>{tr(l)}</button>
          ))}
        </div>
        {error && <span className="mt-1 block text-[11px] font-semibold text-bad">{error}</span>}
      </fieldset>
    );
  }
  if (f.type === 'file') {
    return (
      <div>
        <div className="mb-1 text-xs font-bold text-ink">{label}</div>
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-brand-200 px-3 py-2 text-xs">
          <Paperclip className="h-4 w-4 text-muted" />
          <span className="min-w-0 flex-1 truncate font-semibold text-ink">{value ? String(value) : tr('No file chosen')}</span>
          <label className="cursor-pointer rounded-full border border-brand-200 px-3 py-1 font-bold text-brand-800 hover:bg-brand-50">
            {tr('Choose')}
            <input type="file" accept=".pdf,.jpg,.jpeg,.png" className="sr-only" onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) return setFileError('PDF, JPG or PNG only');
              if (file.size > 5 * 1024 * 1024) return setFileError('Up to 5 MB');
              setFileError('');
              onChange(file.name);
            }} />
          </label>
          <button type="button" className="font-bold text-blush-600" onClick={() => onChange(`sample-${f.key}.pdf`)}>{tr('Use sample')}</button>
        </div>
        <span className="mt-1 block text-[11px] text-muted">{tr('PDF, JPG or PNG, up to 5 MB. Only the file name is kept in this demo.')}</span>
        {(fileError || error) && <span className="block text-[11px] font-semibold text-bad">{fileError || error}</span>}
      </div>
    );
  }
  return (
    <Field label={label} hint={f.hint ? tr(f.hint) : undefined} error={error}>
      {f.type === 'select' ? (
        <Select value={String(value ?? '')} onChange={(e) => onChange(e.target.value)}>
          <option value="">{tr('Choose')}…</option>
          {opts.map(([v, l]) => <option key={v} value={v}>{tr(l)}</option>)}
        </Select>
      ) : f.type === 'area' ? (
        <Area value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <Input type={f.type} autoComplete={f.type === 'password' ? 'new-password' : 'off'} value={String(value ?? '')} onChange={(e) => onChange(f.type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value)} />
      )}
    </Field>
  );
}

export function Sections({ sections, data, set, errors = {} }: { sections: Section[]; data: FormData; set: (d: FormData) => void; errors?: Record<string, string> }) {
  const { tr } = useT();
  return (
    <div className="space-y-5">
      {sections.map((s) => (
        <section key={s.title} className="rounded-2xl border border-brand-100 bg-white p-5">
          <h3 className="mb-3 text-[15px] font-bold text-ink">{tr(s.title)}</h3>
          <div className="grid gap-4 md:grid-cols-2">
            {s.fields.filter((f) => visible(f, data)).map((f) => (
              <div key={f.key} className={cn((f.type === 'area' || f.type === 'multi' || f.type === 'check') && 'md:col-span-2')}>
                <FieldInput f={f} value={data[f.key]} error={errors[f.key]} onChange={(v) => set({ ...data, [f.key]: v })} />
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/** A button for one action. With fields it opens a form first; `fixed` is always sent along. */
export function Act({ label, action, fields = [], fixed = {}, initial = {}, done, title, note, variant = 'primary', size = 'sm', disabled, onDone, icon }: {
  label: string; action: string; fields?: UiField[]; fixed?: Record<string, unknown>; initial?: FormData; done?: string; title?: string; note?: ReactNode;
  variant?: 'primary' | 'pink' | 'ghost' | 'dark' | 'danger'; size?: 'sm' | 'md'; disabled?: boolean; onDone?: (out: Record<string, unknown>) => void; icon?: ReactNode;
}) {
  const { act, data: session } = useSession();
  const { tr } = useT();
  const [open, setOpen] = useState(false);
  const [data, set] = useState<FormData>(initial);
  const [busy, setBusy] = useState(false);
  const submit = async (payload: Record<string, unknown>) => {
    setBusy(true);
    const out = await act(action, payload, done ? tr(done) : tr('Saved'));
    setBusy(false);
    if (out) { setOpen(false); set(initial); onDone?.(out); }
  };
  // a user added by an organisation sees only the buttons their access allows
  if (!canDo(session?.me?.permission, action)) return null;
  return (
    <>
      <Button variant={variant} size={size} disabled={disabled} loading={busy && !open} icon={icon} onClick={() => (fields.length || note ? (set(initial), setOpen(true)) : void submit(fixed))}>{tr(label)}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={tr(title ?? label)} wide={fields.length > 4}>
        <form className="space-y-4" onSubmit={(e: FormEvent) => { e.preventDefault(); void submit({ ...fixed, ...data }); }}>
          {note && <Note>{note}</Note>}
          {fields.filter((f) => !f.when || f.when(data)).map((f) => <FieldInput key={f.key} f={f} value={data[f.key]} onChange={(v) => set((d) => ({ ...d, [f.key]: v }))} />)}
          <Button type="submit" size="md" loading={busy} className="w-full">{tr(label)}</Button>
        </form>
      </Modal>
    </>
  );
}
