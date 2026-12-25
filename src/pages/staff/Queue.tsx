import { MessageCircle, Phone } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, useAction, useApi } from '@/lib/api';
import { dayKey, fuelAmount, fuelQty, money, payModeLabel, phone, qty, reg, relativeDay, shiftDay, time, timeRange, whatsappLink } from '@/lib/format';
import { isAtLeast } from '@/lib/session';
import type { Counter, Order, OrderStatus, PayMode, Shift, Shop, User } from '@/lib/types';
import { Button, ButtonLink, Card, Choices, Confirm, DateRange, Dialog, Empty, Field, Form, Input, Load, MoneyInput, Notice, PageHeader, QtyInput, Select, StatusBadge, Tabs, buttonClass, cx } from '@/ui';
import { UpiQr } from '@/ui/Upi';

export function Queue({ shop, user }: { shop: Shop; user: User }) {
  const queue = useApi<Order[]>('/orders/queue', { refetchInterval: 60_000 });
  const [filling, setFilling] = useState<Order | null>(null);
  const [rejecting, setRejecting] = useState<Order | null>(null);
  const accept = useAction((id: number) => api.post(`/orders/${id}/accept`), { done: 'Order confirmed. The customer has been told.' });
  const reject = useAction(({ id, reason }: { id: number; reason: string }) => api.post(`/orders/${id}/reject`, { reason }), { done: 'Order declined', onDone: () => setRejecting(null) });

  const card = (o: Order) => (
    <li key={o.id} className={cx('card relative overflow-hidden p-4 pl-6', o.status === 'arrived' && 'border-signal ring-2 ring-signal')}>
      <span className="absolute inset-y-0 left-0 w-2" style={{ background: o.color }} aria-hidden />
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="num text-2xl leading-tight font-bold">{reg(o.vehicleReg)}</p>
          <p className="text-lg">{o.mode === 'amount' ? `${money(o.amount)} of ${o.fuelName}` : `${qty(o.qty, o.unit)} ${o.fuelName}`}</p>
        </div>
        <div className="shrink-0 text-right"><StatusBadge status={o.status} /><p className="mt-1 text-ink-2">{relativeDay(dayKey(o.slotStart))}, {time(o.slotStart)}</p></div>
      </div>
      <p className="mt-1 text-ink-2">{o.customerName}, order #{o.id}, pays by {payModeLabel[o.payMode]}</p>
      {o.notes && <p className="mt-1">Note: {o.notes}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {o.status === 'pending' ? <Button busy={accept.isPending && accept.variables === o.id} onClick={() => accept.mutate(o.id)}>Accept</Button> : <Button onClick={() => setFilling(o)}>Fill and bill</Button>}
        <a className={buttonClass('secondary')} href={`tel:+91${o.customerPhone}`} aria-label={`Call ${o.customerName}`}><Phone className="size-5" aria-hidden /></a>
        <a className={buttonClass('secondary')} href={whatsappLink(o.customerPhone, `Hello ${o.customerName}, this is ${shop.bunk.name} about your pre-order #${o.id} (${reg(o.vehicleReg)}).`)} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${o.customerName}`}><MessageCircle className="size-5" aria-hidden /></a>
        <Button variant="ghost" onClick={() => setRejecting(o)}>Decline</Button>
      </div>
    </li>
  );

  return (
    <>
      <PageHeader title="Queue"><CodeLookup onFound={setFilling} /><ButtonLink to="/staff/orders" variant="secondary">All orders</ButtonLink></PageHeader>
      {!shop.preorder.enabled && <div className="mb-4"><Notice tone="info">Pre-orders are paused. Customers cannot place new ones.</Notice></div>}
      <Load query={queue}>
        {(orders) => {
          const sections = [
            { title: 'At the bunk', list: orders.filter((o) => o.status === 'arrived') },
            { title: 'Waiting for your answer', list: orders.filter((o) => o.status === 'pending') },
            { title: 'Coming up', list: orders.filter((o) => o.status === 'accepted') },
          ].filter((s) => s.list.length);
          if (!sections.length) return <div className="card"><Empty art="queue" title="No open pre-orders">New ones appear here on their own, with a sound.</Empty></div>;
          return <div className="space-y-6">{sections.map((s) => <section key={s.title}><h2 className="mb-2 text-lg font-semibold">{s.title} ({s.list.length})</h2><ul className="grid items-start gap-3 md:grid-cols-2">{s.list.map(card)}</ul></section>)}</div>;
        }}
      </Load>
      {filling && <FillDialog order={filling} shop={shop} user={user} onClose={() => setFilling(null)} />}
      {rejecting && <Confirm title={`Decline order #${rejecting.id}?`} askReason="Reason the customer will see" action="Decline order" busy={reject.isPending} onClose={() => setRejecting(null)} onConfirm={(reason) => reject.mutate({ id: rejecting.id, reason })} />}
    </>
  );
}

function CodeLookup({ onFound }: { onFound: (o: Order) => void }) {
  const [code, setCode] = useState('');
  const find = useAction((c: string) => api.get<Order>(`/orders/by-code/${c}`), { onDone: (o, typed) => { onFound({ ...o, pickupCode: typed }); setCode(''); } });
  return (
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); find.mutate(code); }}>
      <Input aria-label="Pickup code" placeholder="Pickup code" inputMode="numeric" maxLength={4} pattern="\d{4}" title="4 digits" required className="num w-32! text-center" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
      <Button type="submit" busy={find.isPending}>Find</Button>
    </form>
  );
}

