import { useState } from 'react';
import { toast } from 'react-hot-toast';
import { api, useAction, useApi } from '@/lib/api';
import { dateTime, day, dayKey, money, qty } from '@/lib/format';
import type { Tank, Unit } from '@/lib/types';
import { Button, ButtonLink, Card, Checkbox, Dialog, Empty, Field, Form, Input, Load, MoneyInput, NumberInput, PageHeader, QtyInput, Select, Tabs } from '@/ui';
import { TankGauge } from './Dashboard';

interface Delivery { id: number; businessDate: string; tankName: string; fuelName: string; unit: Unit; qty: number; invoiceQty: number | null; invoiceNo: string | null; amount: number | null; supplier: string | null; tankerNo: string | null; density: number | null; userName: string }
interface Dip { id: number; createdAt: string; tankName: string; unit: Unit; measured: number; book: number; variance: number; adjusted: boolean; waterMm: number | null; userName: string; note: string | null }

const TankSelect = ({ tanks, value, onChange }: { tanks: Tank[]; value: number; onChange: (id: number) => void }) => (
  <Field label="Tank"><Select value={value} onChange={(e) => onChange(Number(e.target.value))}>{tanks.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.fuelName})</option>)}</Select></Field>
);

function DeliveryForm({ tanks, onDone }: { tanks: Tank[]; onDone: () => void }) {
  const [d, setD] = useState({ tankId: tanks[0].id, date: dayKey(), invoiceNo: '', supplier: '', tankerNo: '', note: '', qty: null as number | null, invoiceQty: null as number | null, amount: null as number | null, density: null as number | null, temperature: null as number | null });
  const tank = tanks.find((t) => t.id === d.tankId)!;
  const save = useAction(() => api.post<{ warning: string | null }>('/stock/deliveries', { ...d, density: d.density && d.density / 10, temperature: d.temperature && d.temperature / 10 }), { done: 'Delivery added to stock', onDone: ({ warning }) => { if (warning) toast(warning, { duration: 10_000 }); onDone(); } });
  return (
    <Form onSubmit={() => save.mutate()}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TankSelect tanks={tanks} value={d.tankId} onChange={(tankId) => setD({ ...d, tankId })} />
        <Field label="Date"><Input type="date" required max={dayKey()} value={d.date} onChange={(e) => setD({ ...d, date: e.target.value })} /></Field>
        <Field label="Quantity received" hint="From your dip before and after unloading"><QtyInput required suffix={tank.unit} value={d.qty} onChange={(v) => setD({ ...d, qty: v })} /></Field>
        <Field label="Quantity on invoice" optional><QtyInput suffix={tank.unit} value={d.invoiceQty} onChange={(v) => setD({ ...d, invoiceQty: v })} /></Field>
        <Field label="Invoice number" optional><Input value={d.invoiceNo} onChange={(e) => setD({ ...d, invoiceNo: e.target.value })} /></Field>
        <Field label="Invoice amount" optional><MoneyInput value={d.amount} onChange={(v) => setD({ ...d, amount: v })} /></Field>
        <Field label="Tanker number" optional><Input autoCapitalize="characters" value={d.tankerNo} onChange={(e) => setD({ ...d, tankerNo: e.target.value })} /></Field>
        <Field label="Supplier or depot" optional><Input value={d.supplier} onChange={(e) => setD({ ...d, supplier: e.target.value })} /></Field>
        <Field label="Density" optional><NumberInput scale={10} suffix="kg/m³" className="pr-16!" value={d.density} onChange={(v) => setD({ ...d, density: v })} /></Field>
        <Field label="Temperature" optional><NumberInput scale={10} suffix="°C" value={d.temperature} onChange={(v) => setD({ ...d, temperature: v })} /></Field>
      </div>
      <Button type="submit" busy={save.isPending}>Add to stock</Button>
    </Form>
  );
}

function DipForm({ tanks, onDone }: { tanks: Tank[]; onDone: () => void }) {
  const [tankId, setTankId] = useState(tanks[0].id);
  const [measured, setMeasured] = useState<number | null>(null);
  const [waterMm, setWaterMm] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const tank = tanks.find((t) => t.id === tankId)!;
  const [adjust, setAdjust] = useState(true);
  const correcting = adjust && !tank.inUse;
  const save = useAction(() => api.post('/stock/dips', { tankId, measured, waterMm, note, adjust: correcting }), { done: 'Dip saved', onDone });
  const diff = measured === null ? null : measured - tank.level;
  return (
    <Form onSubmit={() => save.mutate()}>
      <TankSelect tanks={tanks} value={tankId} onChange={setTankId} />
      <div className="grid grid-cols-2 gap-4">
        <Field label="Measured stock" hint="Volume from your dip chart"><QtyInput required suffix={tank.unit} value={measured} onChange={setMeasured} /></Field>
        <Field label="Water" optional><NumberInput suffix="mm" value={waterMm} onChange={setWaterMm} /></Field>
      </div>
      <p className="rounded-lg bg-ground p-3">Book stock is {qty(tank.level, tank.unit)}.{diff !== null && <> The dip is <b className="font-semibold">{diff === 0 ? 'exactly the same' : `${qty(Math.abs(diff), tank.unit)} ${diff < 0 ? 'less' : 'more'}`}</b>.</>}</p>
      <Checkbox checked={correcting} disabled={tank.inUse} onChange={(e) => setAdjust(e.target.checked)} label="Correct the book stock to this reading" hint={tank.inUse ? 'Not possible while a shift is selling from this tank. For a true comparison, take the dip between shifts.' : 'The difference is kept as variation in the stock register.'} />
      <Field label="Note" optional><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <Button type="submit" busy={save.isPending}>Save dip</Button>
    </Form>
  );
}

