// Restricted details are opened on purpose, and every view is recorded for the party to see.
import { useState } from 'react';
import { ROLE_NAME, showDate } from '../../shared/frs';
import type { BankChange, FormData, Org, RestrictedView } from '../../shared/types';
import { Details } from '../pages/Registration';
import { api } from '../lib/api';
import { useSession } from '../lib/session';
import { useToast } from '../lib/toast';
import { Button, Card, Empty, Facts, Modal, Note, SectionTitle, Table } from './ui';

export function Restricted({ org, label = 'View restricted details' }: { org: Org; label?: string }) {
  const { userId, refresh } = useSession();
  const toast = useToast();
  const [seen, setSeen] = useState<{ form: FormData; bankChange?: BankChange } | null>(null);
  const show = async () => {
    try { setSeen(await api.act<{ form: FormData; bankChange?: BankChange }>(userId, 'view.open', { orgId: org.id })); void refresh(); } catch (e) { toast((e as Error).message, 'error'); }
  };
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => void show()}>{label}</Button>
      <Modal open={!!seen} onClose={() => setSeen(null)} title={org.name} wide>
        {seen && (
          <div className="max-h-[70vh] space-y-4 overflow-y-auto">
            <Note>This view is recorded. {org.name} can see who looked.</Note>
            {seen.bankChange && <Card><SectionTitle title="New bank account asked for" /><Facts items={[['Account name', seen.bankChange.bankName], ['Account number', seen.bankChange.account], ['IFSC', seen.bankChange.ifsc], ['Cancelled cheque', seen.bankChange.cheque], ['Status', seen.bankChange.status], ['Note', seen.bankChange.comments]]} /></Card>}
            <Details o={{ ...org, form: seen.form }} />
          </div>
        )}
      </Modal>
    </>
  );
}

export function WhoLooked({ views, title = 'Who looked at your details' }: { views: RestrictedView[]; title?: string }) {
  const { orgName } = useSession();
  return (
    <Card>
      <SectionTitle title={title} sub="Every view of restricted data by someone else is recorded." />
      {views.length ? <Table head={['Date', 'Who', 'Role', 'What', 'Whose']} rows={views.map((v) => [showDate(v.on), v.by, ROLE_NAME[v.role], v.what, v.orgIds.map(orgName).join(', ')])} /> : <Empty title="No view recorded yet" />}
    </Card>
  );
}
