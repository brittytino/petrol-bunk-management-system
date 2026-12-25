import { Minus, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, useAction } from '@/lib/api';
import { fuelAmount, fuelQty, money, qty, reg } from '@/lib/format';
import { useMe } from '@/lib/session';
import type { PayMode, Sale, Shop } from '@/lib/types';
import { Button, ButtonLink, Card, Choices, Empty, Field, Input, Load, MoneyInput, Notice, PageHeader, QtyInput, Select } from '@/ui';
import { UpiQr } from '@/ui/Upi';
import { PaymentFields, liveNozzles, useBillingShift } from './Queue';

export function CounterPage({ shop }: { shop: Shop }) {
  const { counter, shifts, shift, setChosen, ready } = useBillingShift(useMe().data?.user ?? null);
  const [nozzleId, setNozzleId] = useState<number | null>(null);
  const [mode, setMode] = useState<'amount' | 'qty'>('amount');
  const [amount, setAmount] = useState<number | null>(null);
  const [litres, setLitres] = useState<number | null>(null);
  const [cart, setCart] = useState<Record<number, number>>({});
  const [payMode, setPayMode] = useState<PayMode>('cash');
  const [reference, setReference] = useState('');
  const [accountId, setAccountId] = useState<number | null>(null);
  const [customer, setCustomer] = useState({ vehicleReg: '', customerName: '', customerPhone: '' });
  const [saved, setSaved] = useState<Sale | null>(null);

  const nozzles = liveNozzles(shift);
  const nozzle = nozzles.find((n) => n.nozzleId === nozzleId) ?? null;
  const fuelTotal = nozzle ? (mode === 'amount' ? amount ?? 0 : fuelAmount(litres ?? 0, nozzle.rate)) : 0;
  const products = counter.data?.products ?? [];
  const lines = products.filter((p) => cart[p.id]);
  const total = fuelTotal + lines.reduce((sum, p) => sum + p.price * cart[p.id], 0);
  const accounts = counter.data?.creditAccounts ?? [];
  const account = accounts.find((a) => a.id === accountId);
  const setQty = (id: number, n: number) => setCart({ ...cart, [id]: Math.max(0, n) });

  const save = useAction(() => api.post<Sale>('/sales', {
    shiftId: shift?.id, payMode, reference, ...customer, creditAccountId: payMode === 'credit' ? accountId : null,
    items: [
      ...(fuelTotal ? [{ kind: 'fuel', nozzleId, ...(mode === 'amount' ? { amount } : { qty: litres }) }] : []),
      ...lines.map((p) => ({ kind: 'product', productId: p.id, qty: cart[p.id] })),
    ],
  }), {
    onDone: (sale) => {
      setSaved(sale); setAmount(null); setLitres(null); setCart({}); setReference(''); setAccountId(null); setPayMode('cash');
      setCustomer({ vehicleReg: '', customerName: '', customerPhone: '' });
      window.scrollTo({ top: 0 });
    },
  });

  return (
    <>
      <PageHeader title="New bill" note="For credit sales, products, and anyone who wants a bill. Other pump sales are picked up from the meters when the shift closes." />
      {saved && <div className="mb-4"><Notice tone="good" action={<ButtonLink to={`/staff/bills/${saved.id}`} variant="secondary" size="sm">View and print</ButtonLink>}>Bill {saved.billNo} saved for {money(saved.total)}.</Notice></div>}
      <Load query={{ data: ready ? counter.data : undefined, error: counter.error, refetch: counter.refetch }}>{() => (!shift ? (
        <div className="card"><Empty art="shift" title="No shift is open"><p className="mb-4">Bills belong to a shift, so the cash can be counted against them.</p><ButtonLink to="/staff/shift">Open a shift</ButtonLink></Empty></div>
      ) : (
        <form className="grid items-start gap-4 lg:grid-cols-[1.4fr_1fr]" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <div className="space-y-4">
            {shifts.length > 1 && <Card><Field label="Bill into the shift of"><Select value={shift.id} onChange={(e) => { setChosen(Number(e.target.value)); setNozzleId(null); }}>{shifts.map((s) => <option key={s.id} value={s.id}>{s.userName}</option>)}</Select></Field></Card>}
            <Card title="Fuel"><div className="space-y-4">
              {nozzles.length ? <Choices legend="Nozzle" value={nozzleId} onChange={setNozzleId} columns="grid-cols-2 sm:grid-cols-3" options={nozzles.map((n) => ({ value: n.nozzleId, label: n.nozzleName, detail: `${n.fuelName} ${money(n.rate)}`, color: n.color }))} /> : <p className="text-ink-2">This shift has no nozzles, so it can only sell products.</p>}
              {nozzle && (
                <div className="grid grid-cols-2 items-end gap-3">
                  <Choices legend="Enter" value={mode} onChange={setMode} columns="grid-cols-2" options={[{ value: 'amount', label: '₹' }, { value: 'qty', label: nozzle.unit }]} />
                  {mode === 'amount' ? <Field label="Amount"><MoneyInput value={amount} onChange={setAmount} /></Field> : <Field label="Quantity"><QtyInput suffix={nozzle.unit} value={litres} onChange={setLitres} /></Field>}
                </div>
              )}
              {nozzle && fuelTotal > 0 && <div className="flex items-center justify-between gap-3"><p>{mode === 'amount' ? qty(fuelQty(fuelTotal, nozzle.rate), nozzle.unit) : money(fuelTotal)} of {nozzle.fuelName}</p><Button variant="ghost" size="sm" onClick={() => { setNozzleId(null); setAmount(null); setLitres(null); }}><X className="size-4" aria-hidden />Remove fuel</Button></div>}
            </div></Card>
            <Card title="Products">
              {products.length ? (
                <ul className="-my-2 divide-y divide-line">{products.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 py-2">
                    <span className="min-w-0 flex-1"><span className="block leading-tight font-medium">{p.name}</span><span className="text-sm text-ink-2">{money(p.price)}, {p.stock} in stock</span></span>
                    {cart[p.id] ? <><Button variant="secondary" size="sm" aria-label={`One less ${p.name}`} onClick={() => setQty(p.id, cart[p.id] - 1)}><Minus className="size-4" aria-hidden /></Button><span className="num w-6 text-center font-semibold">{cart[p.id]}</span></> : null}
                    <Button variant="secondary" size="sm" aria-label={`Add ${p.name}`} disabled={(cart[p.id] ?? 0) >= p.stock} onClick={() => setQty(p.id, (cart[p.id] ?? 0) + 1)}><Plus className="size-4" aria-hidden /></Button>
                  </li>
                ))}</ul>
              ) : <p className="text-ink-2">No products yet. A manager can add oils, coolant and distilled water under Products.</p>}
            </Card>
          </div>
          <Card title="Payment" className="lg:sticky lg:top-6"><div className="space-y-4">
            <PaymentFields payMode={payMode} setPayMode={setPayMode} reference={reference} setReference={setReference} allowCredit={accounts.length > 0} />
            {payMode === 'credit' && (
              <>
                <Field label="Khata account" hint={account && `${money(account.available)} of credit left`}><Select required value={accountId ?? ''} onChange={(e) => setAccountId(Number(e.target.value) || null)}><option value="">Choose an account</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
                {account && account.vehicles.length > 0 && <div className="flex flex-wrap gap-2">{account.vehicles.map((v) => <Button key={v} variant="secondary" size="sm" onClick={() => setCustomer({ ...customer, vehicleReg: reg(v) })}>{reg(v)}</Button>)}</div>}
              </>
            )}
            <Field label="Vehicle number" optional={payMode !== 'credit'}><Input required={payMode === 'credit'} autoCapitalize="characters" autoComplete="off" value={customer.vehicleReg} onChange={(e) => setCustomer({ ...customer, vehicleReg: e.target.value.toUpperCase() })} /></Field>
            {payMode !== 'credit' && <Field label="Customer name" optional><Input maxLength={80} value={customer.customerName} onChange={(e) => setCustomer({ ...customer, customerName: e.target.value })} /></Field>}
            {payMode === 'upi' && shop.bunk.upiId && total > 0 && <UpiQr upiId={shop.bunk.upiId} payee={shop.bunk.name} amount={total} note="Fuel bill" />}
            <Button type="submit" size="lg" className="w-full" disabled={total <= 0} busy={save.isPending}>Save bill{total > 0 && ` for ${money(total)}`}</Button>
            <Link to="/staff/shift" className="block text-center font-medium text-cobalt hover:underline">See this shift</Link>
          </div></Card>
        </form>
      ))}</Load>
    </>
  );
}