export function Stock() {
  const tanks = useApi<Tank[]>('/stock/tanks');
  const [tab, setTab] = useState<'deliveries' | 'dips'>('deliveries');
  const deliveries = useApi<Delivery[]>('/stock/deliveries');
  const dips = useApi<Dip[]>('/stock/dips');
  const [dialog, setDialog] = useState<'delivery' | 'dip' | null>(null);
  const active = tanks.data?.filter((t) => t.active) ?? [];
  const close = () => setDialog(null);
  return (
    <>
      <PageHeader title="Fuel stock"><Button variant="secondary" disabled={!active.length} onClick={() => setDialog('dip')}>Record a dip</Button><Button disabled={!active.length} onClick={() => setDialog('delivery')}>Record a delivery</Button></PageHeader>
      <Load query={tanks}>{() => (
        <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{active.map((t) => (
          <div key={t.id} className="card p-4"><TankGauge tank={t} /><p className="mt-3 border-t border-line pt-2 text-sm text-ink-2">{t.lastDipAt ? `Last dip ${dateTime(t.lastDipAt)}` : 'No dip recorded yet'}{t.inUse && '. In use by an open shift'}</p></div>
        ))}</div>
      )}</Load>
      <div className="flex flex-wrap items-start justify-between gap-2"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'deliveries', label: 'Deliveries' }, { value: 'dips', label: 'Dips' }]} /><ButtonLink variant="ghost" size="sm" to="/staff/reports?tab=stock">Stock register</ButtonLink></div>
      {tab === 'deliveries' && <Load query={deliveries}>{(rows) => <Card flush>{rows.length ? (
        <table className="table"><thead><tr><th>Date</th><th>Tank</th><th className="r">Received</th><th className="r">Against invoice</th><th>Invoice</th><th>Tanker</th><th className="r">Amount</th></tr></thead>
          <tbody>{rows.map((d) => <tr key={d.id}><td className="whitespace-nowrap">{day(d.businessDate)}</td><td>{d.tankName}</td><td className="r">{qty(d.qty, d.unit)}</td><td className="r">{d.invoiceQty === null ? '–' : d.invoiceQty === d.qty ? 'Same' : `${qty(Math.abs(d.qty - d.invoiceQty), d.unit)} ${d.qty < d.invoiceQty ? 'less' : 'more'}`}</td><td>{d.invoiceNo ?? '–'}{d.supplier && <span className="block text-sm text-ink-2">{d.supplier}</span>}</td><td className="whitespace-nowrap">{d.tankerNo ?? '–'}</td><td className="r">{money(d.amount)}</td></tr>)}</tbody></table>
      ) : <Empty art="tank" title="No deliveries yet">Record each tanker as it unloads.</Empty>}</Card>}</Load>}
      {tab === 'dips' && <Load query={dips}>{(rows) => <Card flush>{rows.length ? (
        <table className="table"><thead><tr><th>Taken</th><th>Tank</th><th className="r">Book</th><th className="r">Dip</th><th className="r">Variation</th><th>Water</th><th>Book corrected</th></tr></thead>
          <tbody>{rows.map((d) => <tr key={d.id}><td>{dateTime(d.createdAt)}<span className="block text-sm text-ink-2">{d.userName}</span></td><td>{d.tankName}{d.note && <span className="block text-sm text-ink-2">{d.note}</span>}</td><td className="r">{qty(d.book, d.unit)}</td><td className="r">{qty(d.measured, d.unit)}</td><td className="r">{d.variance > 0 && '+'}{qty(d.variance, d.unit)}</td><td>{d.waterMm === null ? '–' : `${d.waterMm} mm`}</td><td>{d.adjusted ? 'Yes' : 'No'}</td></tr>)}</tbody></table>
      ) : <Empty art="tank" title="No dips yet">Dip each tank between shifts to catch losses early.</Empty>}</Card>}</Load>}
      {dialog === 'delivery' && <Dialog title="Record a delivery" wide onClose={close}><DeliveryForm tanks={active} onDone={close} /></Dialog>}
      {dialog === 'dip' && <Dialog title="Record a dip" onClose={close}><DipForm tanks={active} onDone={close} /></Dialog>}
    </>
  );
}
