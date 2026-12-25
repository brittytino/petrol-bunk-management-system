import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError, api, useAction, useApi } from '@/lib/api';
import { dateTime, day, dayKey, money, payModeLabel, qty, shiftDay } from '@/lib/format';
import { isAtLeast } from '@/lib/session';
import type { ClosePreview, Counter, Person, SaleRow, Shift, ShiftRow, Unit, User } from '@/lib/types';
import { Badge, Button, ButtonLink, Card, Checkbox, DateRange, Dialog, Empty, Field, Figure, Figures, Form, Load, MoneyInput, Notice, NumberInput, PageHeader, QtyInput, Select, Textarea } from '@/ui';
import { BillTable } from './Bills';
import { ExpenseForm } from './Cash';
import { PaymentForm } from './Credit';

export const Difference = ({ paise }: { paise: number | null }) => (paise === null ? <>–</> : paise === 0 ? <Badge tone="good">Exact</Badge> : <Badge tone={paise < 0 ? 'bad' : 'warn'}>{money(Math.abs(paise))} {paise < 0 ? 'short' : 'over'}</Badge>);

interface FreeNozzle { id: number; name: string; meter: number; fuelName: string; unit: Unit; color: string; heldBy: string | null }

function OpenShiftForm({ forOthers, onDone }: { forOthers?: boolean; onDone?: () => void }) {
  const nozzles = useApi<FreeNozzle[]>('/nozzles/free');
  const staff = useApi<Person[]>(forOthers ? '/users?type=staff' : null);
  const [picked, setPicked] = useState<number[]>([]);
  const [cash, setCash] = useState<number | null>(null);
  const [userId, setUserId] = useState('');
  const open = useAction(() => api.post('/shifts', { nozzleIds: picked, openingCash: cash ?? 0, userId: userId ? Number(userId) : undefined }), { done: 'Shift opened', onDone });
  return (
    <Form onSubmit={() => open.mutate()}>
      {forOthers && <Field label="Attendant"><Select required value={userId} onChange={(e) => setUserId(e.target.value)}><option value="">Choose who is on duty</option>{staff.data?.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>}
      <Load query={nozzles}>{(list) => (
        <fieldset>
          <legend className="mb-1 font-medium">Nozzles</legend>
          <p className="mb-2 text-sm text-ink-2">Check each reading against the dispenser. If one is different, stop and tell the manager before you open.</p>
          <ul className="divide-y divide-line rounded-lg border border-line">{list.map((n) => (
            <li key={n.id} className="relative py-1 pr-3 pl-5">
              <span className="absolute inset-y-0 left-0 w-2" style={{ background: n.color }} aria-hidden />
              <Checkbox checked={picked.includes(n.id)} disabled={Boolean(n.heldBy)} onChange={(e) => setPicked(e.target.checked ? [...picked, n.id] : picked.filter((x) => x !== n.id))}
                label={<span className="flex flex-wrap justify-between gap-x-4"><span><b className="font-semibold">{n.name}</b>, {n.fuelName}</span><span className="num">{n.heldBy ? `In ${n.heldBy}'s shift` : qty(n.meter, n.unit)}</span></span>} />
            </li>
          ))}</ul>
        </fieldset>
      )}</Load>
      <Field label="Cash float" hint="Change handed over at the start"><MoneyInput value={cash} onChange={setCash} /></Field>
      <Button type="submit" busy={open.isPending}>{picked.length ? `Open shift with ${picked.length} ${picked.length === 1 ? 'nozzle' : 'nozzles'}` : 'Open shift for products only'}</Button>
    </Form>
  );
}

export function MyShift({ user }: { user: User }) {
  const counter = useApi<Counter>('/counter');
  return (
    <Load query={counter}>{({ shift }) => (shift ? <ShiftView id={shift.id} user={user} mine /> : (
      <div className="mx-auto max-w-xl"><PageHeader title="Open your shift" /><Card><OpenShiftForm /></Card></div>
    ))}</Load>
  );
}

export function ShiftDetail({ user }: { user: User }) {
  return <ShiftView id={Number(useParams().id)} user={user} />;
}

function ShiftView({ id, user, mine }: { id: number; user: User; mine?: boolean }) {
  const query = useApi<Shift>(`/shifts/${id}`);
  const bills = useApi<{ rows: SaleRow[] }>(`/sales?shiftId=${id}&limit=500`);
  const [dialog, setDialog] = useState<'expense' | 'payment' | null>(null);
  return (
    <Load query={query}>{(s) => {
      const open = s.status === 'open';
      const r = s.recorded;
      return (
        <>
          <PageHeader back={!mine && isAtLeast(user, 'manager') ? { to: '/staff/shifts', label: 'Shifts' } : undefined} title={mine ? 'My shift' : `${s.userName}'s shift`} note={`Opened ${dateTime(s.openedAt)}${s.closedAt ? `, closed ${dateTime(s.closedAt)} by ${s.closedByName}` : ''}`}>
            {open ? <><ButtonLink variant="secondary" to="/staff/counter">New bill</ButtonLink><ButtonLink to={`/staff/shifts/${id}/close`}>Close shift</ButtonLink></> : <Button variant="secondary" onClick={() => window.print()}>Print</Button>}
          </PageHeader>
          <div className="space-y-4">
            <Card title="Nozzles" flush>{s.nozzles.length ? (
              <table className="table"><thead><tr><th>Nozzle</th><th className="r">Price</th><th className="r">Opening</th><th className="r">Closing</th><th className="r">Test</th><th className="r">{open ? 'Billed so far' : 'Sold'}</th><th className="r">Value</th></tr></thead>
                <tbody>{s.nozzles.map((n) => <tr key={n.id}><td><span className="mr-2 inline-block size-3 rounded-[3px]" style={{ background: n.color }} aria-hidden />{n.nozzleName}, {n.fuelName}</td><td className="r">{money(n.rate)}</td><td className="r">{qty(n.opening, n.unit)}</td><td className="r">{qty(n.closing, n.unit)}</td><td className="r">{n.testQty ? qty(n.testQty, n.unit) : '–'}</td><td className="r">{qty(n.qty ?? n.billedQty, n.unit)}</td><td className="r">{money(n.value)}</td></tr>)}</tbody></table>
            ) : <Empty title="No nozzles in this shift" />}</Card>
            <div className="grid items-start gap-4 md:grid-cols-2">
              {open ? (
                <Card title="Entered so far"><Figures>
                  <Figure label="Cash float">{money(s.openingCash)}</Figure><Figure label="Cash">{money(r.cash)}</Figure><Figure label="UPI">{money(r.upi)}</Figure><Figure label="Card">{money(r.card)}</Figure><Figure label="Khata sales">{money(r.credit)}</Figure><Figure label="Expenses">{money(r.expenses)}</Figure>
                  <p className="mt-2 text-sm text-ink-2">Cash sales without a bill are added from the meters when you close.</p>
                </Figures></Card>
              ) : (
                <Card title="Cash count"><Figures>
                  <Figure label="Cash float">{money(s.openingCash)}</Figure><Figure label="Fuel by meter">{money(s.fuelValue)}</Figure><Figure label="Products">{money(s.productValue)}</Figure><Figure label="Khata payments received">{money(s.receiptsValue)}</Figure>
                  <Figure label="Less khata sales">{money(s.creditValue)}</Figure><Figure label="Less UPI">{money(s.upiTotal)}</Figure><Figure label="Less card">{money(s.cardTotal)}</Figure><Figure label="Less expenses">{money(s.expenseValue)}</Figure>
                  <Figure strong label="Expected cash">{money(s.expectedCash)}</Figure><Figure label="Counted">{money(s.cashCounted)}</Figure><Figure label="Difference"><Difference paise={s.difference} /></Figure>
                </Figures>{s.note && <p className="mt-3 border-t border-line pt-3">Note: {s.note}</p>}</Card>
              )}
              <Card title="Khata payments and expenses">
                {open && <div className="mb-3 flex flex-wrap gap-2"><Button variant="secondary" size="sm" onClick={() => setDialog('payment')}>Receive khata payment</Button><Button variant="secondary" size="sm" onClick={() => setDialog('expense')}>Add expense</Button></div>}
                <Figures>
                  {s.payments?.map((p) => <Figure key={`p${p.id}`} label={`${p.accountName}, by ${payModeLabel[p.payMode as 'cash'] ?? p.payMode}`}>+{money(p.amount)}</Figure>)}
                  {s.expenses?.map((e) => <Figure key={`e${e.id}`} label={[e.category, e.note].filter(Boolean).join(': ')}>−{money(e.amount)}</Figure>)}
                </Figures>
                {!s.payments?.length && !s.expenses?.length && <p className="text-ink-2">None yet.</p>}
              </Card>
            </div>
            <Card title="Bills" flush><Load query={bills}>{({ rows }) => <BillTable rows={rows} />}</Load></Card>
          </div>
          {dialog === 'expense' && <Dialog title="Expense paid from this shift" onClose={() => setDialog(null)}><ExpenseForm shiftId={id} onDone={() => setDialog(null)} /></Dialog>}
          {dialog === 'payment' && <Dialog title="Receive a khata payment" onClose={() => setDialog(null)}><PaymentForm shiftId={id} onDone={() => setDialog(null)} /></Dialog>}
        </>
      );
    }}</Load>
  );
}

const NOTES = [500, 200, 100, 50, 20, 10];

export function CloseShift({ user }: { user: User }) {
  const { id } = useParams();
  const query = useApi<Shift>(`/shifts/${id}`);
  return <div className="mx-auto max-w-2xl"><Load query={query}>{(shift) => (shift.status === 'closed'
    ? <div className="card"><Empty art="shift" title="This shift is closed"><ButtonLink to={`/staff/shifts/${id}`} className="mt-3">See the summary</ButtonLink></Empty></div>
    : <CloseForm shift={shift} user={user} />)}</Load></div>;
}

function CloseForm({ shift, user }: { shift: Shift; user: User }) {
  const navigate = useNavigate();
  const nozzles = shift.nozzles.filter((n) => n.closing === null);
  const [readings, setReadings] = useState<Record<number, { closing: number | null; testQty: number | null }>>({});
  const [upi, setUpi] = useState<number | null>(null);
  const [card, setCard] = useState<number | null>(null);
  const [notes, setNotes] = useState<Record<string, number>>({});
  const [coins, setCoins] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [preview, setPreview] = useState<ClosePreview | null>(null);
  const counted = NOTES.reduce((sum, n) => sum + n * 100 * (notes[n] ?? 0), 0) + (coins ?? 0);
  const body = {
    readings: nozzles.map((n) => ({ nozzleId: n.nozzleId, closing: readings[n.nozzleId]?.closing ?? 0, testQty: readings[n.nozzleId]?.testQty ?? 0 })),
    upiTotal: upi ?? shift.recorded.upi, cardTotal: card ?? shift.recorded.card, cashCounted: counted, denominations: Object.fromEntries(Object.entries(notes).filter(([, n]) => n > 0)), note,
  };
  const check = useAction(() => api.post<ClosePreview>(`/shifts/${shift.id}/preview`, body), { onDone: setPreview });
  const close = useAction(() => api.post(`/shifts/${shift.id}/close`, { ...body, expectedCash: preview!.expectedCash }), { done: 'Shift closed', onDone: () => navigate(`/staff/shifts/${shift.id}`) });
  const mine = shift.userId === user.id;

  if (preview) {
    return (
      <>
        <PageHeader title="Check before you close" />
        <div className="space-y-4">
          <Card title="Sold by meter" flush><table className="table"><thead><tr><th>Nozzle</th><th className="r">Sold</th><th className="r">Price</th><th className="r">Value</th></tr></thead><tbody>{preview.nozzles.map((n) => <tr key={n.id}><td>{n.nozzleName}, {n.fuelName}</td><td className="r">{qty(n.qty, n.unit)}</td><td className="r">{money(n.rate)}</td><td className="r">{money(n.value)}</td></tr>)}</tbody></table></Card>
          <Card title="Cash"><Figures>
            <Figure label="Cash float">{money(preview.openingCash)}</Figure><Figure label="Fuel by meter">{money(preview.fuelValue)}</Figure><Figure label="Products">{money(preview.productValue)}</Figure><Figure label="Khata payments received">{money(preview.receiptsValue)}</Figure>
            <Figure label="Less khata sales">{money(preview.creditValue)}</Figure><Figure label="Less UPI">{money(preview.upiTotal)}</Figure><Figure label="Less card">{money(preview.cardTotal)}</Figure><Figure label="Less expenses">{money(preview.expenseValue)}</Figure>
            <Figure strong label="Expected cash">{money(preview.expectedCash)}</Figure><Figure label="You counted">{money(preview.cashCounted)}</Figure><Figure label="Difference"><Difference paise={preview.difference} /></Figure>
          </Figures></Card>
          {preview.difference !== 0 && <Notice>The cash is {money(Math.abs(preview.difference))} {preview.difference < 0 ? 'short' : 'over'}. Check the readings, the UPI and card totals, and the count. If it is right, add a note and close.</Notice>}
          {close.error instanceof ApiError && close.error.code === 'STALE_PREVIEW' && <Notice tone="bad" action={<Button size="sm" onClick={() => check.mutate()}>Check again</Button>}>{close.error.message}</Notice>}
          <Field label="Note" optional={preview.difference === 0}><Textarea maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <p className="text-ink-2">Once closed, the shift and its bills cannot be changed.</p>
          <div className="flex gap-2"><Button variant="secondary" onClick={() => setPreview(null)}>Go back</Button><Button busy={close.isPending} onClick={() => close.mutate()}>Close shift</Button></div>
        </div>
      </>
    );
  }
  return (
    <>
      <PageHeader title={mine ? 'Close your shift' : `Close ${shift.userName}'s shift`} back={{ to: mine ? '/staff/shift' : `/staff/shifts/${shift.id}`, label: 'Shift' }} />
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); check.mutate(); }}>
        {nozzles.length > 0 && <Card title="1. Meter readings"><ul className="space-y-4">{nozzles.map((n) => (
          <li key={n.id}>
            <p className="mb-1"><span className="mr-2 inline-block size-3 rounded-[3px]" style={{ background: n.color }} aria-hidden /><b className="font-semibold">{n.nozzleName}</b>, {n.fuelName}. Opened at <span className="num">{qty(n.opening, n.unit)}</span></p>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Closing reading"><QtyInput required suffix={n.unit} value={readings[n.nozzleId]?.closing ?? null} onChange={(closing) => setReadings({ ...readings, [n.nozzleId]: { testQty: readings[n.nozzleId]?.testQty ?? null, closing } })} /></Field>
              <Field label="Test fuel" optional><QtyInput suffix={n.unit} value={readings[n.nozzleId]?.testQty ?? null} onChange={(testQty) => setReadings({ ...readings, [n.nozzleId]: { closing: readings[n.nozzleId]?.closing ?? null, testQty } })} /></Field>
            </div>
          </li>
        ))}</ul><p className="mt-3 text-sm text-ink-2">Test fuel is what you drew to check the measure and poured back into the tank.</p></Card>}
        <Card title="2. UPI and card totals"><div className="grid gap-4 sm:grid-cols-2">
          <Field label="UPI total" hint={`${money(shift.recorded.upi)} on bills. Enter the full total from the UPI app.`}><MoneyInput placeholder={String(shift.recorded.upi / 100)} value={upi} onChange={setUpi} /></Field>
          <Field label="Card total" hint={`${money(shift.recorded.card)} on bills. Enter the full total from the card machine.`}><MoneyInput placeholder={String(shift.recorded.card / 100)} value={card} onChange={setCard} /></Field>
        </div></Card>
        <Card title="3. Count the cash">
          <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
            {NOTES.map((n) => <Field key={n} label={`₹${n} notes`}><NumberInput value={notes[n] || null} onChange={(v) => setNotes({ ...notes, [n]: v ?? 0 })} placeholder="0" /></Field>)}
            <Field label="Coins and other" className="col-span-2 sm:col-span-3"><MoneyInput value={coins} onChange={setCoins} placeholder="0" /></Field>
          </div>
          <p className="mt-4 flex justify-between border-t border-line pt-3 text-xl font-semibold"><span>Counted</span><span className="num">{money(counted)}</span></p>
          <p className="text-sm text-ink-2">Include the {money(shift.openingCash)} float.</p>
        </Card>
        <Button type="submit" size="lg" className="w-full" busy={check.isPending}>Check the figures</Button>
      </form>
    </>
  );
}