/** Attendants bill into their own shift. Managers may pick any open one. */
export function useBillingShift(user: User | null) {
  const counter = useApi<Counter>('/counter');
  const manages = Boolean(user && isAtLeast(user, 'manager'));
  const open = useApi<Shift[]>(manages ? '/shifts/open' : null);
  const [chosen, setChosen] = useState<number | null>(null);
  const own = counter.data?.shift ?? null;
  const shifts = manages ? open.data ?? [] : own ? [own] : [];
  const shift = shifts.find((s) => s.id === chosen) ?? shifts.find((s) => s.id === own?.id) ?? shifts[0] ?? null;
  return { counter, shifts, shift, setChosen, ready: counter.isSuccess && (!manages || open.isSuccess) };
}

export const liveNozzles = (shift: Shift | null) => shift?.nozzles.filter((n) => n.closing === null) ?? [];

function FillDialog({ order, shop, user, onClose }: { order: Order; shop: Shop; user: User; onClose: () => void }) {
  const navigate = useNavigate();
  const { shifts, shift, setChosen, ready } = useBillingShift(user);
  const nozzles = liveNozzles(shift).filter((n) => n.fuelId === order.fuelId);
  const [nozzleId, setNozzleId] = useState<number | null>(null);
  const nozzle = nozzles.find((n) => n.nozzleId === nozzleId) ?? (nozzles.length === 1 ? nozzles[0] : null);
  const [code, setCode] = useState(order.pickupCode ?? '');
  const [mode, setMode] = useState(order.mode);
  const [amount, setAmount] = useState<number | null>(order.mode === 'amount' ? order.amount : null);
  const [litres, setLitres] = useState<number | null>(order.mode === 'qty' ? order.qty : null);
  const [payMode, setPayMode] = useState<PayMode>(order.payMode);
  const [reference, setReference] = useState('');
  const rate = nozzle?.rate ?? order.currentRate;
  const total = mode === 'amount' ? amount : litres && fuelAmount(litres, rate);
  const fill = useAction(() => api.post<{ saleId: number }>(`/orders/${order.id}/complete`, { code, nozzleId: nozzle?.nozzleId, shiftId: shift?.id, payMode, reference, ...(mode === 'amount' ? { amount } : { qty: litres }) }),
    { done: 'Filled and billed', onDone: ({ saleId }) => navigate(`/staff/bills/${saleId}`) });

  return (
    <Dialog title={`Fill ${reg(order.vehicleReg)}`} onClose={onClose}>
      {order.status === 'pending' ? <Notice>Accept this order before filling it.</Notice>
        : ready && !nozzles.length ? <Notice action={<ButtonLink to="/staff/shift" size="sm">Open a shift</ButtonLink>}>{shift ? `This shift has no ${order.fuelName} nozzle.` : 'Open a shift before billing.'}</Notice>
        : (
          <Form onSubmit={() => fill.mutate()}>
            <p className="text-lg">{order.customerName} ordered {order.mode === 'amount' ? `${money(order.amount)} (about ${qty(order.qty, order.unit)})` : qty(order.qty, order.unit)} of {order.fuelName}.</p>
            <Field label="Pickup code" hint="Ask the customer to show it"><Input required inputMode="numeric" pattern="\d{4}" title="4 digits" maxLength={4} autoFocus={!code} className="num h-14 text-center text-2xl font-bold tracking-[0.3em]" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /></Field>
            {shifts.length > 1 && <Field label="Shift"><Select value={shift?.id} onChange={(e) => setChosen(Number(e.target.value))}>{shifts.map((s) => <option key={s.id} value={s.id}>{s.userName}</option>)}</Select></Field>}
            <Choices legend="Nozzle" value={nozzle?.nozzleId ?? null} onChange={setNozzleId} columns="grid-cols-2 sm:grid-cols-3" options={nozzles.map((n) => ({ value: n.nozzleId, label: n.nozzleName, detail: `${money(n.rate)} per ${n.unit}`, color: n.color }))} />
            <div>
              <Choices legend="Enter what the dispenser shows" value={mode} onChange={setMode} columns="grid-cols-2" options={[{ value: 'amount', label: 'Rupees' }, { value: 'qty', label: order.unit === 'L' ? 'Litres' : 'Kilograms' }]} />
              <div className="mt-2">{mode === 'amount' ? <MoneyInput aria-label="Amount" required value={amount} onChange={setAmount} /> : <QtyInput aria-label="Quantity" required suffix={order.unit} value={litres} onChange={setLitres} />}</div>
              {total ? <p className="mt-1 text-ink-2">{mode === 'amount' ? qty(fuelQty(total, rate), order.unit) : money(total)} at {money(rate)}</p> : null}
            </div>
            <PaymentFields payMode={payMode} setPayMode={setPayMode} reference={reference} setReference={setReference} allowCredit={order.creditAccountId !== null} />
            {payMode === 'upi' && shop.bunk.upiId && total ? <UpiQr upiId={shop.bunk.upiId} payee={shop.bunk.name} amount={total} note={`Order ${order.id}`} /> : null}
            <Button type="submit" size="lg" className="w-full" disabled={!nozzle || !total} busy={fill.isPending}>Save bill{total ? ` for ${money(total)}` : ''}</Button>
          </Form>
        )}
    </Dialog>
  );
}

