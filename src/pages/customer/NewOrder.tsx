import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, useAction, useApi } from '@/lib/api';
import { dayKey, fuelAmount, fuelQty, money, qty as showQty, reg, relativeDay, shiftDay, time } from '@/lib/format';
import type { Order, PayMode, Shop, Slot, User, Vehicle } from '@/lib/types';
import { Button, Card, Choices, Dialog, Empty, Field, Input, Load, Loading, MoneyInput, Notice, PageHeader, QtyInput, Tabs } from '@/ui';
import { VehicleForm } from './Vehicles';

export function NewOrder({ shop, user }: { shop: Shop; user: User }) {
  const [params] = useSearchParams();
  const again = params.get('again');
  const vehicles = useApi<Vehicle[]>('/my/vehicles');
  const previous = useApi<Order>(again ? `/my/orders/${again}` : null);
  if (!shop.preorder.enabled) return <><PageHeader title="Pre-order fuel" /><div className="card"><Empty title="Pre-orders are paused">The pumps are working as usual. Please check back later, or call {shop.bunk.phone}.</Empty></div></>;
  if (again && previous.isPending) return <Loading />;
  return <Load query={vehicles}>{(list) => (list.length ? <OrderForm shop={shop} user={user} vehicles={list} previous={previous.data} /> : (
    <><PageHeader title="First, add your vehicle" note="We match it at the pump, so staff know who to call in." /><Card><VehicleForm shop={shop} onDone={() => undefined} /></Card></>
  ))}</Load>;
}

