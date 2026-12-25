import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, useAction, useApi } from '@/lib/api';
import { day, dayKey, money, phone, reg, shiftDay, whatsappLink } from '@/lib/format';
import type { Counter, CreditAccount, CreditDetail, Shift, Shop } from '@/lib/types';
import { Badge, Button, Card, Checkbox, Choices, DateRange, Dialog, Empty, Field, Form, Input, Load, MoneyInput, PageHeader, Select, Stat, Textarea, buttonClass } from '@/ui';

/** Used from a shift (goes against its cash) and from the office. */
export function PaymentForm({ accountId, shiftId, onDone }: { accountId?: number; shiftId?: number; onDone: () => void }) {
  const counter = useApi<Counter>(accountId ? null : '/counter');
  const shifts = useApi<Shift[]>(shiftId ? null : '/shifts/open');
  const [p, setP] = useState({ accountId: accountId ?? 0, amount: null as number | null, payMode: 'cash', reference: '', shiftId: shiftId ?? 0 });
  const save = useAction(() => api.post(`/credit/${p.accountId}/payments`, { amount: p.amount, payMode: p.payMode, reference: p.reference, shiftId: p.shiftId || null }), { done: 'Payment recorded', onDone });
  return (
    <Form onSubmit={() => save.mutate()}>
      {!accountId && <Field label="Khata account"><Select required value={p.accountId || ''} onChange={(e) => setP({ ...p, accountId: Number(e.target.value) })}><option value="">Choose an account</option>{counter.data?.creditAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>}
      <Field label="Amount received"><MoneyInput required value={p.amount} onChange={(amount) => setP({ ...p, amount })} /></Field>
      <Choices legend="Paid by" value={p.payMode} onChange={(payMode) => setP({ ...p, payMode, shiftId: payMode === 'bank' ? 0 : p.shiftId })} columns={shiftId ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4'} options={[{ value: 'cash', label: 'Cash' }, { value: 'upi', label: 'UPI' }, { value: 'card', label: 'Card' }, ...(shiftId ? [] : [{ value: 'bank', label: 'Bank' }])]} />
      {!shiftId && p.payMode !== 'bank' && !!shifts.data?.length && <Field label="Where the money went" hint="Choose a shift if an attendant took it"><Select value={p.shiftId} onChange={(e) => setP({ ...p, shiftId: Number(e.target.value) })}><option value={0}>Office</option>{shifts.data.map((s) => <option key={s.id} value={s.id}>{s.userName}'s shift</option>)}</Select></Field>}
      <Field label="Cheque or reference number" optional><Input maxLength={60} value={p.reference} onChange={(e) => setP({ ...p, reference: e.target.value })} /></Field>
      <Button type="submit" busy={save.isPending}>Record payment</Button>
    </Form>
  );
}

function AccountForm({ account, onDone }: { account?: CreditAccount; onDone: () => void }) {
  const [a, setA] = useState({ name: account?.name ?? '', contactName: account?.contactName ?? '', phone: account?.phone ?? '', gstin: account?.gstin ?? '', address: account?.address ?? '', creditLimit: account?.creditLimit ?? null, active: account?.active ?? true, openingBalance: null as number | null });
  const [vehicles, setVehicles] = useState(account?.vehicles.map(reg).join('\n') ?? '');
  const body = { ...a, openingBalance: a.openingBalance ?? 0, vehicles: vehicles.split(/[\n,]/).map((v) => v.trim()).filter(Boolean) };
  const save = useAction(() => (account ? api.put(`/credit/${account.id}`, body) : api.post('/credit', body)), { done: 'Account saved', onDone });
  return (
    <Form onSubmit={() => save.mutate()}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Account name" className="sm:col-span-2"><Input required maxLength={120} placeholder="Sri Murugan Transports" value={a.name} onChange={(e) => setA({ ...a, name: e.target.value })} /></Field>
        <Field label="Contact person" optional><Input value={a.contactName} onChange={(e) => setA({ ...a, contactName: e.target.value })} /></Field>
        <Field label="Phone" optional><Input type="tel" value={a.phone} onChange={(e) => setA({ ...a, phone: e.target.value })} /></Field>
        <Field label="Credit limit" hint="Bills that would pass this are refused"><MoneyInput required value={a.creditLimit} onChange={(creditLimit) => setA({ ...a, creditLimit })} /></Field>
        {!account && <Field label="Already owed" optional hint="Balance from your old khata book"><MoneyInput value={a.openingBalance} onChange={(openingBalance) => setA({ ...a, openingBalance })} /></Field>}
        <Field label="GSTIN" optional><Input maxLength={15} value={a.gstin} onChange={(e) => setA({ ...a, gstin: e.target.value.toUpperCase() })} /></Field>
        <Field label="Address" optional><Input value={a.address} onChange={(e) => setA({ ...a, address: e.target.value })} /></Field>
        <Field label="Vehicles" optional hint="One per line. They become buttons when billing." className="sm:col-span-2"><Textarea rows={3} value={vehicles} onChange={(e) => setVehicles(e.target.value.toUpperCase())} /></Field>
      </div>
      {account && <Checkbox label="Account open" hint="Turn off to stop new credit bills. Payments still work." checked={a.active} onChange={(e) => setA({ ...a, active: e.target.checked })} />}
      <Button type="submit" busy={save.isPending}>Save account</Button>
    </Form>
  );
}

export function Credit() {
  const query = useApi<CreditAccount[]>('/credit');
  const [adding, setAdding] = useState(false);
  return (
    <>
      <PageHeader title="Khata" note="Credit accounts for fleets and regular customers"><Button onClick={() => setAdding(true)}>Add account</Button></PageHeader>
      <Load query={query}>{(rows) => <Card flush>{rows.length ? (
        <table className="table"><thead><tr><th>Account</th><th>Last payment</th><th className="r">Limit</th><th className="r">Credit left</th><th className="r">Owes</th></tr></thead>
          <tbody>{rows.map((a) => <tr key={a.id}><td><Link to={`/staff/credit/${a.id}`} className="font-semibold text-cobalt underline">{a.name}</Link> {!a.active && <Badge>Closed</Badge>}{a.phone && <span className="block text-sm text-ink-2">{phone(a.phone)}</span>}</td><td className="whitespace-nowrap">{a.lastPayment ? day(a.lastPayment) : 'None yet'}</td><td className="r">{money(a.creditLimit)}</td><td className="r">{money(Math.max(0, a.creditLimit - a.balance))}</td><td className="r font-semibold">{money(a.balance)}</td></tr>)}</tbody>
          <tfoot><tr><td colSpan={4}>Total to collect</td><td className="r">{money(rows.reduce((s, a) => s + Math.max(0, a.balance), 0))}</td></tr></tfoot></table>
      ) : <Empty art="book" title="No credit accounts yet">Add a fleet or regular customer to bill them on credit, up to a limit you set.</Empty>}</Card>}</Load>
      {adding && <Dialog title="Add a khata account" wide onClose={() => setAdding(false)}><AccountForm onDone={() => setAdding(false)} /></Dialog>}
    </>
  );
}

const entryName = { opening: 'Opening balance', sale: 'Fuel and products', payment: 'Payment', void: 'Cancelled bill', adjust: 'Adjustment' };

function AdjustForm({ id, onDone }: { id: number; onDone: () => void }) {
  const [sign, setSign] = useState<1 | -1>(-1);
  const [amount, setAmount] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const save = useAction(() => api.post(`/credit/${id}/adjustments`, { amount: sign * (amount ?? 0), note }), { done: 'Balance adjusted', onDone });
  return (
    <Form onSubmit={() => save.mutate()}>
      <Choices legend="Change what they owe" value={sign} onChange={setSign} columns="grid-cols-2" options={[{ value: -1, label: 'Reduce' }, { value: 1, label: 'Increase' }]} />
      <Field label="Amount"><MoneyInput required value={amount} onChange={setAmount} /></Field>
      <Field label="Reason"><Input required maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <Button type="submit" busy={save.isPending}>Adjust balance</Button>
    </Form>
  );
}

export function CreditAccountPage({ shop }: { shop: Shop }) {
  const { id } = useParams();
  const [range, setRange] = useState({ from: shiftDay(dayKey(), -60), to: dayKey() });
  const url = `/credit/${id}?from=${range.from}&to=${range.to}`;
  const query = useApi<CreditDetail>(url, { placeholderData: (d) => d });
  const [dialog, setDialog] = useState<'pay' | 'edit' | 'adjust' | null>(null);
  const close = () => setDialog(null);
  return (
    <Load query={query}>{(a) => (
      <>
        <PageHeader title={a.name} back={{ to: '/staff/credit', label: 'Khata' }} note={[a.contactName, a.phone && phone(a.phone), a.gstin && `GSTIN ${a.gstin}`].filter(Boolean).join(', ')}>
          <Button onClick={() => setDialog('pay')}>Receive payment</Button><Button variant="secondary" onClick={() => setDialog('edit')}>Edit</Button><Button variant="ghost" onClick={() => setDialog('adjust')}>Adjust</Button>
        </PageHeader>
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3"><Stat label="Owes" value={money(a.balance)} /><Stat label="Credit left" value={money(Math.max(0, a.creditLimit - a.balance))} detail={`Limit ${money(a.creditLimit)}`} /><Stat label="Vehicles" value={a.vehicles.length} detail={a.vehicles.map(reg).join(', ')} /></div>
        {a.logins.length > 0 && <p className="mb-4 text-ink-2">Linked sign-ins: {a.logins.map((l) => `${l.name} (${phone(l.phone)})`).join(', ')}</p>}
        <DateRange {...range} onChange={(from, to) => setRange({ from, to })}>
          <Button variant="secondary" onClick={() => window.print()}>Print statement</Button><a className={buttonClass('secondary')} href={`/api${url}&format=csv`}>Download CSV</a>
          {a.phone && a.balance > 0 && <a className={buttonClass('secondary')} target="_blank" rel="noreferrer" href={whatsappLink(a.phone, `Hello, this is ${shop.bunk.name}. The balance on your account (${a.name}) is ${money(a.balance)} as of ${day(dayKey())}. Please arrange payment. Thank you.`)}>Remind on WhatsApp</a>}
        </DateRange>
        <Card title={`Statement, ${day(a.from)} to ${day(a.to)}`} flush>
          <table className="table"><thead><tr><th>Date</th><th>Entry</th><th className="r">Charged</th><th className="r">Paid</th><th className="r">Balance</th></tr></thead>
            <tbody><tr><td /><td>Brought forward</td><td /><td /><td className="r">{money(a.opening)}</td></tr>
              {a.entries.map((e) => <tr key={e.id}><td className="whitespace-nowrap">{day(e.businessDate, { day: 'numeric', month: 'short' })}</td><td className="min-w-52">{e.billNo ? <Link to={`/staff/bills/${e.saleId}`} className="num font-medium text-cobalt underline">{e.kind === 'void' ? 'Cancelled ' : 'Bill '}{e.billNo}</Link> : <span className="font-medium">{entryName[e.kind]}{e.payMode && ` by ${e.payMode === 'upi' ? 'UPI' : e.payMode}`}</span>}{(e.note ?? e.reference) && <span className="block text-sm text-ink-2">{[e.reference, e.note].filter(Boolean).join(', ')}</span>}</td><td className="r">{e.amount > 0 && money(e.amount)}</td><td className="r">{e.amount < 0 && money(-e.amount)}</td><td className="r">{money(e.balanceAfter)}</td></tr>)}</tbody></table>
        </Card>
        {dialog === 'pay' && <Dialog title="Receive payment" onClose={close}><PaymentForm accountId={a.id} onDone={close} /></Dialog>}
        {dialog === 'edit' && <Dialog title="Edit account" wide onClose={close}><AccountForm account={a} onDone={close} /></Dialog>}
        {dialog === 'adjust' && <Dialog title="Adjust the balance" onClose={close}><AdjustForm id={a.id} onDone={close} /></Dialog>}
      </>
    )}</Load>
  );
}
