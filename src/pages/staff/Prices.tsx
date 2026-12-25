import { useState } from 'react';
import { api, useAction, useApi } from '@/lib/api';
import { dateTime, money, qty, signedMoney } from '@/lib/format';
import { FUEL_COLORS } from '@/lib/fuelColors';
import type { Equipment, Fuel, Unit, User } from '@/lib/types';
import { Badge, Button, Card, Checkbox, Choices, Dialog, Field, Form, Input, Load, MoneyInput, Notice, PageHeader, QtyInput, Select } from '@/ui';

interface PriceInfo { openNozzles: { nozzleId: number; nozzleName: string; userName: string; opening: number; unit: Unit }[]; history: { id: number; price: number; previous: number | null; createdAt: string; userName: string | null }[] }

function PriceForm({ fuel, onDone }: { fuel: Fuel; onDone: () => void }) {
  const info = useApi<PriceInfo>(`/fuels/${fuel.id}/price`);
  const [price, setPrice] = useState<number | null>(null);
  const [readings, setReadings] = useState<Record<number, number | null>>({});
  const save = useAction(() => api.post(`/fuels/${fuel.id}/price`, { price, readings: Object.entries(readings).filter(([, r]) => r !== null).map(([nozzleId, reading]) => ({ nozzleId: Number(nozzleId), reading })) }), { done: `${fuel.name} price changed`, onDone });
  return (
    <Load query={info}>{({ openNozzles, history }) => (
      <>
        <Form onSubmit={() => save.mutate()}>
          <Field label={`New price per ${fuel.unit}`} hint={`Now ${money(fuel.price)}${price && price !== fuel.price ? `. Change of ${signedMoney(price - fuel.price)}` : ''}`}><MoneyInput required autoFocus value={price} onChange={setPrice} className="h-14 text-2xl font-semibold" /></Field>
          {openNozzles.length > 0 && (
            <div className="space-y-3">
              <Notice tone="info">These nozzles are in open shifts. Read each meter now, so fuel sold before the change is counted at the old price.</Notice>
              {openNozzles.map((n) => <Field key={n.nozzleId} label={`${n.nozzleName}, ${n.userName}`} hint={`Started at ${qty(n.opening, n.unit)}`}><QtyInput required suffix={n.unit} value={readings[n.nozzleId] ?? null} onChange={(r) => setReadings({ ...readings, [n.nozzleId]: r })} /></Field>)}
            </div>
          )}
          <Button type="submit" busy={save.isPending}>Change price now</Button>
        </Form>
        {history.length > 1 && <div className="mt-5 max-h-60 overflow-auto border-t border-line pt-3"><table className="table"><thead><tr><th>From</th><th>By</th><th className="r">Price</th></tr></thead><tbody>{history.map((h) => <tr key={h.id}><td>{dateTime(h.createdAt)}</td><td>{h.userName ?? 'Setup'}</td><td className="r">{money(h.price)}</td></tr>)}</tbody></table></div>}
      </>
    )}</Load>
  );
}

function FuelForm({ fuel, onDone }: { fuel?: Fuel; onDone: () => void }) {
  const [f, setF] = useState({ name: fuel?.name ?? '', unit: fuel?.unit ?? 'L' as Unit, price: fuel?.price ?? null, commission: fuel?.commission ?? null, color: fuel?.color ?? FUEL_COLORS[2].value, active: fuel?.active ?? true });
  const body = { ...f, commission: f.commission ?? 0 };
  const save = useAction(() => (fuel ? api.put(`/fuels/${fuel.id}`, body) : api.post('/fuels', body)), { done: 'Fuel saved', onDone });
  return (
    <Form onSubmit={() => save.mutate()}>
      <Field label="Name"><Input required maxLength={40} placeholder="Premium petrol" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      {!fuel && <div className="grid grid-cols-2 gap-4"><Field label="Sold in"><Select value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value as Unit })}><option value="L">Litres</option><option value="kg">Kilograms</option></Select></Field><Field label="Price"><MoneyInput required value={f.price} onChange={(price) => setF({ ...f, price })} /></Field></div>}
      <Field label={`Your commission per ${f.unit}`} optional hint="Used for the profit estimate in reports. Applies to shifts opened after you change it."><MoneyInput value={f.commission} onChange={(commission) => setF({ ...f, commission })} /></Field>
      <Choices legend="Colour" value={f.color} onChange={(color) => setF({ ...f, color })} columns="grid-cols-3 sm:grid-cols-5" options={FUEL_COLORS.map((c) => ({ value: c.value, label: c.name, color: c.value }))} />
      {fuel && <Checkbox label="On sale" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />}
      <Button type="submit" busy={save.isPending}>Save fuel</Button>
    </Form>
  );
}

export function Prices({ user }: { user: User }) {
  const query = useApi<Equipment>('/equipment');
  const [pricing, setPricing] = useState<Fuel | null>(null);
  const [editing, setEditing] = useState<Fuel | 'new' | null>(null);
  const owner = user.role === 'owner';
  return (
    <>
      <PageHeader title="Prices" note="A change shows on the public page and new bills at once">{owner && <Button variant="secondary" onClick={() => setEditing('new')}>Add a fuel</Button>}</PageHeader>
      <Load query={query}>{({ fuels }) => <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{fuels.map((f) => (
        <Card key={f.id} className="relative overflow-hidden"><span className="absolute inset-y-0 left-0 w-2" style={{ background: f.color }} aria-hidden />
          <div className="pl-3"><p className="flex items-center gap-2 text-lg font-semibold">{f.name}{!f.active && <Badge>Not on sale</Badge>}</p><p className="board-digits text-4xl leading-tight">{money(f.price)}</p><p className="text-ink-2">per {f.unit}{owner && f.commission > 0 && `, ${money(f.commission)} commission`}</p>
            <div className="mt-3 flex gap-2">{f.active && <Button onClick={() => setPricing(f)}>Change price</Button>}{owner && <Button variant="ghost" onClick={() => setEditing(f)}>Edit</Button>}</div></div></Card>
      ))}</div>}</Load>
      {pricing && <Dialog title={`${pricing.name} price`} onClose={() => setPricing(null)}><PriceForm fuel={pricing} onDone={() => setPricing(null)} /></Dialog>}
      {editing && <Dialog title={editing === 'new' ? 'Add a fuel' : `Edit ${editing.name}`} onClose={() => setEditing(null)}><FuelForm fuel={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} /></Dialog>}
    </>
  );
}