function OrderForm({ shop, user, vehicles, previous }: { shop: Shop; user: User; vehicles: Vehicle[]; previous?: Order }) {
  const navigate = useNavigate();
  const { preorder, fuels } = shop;
  const start = vehicles.find((v) => v.id === previous?.vehicleId) ?? vehicles[0];
  const [vehicleId, setVehicleId] = useState(start.id);
  const [fuelId, setFuelId] = useState(previous?.fuelId ?? start.fuelId);
  const [mode, setMode] = useState<'amount' | 'qty'>(previous?.mode ?? 'amount');
  const [amount, setAmount] = useState<number | null>(previous?.mode === 'amount' ? previous.amount : null);
  const [litres, setLitres] = useState<number | null>(previous?.mode === 'qty' ? previous.qty : null);
  const [date, setDate] = useState(dayKey());
  const [slotStart, setSlotStart] = useState<string | null>(null);
  const [payMode, setPayMode] = useState<PayMode>(previous?.payMode === 'credit' && !user.creditAccountId ? 'upi' : previous?.payMode ?? 'upi');
  const [notes, setNotes] = useState('');
  const [adding, setAdding] = useState(false);
  const slots = useApi<Slot[]>(`/my/slots?date=${date}`);

  const vehicle = vehicles.find((v) => v.id === vehicleId) ?? vehicles[0];
  const fuel = fuels.find((f) => f.id === fuelId) ?? fuels[0];
  const quantity = mode === 'qty' ? litres : amount && fuelQty(amount, fuel.price);
  const estimate = mode === 'qty' ? litres && fuelAmount(litres, fuel.price) : amount;
  const problem = !quantity ? null
    : quantity < preorder.minQty ? `The smallest pre-order is ${showQty(preorder.minQty, fuel.unit)}.`
    : quantity > preorder.maxQty ? `The largest pre-order is ${showQty(preorder.maxQty, fuel.unit)}.`
    : vehicle.tankCapacity && vehicle.fuelId === fuel.id && quantity > vehicle.tankCapacity ? `That is more than this vehicle's ${showQty(vehicle.tankCapacity, fuel.unit)} tank.` : null;

  const place = useAction(() => api.post<Order>('/my/orders', { vehicleId, fuelId, slotStart, payMode, notes, ...(mode === 'qty' ? { qty: litres } : { amount }) }), {
    done: preorder.autoAccept ? 'Pre-order confirmed' : 'Pre-order sent to the bunk', onDone: (order) => navigate(`/my/orders/${order.id}`),
  });
  const pickVehicle = (id: number) => { setVehicleId(id); setFuelId(vehicles.find((v) => v.id === id)?.fuelId ?? fuelId); };
  const missing = !quantity ? 'Enter how much fuel you want' : !slotStart ? 'Choose a pickup time' : null;
  const days = Array.from({ length: preorder.daysAhead + 1 }, (_, i) => shiftDay(dayKey(), i));

  return (
    <>
      <PageHeader title="Pre-order fuel" />
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); place.mutate(); }}>
        <Card><div className="space-y-4">
          <Choices legend="Vehicle" value={vehicleId} onChange={pickVehicle} columns="grid-cols-2 sm:grid-cols-3" options={vehicles.map((v) => ({ value: v.id, label: reg(v.regNo), detail: v.label }))} />
          <Button variant="ghost" size="sm" className="-ml-3" onClick={() => setAdding(true)}>Add another vehicle</Button>
          <Choices legend="Fuel" value={fuelId} onChange={setFuelId} columns="grid-cols-2 sm:grid-cols-3" options={fuels.map((f) => ({ value: f.id, label: f.name, detail: f.available ? `${money(f.price)} per ${f.unit}` : 'Not available now', disabled: !f.available, color: f.color }))} />
          {fuel.id !== vehicle.fuelId && <Notice>{reg(vehicle.regNo)} is saved as a {fuels.find((f) => f.id === vehicle.fuelId)?.name ?? 'different fuel'} vehicle. Check the fuel before you order.</Notice>}
        </div></Card>

        <Card>
          <Tabs value={mode} onChange={setMode} tabs={[{ value: 'amount', label: 'By rupees' }, { value: 'qty', label: fuel.unit === 'L' ? 'By litres' : 'By kilograms' }]} />
          {mode === 'amount' ? (
            <>
              <Field label="Amount"><MoneyInput value={amount} onChange={setAmount} /></Field>
              <Chips options={[500, 1000, 2000, 3000].map((r) => ({ label: `₹${r.toLocaleString('en-IN')}`, value: r * 100 }))} onPick={setAmount} />
            </>
          ) : (
            <>
              <Field label="Quantity"><QtyInput suffix={fuel.unit} value={litres} onChange={setLitres} /></Field>
              <Chips options={[5, 10, 20, 40].map((l) => ({ label: `${l} ${fuel.unit}`, value: l * 1000 }))} onPick={setLitres} />
            </>
          )}
          {problem ? <div className="mt-3"><Notice>{problem}</Notice></div> : quantity ? <p className="mt-3 text-ink-2">{mode === 'amount' ? `About ${showQty(quantity, fuel.unit)}` : `About ${money(estimate)}`} at today's price. The final bill uses the price when you fill.</p> : null}
        </Card>

        <Card><div className="space-y-4">
          {days.length > 1 && <Choices legend="Day" value={date} onChange={(d) => { setDate(d); setSlotStart(null); }} columns="grid-cols-3 sm:grid-cols-5" options={days.map((d) => ({ value: d, label: relativeDay(d) }))} />}
          <Load query={slots}>{(list) => (list.length ? (
            <Choices legend="Pickup time" value={slotStart} onChange={setSlotStart} columns="grid-cols-3 sm:grid-cols-5" options={list.map((s) => ({ value: s.start, label: Date.parse(s.start) <= Date.now() ? 'Now' : time(s.start), detail: s.left === 0 ? 'Full' : s.left <= 2 ? `${s.left} left` : undefined, disabled: s.left === 0 }))} />
          ) : <Empty title={`No pickup times left ${relativeDay(date).toLowerCase()}`}>{days.length > 1 && 'Try another day.'}</Empty>)}</Load>
        </div></Card>

        <Card><div className="space-y-4">
          <Choices legend="Pay at the pump by" value={payMode} onChange={setPayMode} options={[{ value: 'upi', label: 'UPI' }, { value: 'cash', label: 'Cash' }, { value: 'card', label: 'Card' }, ...(user.creditAccountId ? [{ value: 'credit' as const, label: 'Khata' }] : [])]} />
          <Field label="Note for the bunk" optional><Input maxLength={200} placeholder="Please also check tyre pressure" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        </div></Card>

        <div className="card sticky bottom-18 z-10 flex flex-wrap items-center justify-between gap-3 p-4 shadow-lg sm:bottom-4">
          <div><p className="text-lg font-semibold">{quantity ? `${showQty(quantity, fuel.unit)} ${fuel.name}` : fuel.name}</p><p className="text-ink-2">{missing ?? `About ${money(estimate)}, ${relativeDay(dayKey(slotStart!)).toLowerCase()} at ${time(slotStart!)}`}</p></div>
          <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={Boolean(missing || problem)} busy={place.isPending}>Place pre-order</Button>
        </div>
      </form>
      {adding && <Dialog title="Add a vehicle" onClose={() => setAdding(false)}><VehicleForm shop={shop} onDone={(id) => { setVehicleId(id); setAdding(false); }} /></Dialog>}
    </>
  );
}

const Chips = ({ options, onPick }: { options: { label: string; value: number }[]; onPick: (v: number) => void }) => (
  <div className="mt-2 flex flex-wrap gap-2">{options.map((o) => <Button key={o.value} variant="secondary" size="sm" onClick={() => onPick(o.value)}>{o.label}</Button>)}</div>
);
