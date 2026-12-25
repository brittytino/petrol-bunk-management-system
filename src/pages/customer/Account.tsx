import { useState } from 'react';
import { api, useAction, useApi } from '@/lib/api';
import { day, money, phone } from '@/lib/format';
import type { CreditAccount, LedgerEntry, User } from '@/lib/types';
import { Button, Card, Empty, Field, Form, Input, PageHeader } from '@/ui';
import { PasswordForm } from '../public/Auth';

export function ProfileCards({ user }: { user: User }) {
  const [form, setForm] = useState({ name: user.name, email: user.email ?? '' });
  const save = useAction(() => api.patch('/auth/me', form), { done: 'Details saved' });
  const logout = useAction(() => api.post('/auth/logout'));
  return (
    <>
      <div className="grid items-start gap-4 md:grid-cols-2">
        <Card title="Your details">
          <Form onSubmit={() => save.mutate()}>
            <Field label="Mobile number" hint="Ask at the bunk if you need to change it"><Input value={phone(user.phone)} disabled /></Field>
            <Field label="Name"><Input required maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="Email" optional><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <Button type="submit" busy={save.isPending}>Save details</Button>
          </Form>
        </Card>
        <Card title="Password"><PasswordForm /></Card>
      </div>
      <Button variant="secondary" className="mt-4" busy={logout.isPending} onClick={() => logout.mutate()}>Sign out</Button>
    </>
  );
}

function Khata() {
  const { data } = useApi<(CreditAccount & { entries: LedgerEntry[] }) | null>('/my/khata');
  if (!data) return null;
  return (
    <Card title={`Khata: ${data.name}`} className="mb-4" flush>
      <div className="flex flex-wrap gap-x-10 gap-y-3 border-b border-line p-4">
        <div><p className="text-ink-2">You owe</p><p className="text-3xl leading-tight font-semibold">{money(Math.max(0, data.balance))}</p></div>
        <div><p className="text-ink-2">Credit left</p><p className="text-3xl leading-tight font-semibold">{money(Math.max(0, data.creditLimit - data.balance))}</p></div>
      </div>
      {data.entries.length ? (
        <table className="table"><thead><tr><th>Date</th><th>Details</th><th className="r">Amount</th><th className="r">Balance</th></tr></thead>
          <tbody>{data.entries.map((e) => <tr key={e.id}><td className="whitespace-nowrap">{day(e.businessDate, { day: 'numeric', month: 'short' })}</td><td>{e.kind === 'payment' ? 'Payment, thank you' : e.note}</td><td className="r">{money(e.amount)}</td><td className="r">{money(e.balanceAfter)}</td></tr>)}</tbody></table>
      ) : <Empty title="Nothing on the khata yet" />}
    </Card>
  );
}

export const Account = ({ user }: { user: User }) => <><PageHeader title="Account" />{user.creditAccountId && <Khata />}<ProfileCards user={user} /></>;
