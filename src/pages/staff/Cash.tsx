import { useState } from 'react';
import { api, useAction, useApi } from '@/lib/api';
import { day, dayKey, money, shiftDay } from '@/lib/format';
import type { CashEntry } from '@/lib/types';
import { Button, Card, Confirm, DateRange, Dialog, Empty, Field, Form, Input, Load, MoneyInput, PageHeader, Stat, Tabs, buttonClass } from '@/ui';

const kinds = {
  expense: { title: 'Add an expense', category: 'What for', suggest: ['Tea and food', 'Electricity', 'Generator diesel', 'Salary advance', 'Repairs', 'Cleaning', 'Stationery'], done: 'Expense added' },
  deposit: { title: 'Record a bank deposit', category: 'Bank', suggest: [], done: 'Deposit recorded' },
  cash_in: { title: 'Add cash to the office', category: 'Where from', suggest: ['Owner', 'Bank withdrawal', 'Opening cash'], done: 'Cash added' },
};
type Kind = keyof typeof kinds;

export function ExpenseForm({ kind = 'expense', shiftId, onDone }: { kind?: Kind; shiftId?: number; onDone: () => void }) {
  const [e, setE] = useState({ category: '', amount: null as number | null, reference: '', note: '', date: dayKey() });
  const text = kinds[kind];
  const save = useAction(() => api.post('/cash', { ...e, kind, shiftId, date: shiftId ? undefined : e.date }), { done: text.done, onDone });
  return (
    <Form onSubmit={() => save.mutate()}>
      <Field label={text.category}><Input required maxLength={60} list="cash-categories" value={e.category} onChange={(ev) => setE({ ...e, category: ev.target.value })} /></Field>
      <datalist id="cash-categories">{text.suggest.map((s) => <option key={s} value={s} />)}</datalist>
      <Field label="Amount"><MoneyInput required value={e.amount} onChange={(amount) => setE({ ...e, amount })} /></Field>
      {!shiftId && <Field label="Date"><Input type="date" required max={dayKey()} value={e.date} onChange={(ev) => setE({ ...e, date: ev.target.value })} /></Field>}
      <Field label={kind === 'deposit' ? 'Slip number' : 'Note'} optional><Input maxLength={200} value={e.note} onChange={(ev) => setE({ ...e, note: ev.target.value })} /></Field>
      <Button type="submit" busy={save.isPending}>Save</Button>
    </Form>
  );
}

interface Book { opening: number; closing: number; entries: { date: string; at: string; kind: string; label: string; note: string | null; amount: number; balance: number }[] }

export function Cash() {
  const [range, setRange] = useState({ from: shiftDay(dayKey(), -7), to: dayKey() });
  const [tab, setTab] = useState<'book' | 'entries'>('book');
  const params = `from=${range.from}&to=${range.to}`;
  const book = useApi<Book>(`/reports/cashbook?${params}`, { placeholderData: (d) => d });
  const entries = useApi<CashEntry[]>(tab === 'entries' ? `/cash?${params}` : null);
  const [adding, setAdding] = useState<Kind | null>(null);
  const [removing, setRemoving] = useState<CashEntry | null>(null);
  const remove = useAction((id: number) => api.delete(`/cash/${id}`), { done: 'Entry removed', onDone: () => setRemoving(null) });
  const kindName = { expense: 'Expense', deposit: 'Bank deposit', cash_in: 'Cash added' };
  return (
    <>
      <PageHeader title="Cash book" note="Office cash: shift handovers in, floats, expenses and deposits out"><Button variant="secondary" onClick={() => setAdding('cash_in')}>Add cash</Button><Button variant="secondary" onClick={() => setAdding('deposit')}>Bank deposit</Button><Button onClick={() => setAdding('expense')}>Add expense</Button></PageHeader>
      <DateRange {...range} onChange={(from, to) => setRange({ from, to })}><a className={buttonClass('secondary')} href={`/api/reports/cashbook?${params}&format=csv`}>Download CSV</a></DateRange>
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'book', label: 'Book' }, { value: 'entries', label: 'Expenses and deposits' }]} />
      {tab === 'book' && <Load query={book}>{(b) => (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 sm:max-w-md"><Stat label="Opening cash" value={money(b.opening)} /><Stat label="Closing cash" value={money(b.closing)} /></div>
          <Card flush>{b.entries.length ? <table className="table"><thead><tr><th>Date</th><th>Entry</th><th className="r">In</th><th className="r">Out</th><th className="r">Balance</th></tr></thead><tbody>{b.entries.map((e, i) => <tr key={i}><td className="whitespace-nowrap">{day(e.date, { day: 'numeric', month: 'short' })}</td><td className="min-w-40">{e.kind === 'deposit' ? `Deposit to ${e.label}` : e.label}{e.note && <span className="block text-sm text-ink-2">{e.note}</span>}</td><td className="r">{e.amount > 0 && money(e.amount)}</td><td className="r">{e.amount < 0 && money(-e.amount)}</td><td className="r">{money(e.balance)}</td></tr>)}</tbody></table> : <Empty art="cash" title="Nothing in these dates" />}</Card>
        </>
      )}</Load>}
      {tab === 'entries' && <Load query={entries}>{(rows) => <Card flush>{rows.length ? <table className="table"><thead><tr><th>Date</th><th>Entry</th><th>Paid from</th><th className="r">Amount</th><th /></tr></thead><tbody>{rows.map((e) => <tr key={e.id}><td className="whitespace-nowrap">{day(e.businessDate, { day: 'numeric', month: 'short' })}</td><td>{kindName[e.kind]}: {e.category}{e.note && <span className="block text-sm text-ink-2">{e.note}</span>}</td><td>{e.shiftId ? `${e.userName}'s shift` : 'Office'}</td><td className="r">{money(e.amount)}</td><td className="r">{e.shiftStatus !== 'closed' && <Button variant="ghost" size="sm" onClick={() => setRemoving(e)}>Remove</Button>}</td></tr>)}</tbody></table> : <Empty art="cash" title="Nothing in these dates" />}</Card>}</Load>}
      {adding && <Dialog title={kinds[adding].title} onClose={() => setAdding(null)}><ExpenseForm kind={adding} onDone={() => setAdding(null)} /></Dialog>}
      {removing && <Confirm title="Remove this entry?" action="Remove entry" busy={remove.isPending} onClose={() => setRemoving(null)} onConfirm={() => remove.mutate(removing.id)}>{kindName[removing.kind]}: {removing.category}, {money(removing.amount)}. The removal is kept in the activity log.</Confirm>}
    </>
  );
}
