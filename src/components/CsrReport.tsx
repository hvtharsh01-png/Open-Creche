// The funder's report builder: pick measures and the period, then download a file for CSR filing.
import { useState } from 'react';
import { CHILDREN_PER_CRECHE, typeName } from '../../shared/frs';
import type { Connection } from '../../shared/types';
import { saveFile, toCsv } from '../lib/download';
import { useSession } from '../lib/session';
import { Button, Card, Empty, SectionTitle, Select, Table } from './ui';

type Period = 'Monthly' | 'Quarterly' | 'Whole financial year';
/** April to March */
const yearOf = (date: string) => { const [y, m] = date.split('-').map(Number); const a = m >= 4 ? y : y - 1; return `${a}-${String(a + 1).slice(2)}`; };
const periodOf = (date: string, p: Period) => {
  const m = Number(date.slice(5, 7));
  return p === 'Monthly' ? date.slice(0, 7) : p === 'Quarterly' ? `${yearOf(date)} Q${Math.floor(((m + 8) % 12) / 3) + 1}` : yearOf(date);
};

export function CsrReport() {
  const { data, org, orgName } = useSession();
  const [period, setPeriod] = useState<Period>('Quarterly');
  const [picked, setPicked] = useState(['Money paid', 'Children enrolled', 'Attendance']);
  const in_ = (date: string | undefined, p: string) => !!date && periodOf(date, period) === p;
  const MEASURES: Record<string, (c: Connection, p: string) => string | number> = {
    'Money paid': (c, p) => c.payments.filter((x) => in_(x.paidOn, p)).reduce((s, x) => s + (x.paidAmount ?? 0), 0),
    'Bank references': (c, p) => c.payments.filter((x) => in_(x.paidOn, p)).map((x) => x.bankRef).join(' '),
    'Children enrolled': (c) => c.crecheList.reduce((s, k) => s + k.enrolled, 0),
    'Children planned': (c) => c.creches * CHILDREN_PER_CRECHE,
    'Attendance': (c, p) => { const d = c.daily.filter((x) => in_(x.date, p)); return d.length ? Math.round(d.reduce((s, x) => s + x.present, 0) / d.length) : ''; },
    'Meals served': (c, p) => c.daily.filter((x) => in_(x.date, p)).reduce((s, x) => s + x.meals, 0),
    'Audit results': (c, p) => c.audits.filter((x) => in_(x.on, p)).map((x) => `${x.quarter}: ${x.status}`).join('; '),
    'Growth results': (c) => c.growth.map((g) => `${g.indicator} ${g.period}: ${g.value}`).join('; '),
    'Impact report': (c) => (c.finalReport?.impact ?? []).map((r) => `${r.indicator}: ${r.start}, ${r.middle}, ${r.end}`).join('; '),
  };
  const connections = data!.connections.filter((c) => c.signedOn);
  const rows = connections.flatMap((c) => {
    const dates = [...c.payments.map((x) => x.paidOn), ...c.daily.map((x) => x.date), ...c.audits.map((x) => x.on)].filter((d): d is string => !!d);
    return [...new Set(dates.map((d) => periodOf(d, period)))].sort().map((p) => ({ c, p }));
  });
  const head = ['Period', 'Connection number', 'Implementing agency', 'CSR registration number', 'State', 'District', 'CSR project', ...picked];
  const body = rows.map(({ c, p }) => [p, c.number, orgName(c.ngoId), String(org(c.ngoId)?.form.csr1 ?? ''), c.state, data!.needs.find((n) => n.id === c.needId)?.district ?? '', `${c.creches} ${typeName(c.type)} creche(s)`, ...picked.map((m) => MEASURES[m](c, p))]);
  return (
    <Card>
      <SectionTitle title="Report builder and CSR download" sub="Pick the measures and how often. Money counts only where the connection number was quoted on the payment. Check the file against the format your company files." />
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Select aria-label="How often" className="!w-auto" value={period} onChange={(e) => setPeriod(e.target.value as Period)}>{(['Monthly', 'Quarterly', 'Whole financial year'] as const).map((p) => <option key={p}>{p}</option>)}</Select>
        {Object.keys(MEASURES).map((m) => <label key={m} className="flex items-center gap-1.5 text-xs font-bold"><input type="checkbox" checked={picked.includes(m)} onChange={() => setPicked(picked.includes(m) ? picked.filter((x) => x !== m) : [...picked, m])} /> {m}</label>)}
        <Button size="sm" disabled={!body.length} onClick={() => saveFile('open-creche-csr-report.csv', toCsv([head, ...body]), 'text/csv')}>Download CSV</Button>
      </div>
      {body.length ? <Table head={head} rows={body} /> : <Empty title="Nothing to report yet" />}
    </Card>
  );
}