export function Shifts() {
  const [range, setRange] = useState({ from: shiftDay(dayKey(), -14), to: dayKey() });
  const query = useApi<ShiftRow[]>(`/shifts?from=${range.from}&to=${range.to}`, { placeholderData: (d) => d });
  const [opening, setOpening] = useState(false);
  return (
    <>
      <PageHeader title="Shifts"><Button onClick={() => setOpening(true)}>Open a shift</Button></PageHeader>
      <DateRange {...range} onChange={(from, to) => setRange({ from, to })} />
      <Load query={query}>{(rows) => <Card flush>{rows.length ? (
        <table className="table"><thead><tr><th>Date</th><th>Attendant</th><th>Nozzles</th><th className="r">Fuel</th><th className="r">Expected cash</th><th className="r">Counted</th><th>Result</th></tr></thead>
          <tbody>{rows.map((s) => <tr key={s.id}><td className="whitespace-nowrap">{day(s.businessDate, { day: 'numeric', month: 'short' })}</td><td><Link to={`/staff/shifts/${s.id}`} className="font-semibold text-cobalt underline">{s.userName}</Link></td><td className="min-w-32">{s.nozzleNames ?? 'Products only'}</td><td className="r">{money(s.fuelValue)}</td><td className="r">{money(s.expectedCash)}</td><td className="r">{money(s.cashCounted)}</td><td>{s.status === 'open' ? <Badge tone="signal">Open</Badge> : <Difference paise={s.difference} />}</td></tr>)}</tbody></table>
      ) : <Empty art="shift" title="No shifts in these dates" />}</Card>}</Load>
      {opening && <Dialog title="Open a shift" onClose={() => setOpening(false)}><OpenShiftForm forOthers onDone={() => setOpening(false)} /></Dialog>}
    </>
  );
}