export function PaymentFields({ payMode, setPayMode, reference, setReference, allowCredit }: { payMode: PayMode; setPayMode: (v: PayMode) => void; reference: string; setReference: (v: string) => void; allowCredit: boolean }) {
  const modes: PayMode[] = allowCredit ? ['cash', 'upi', 'card', 'credit'] : ['cash', 'upi', 'card'];
  return (
    <>
      <Choices legend="Paid by" value={payMode} onChange={setPayMode} columns={allowCredit ? 'grid-cols-4' : 'grid-cols-3'} options={modes.map((m) => ({ value: m, label: payModeLabel[m] }))} />
      {(payMode === 'upi' || payMode === 'card') && <Field label={payMode === 'upi' ? 'UPI reference' : 'Card slip number'} optional><Input maxLength={60} value={reference} onChange={(e) => setReference(e.target.value)} /></Field>}
    </>
  );
}

const statuses: { value: OrderStatus | ''; label: string }[] = [{ value: '', label: 'All' }, { value: 'completed', label: 'Filled' }, { value: 'expired', label: 'Expired' }, { value: 'rejected', label: 'Declined' }, { value: 'cancelled', label: 'Cancelled' }, { value: 'accepted', label: 'Confirmed' }];

export function OrderHistory() {
  const [range, setRange] = useState({ from: shiftDay(dayKey(), -7), to: shiftDay(dayKey(), 7) });
  const [status, setStatus] = useState<OrderStatus | ''>('');
  const [search, setSearch] = useState('');
  const query = useApi<{ total: number; rows: Order[] }>(`/orders?from=${range.from}&to=${range.to}&limit=200${status && `&status=${status}`}${search && `&search=${encodeURIComponent(search)}`}`, { placeholderData: (d) => d });
  return (
    <>
      <PageHeader title="All pre-orders" back={{ to: '/staff/queue', label: 'Queue' }} />
      <Tabs value={status} onChange={setStatus} tabs={statuses} />
      <DateRange {...range} onChange={(from, to) => setRange({ from, to })}><Field label="Search" className="w-56"><Input type="search" placeholder="Vehicle, name or number" value={search} onChange={(e) => setSearch(e.target.value)} /></Field></DateRange>
      <Load query={query}>{({ rows, total }) => (
        <Card flush>{rows.length ? (
          <table className="table"><thead><tr><th>Order</th><th>Pickup</th><th>Vehicle</th><th>Customer</th><th>Fuel</th><th className="r">Amount</th><th>Status</th></tr></thead>
            <tbody>{rows.map((o) => (
              <tr key={o.id}><td className="num">#{o.id}</td><td className="whitespace-nowrap">{relativeDay(dayKey(o.slotStart))}<br /><span className="text-ink-2">{timeRange(o.slotStart, o.slotEnd)}</span></td><td className="num font-semibold whitespace-nowrap">{reg(o.vehicleReg)}</td><td>{o.customerName}<br /><span className="num whitespace-nowrap text-ink-2">{phone(o.customerPhone)}</span></td><td className="whitespace-nowrap">{qty(o.filledQty ?? o.qty, o.unit)} {o.fuelName}</td><td className="r">{money(o.billedAmount ?? o.amount)}</td><td><StatusBadge status={o.status} />{o.reason && <p className="mt-1 max-w-48 text-sm text-ink-2">{o.reason}</p>}</td></tr>
            ))}</tbody></table>
        ) : <Empty art="queue" title="No pre-orders match" />}{total > rows.length && <p className="border-t border-line p-3 text-ink-2">Showing the latest {rows.length} of {total}. Narrow the dates to see the rest.</p>}</Card>
      )}</Load>
    </>
  );
}
