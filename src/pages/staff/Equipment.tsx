import { useState } from 'react';
import { api, useAction, useApi } from '@/lib/api';
import { qty } from '@/lib/format';
import type { Equipment, Nozzle, User } from '@/lib/types';
import { Badge, Button, Card, Checkbox, Dialog, Empty, Field, Form, Input, Load, Notice, PageHeader, QtyInput, Select } from '@/ui';

type TankRow = Equipment['tanks'][number];

function TankForm({ gear, tank, onDone }: { gear: Equipment; tank?: TankRow; onDone: () => void }) {
  const fuels = gear.fuels.filter((f) => f.active);
  const [t, setT] = useState({ name: tank?.name ?? '', fuelId: tank?.fuelId ?? fuels[0]?.id, capacity: tank?.capacity ?? null, deadStock: tank?.deadStock ?? null, lowLevel: tank?.lowLevel ?? null, stock: null as number | null, active: tank?.active ?? true });
  const unit = gear.fuels.find((f) => f.id === t.fuelId)?.unit;
  const body = { ...t, deadStock: t.deadStock ?? 0, lowLevel: t.lowLevel ?? 0, stock: t.stock ?? 0 };
  const save = useAction(() => (tank ? api.put(`/tanks/${tank.id}`, body) : api.post('/tanks', body)), { done: 'Tank saved', onDone });
  return (
    <Form onSubmit={() => save.mutate()}>
      <Field label="Name"><Input required maxLength={40} value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} /></Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Fuel"><Select disabled={Boolean(tank)} value={t.fuelId} onChange={(e) => setT({ ...t, fuelId: Number(e.target.value) })}>{(tank ? gear.fuels : fuels).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</Select></Field>
        <Field label="Capacity"><QtyInput required suffix={unit} value={t.capacity} onChange={(capacity) => setT({ ...t, capacity })} /></Field>
        <Field label="Reorder level" hint="You get an alert below this"><QtyInput suffix={unit} value={t.lowLevel} onChange={(lowLevel) => setT({ ...t, lowLevel })} /></Field>
        <Field label="Dead stock" hint="Cannot be pumped or pre-ordered"><QtyInput suffix={unit} value={t.deadStock} onChange={(deadStock) => setT({ ...t, deadStock })} /></Field>
        {!tank && <Field label="In the tank now"><QtyInput suffix={unit} value={t.stock} onChange={(stock) => setT({ ...t, stock })} /></Field>}
      </div>
      {tank && <Checkbox label="In use" checked={t.active} onChange={(e) => setT({ ...t, active: e.target.checked })} />}
      <Button type="submit" busy={save.isPending}>Save tank</Button>
    </Form>
  );
}

function NozzleForm({ gear, nozzle, onDone }: { gear: Equipment; nozzle?: Nozzle; onDone: () => void }) {
  const tanks = gear.tanks.filter((t) => t.active);
  const [n, setN] = useState({ name: nozzle?.name ?? '', tankId: nozzle?.tankId ?? tanks[0]?.id, meter: nozzle?.meter ?? null, active: nozzle?.active ?? true });
  const body = { ...n, meter: n.meter ?? 0 };
  const save = useAction(() => (nozzle ? api.put(`/nozzles/${nozzle.id}`, body) : api.post('/nozzles', body)), { done: 'Nozzle saved', onDone });
  return (
    <Form onSubmit={() => save.mutate()}>
      {nozzle && n.meter !== null && n.meter !== nozzle.meter && <Notice>The next shift will start from this reading. Fuel between the old and new reading is not counted as sold. The change goes in the activity log.</Notice>}
      <Field label="Name"><Input required maxLength={40} placeholder="Pump 1, petrol A" value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} /></Field>
      <Field label="Tank"><Select value={n.tankId} onChange={(e) => setN({ ...n, tankId: Number(e.target.value) })}>{tanks.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.fuelName})</option>)}</Select></Field>
      <Field label="Meter reading" hint="The running total on the dispenser"><QtyInput required suffix={gear.tanks.find((t) => t.id === n.tankId)?.unit} value={n.meter} onChange={(meter) => setN({ ...n, meter })} /></Field>
      {nozzle && <Checkbox label="In use" checked={n.active} onChange={(e) => setN({ ...n, active: e.target.checked })} />}
      <Button type="submit" busy={save.isPending}>Save nozzle</Button>
    </Form>
  );
}

export function EquipmentPage({ user }: { user: User }) {
  const query = useApi<Equipment>('/equipment');
  const [tank, setTank] = useState<TankRow | 'new' | null>(null);
  const [nozzle, setNozzle] = useState<Nozzle | 'new' | null>(null);
  const owner = user.role === 'owner';
  const closeTank = () => setTank(null);
  const closeNozzle = () => setNozzle(null);
  return (
    <>
      <PageHeader title="Pumps and tanks" />
      <Load query={query}>{(gear) => (
        <div className="space-y-4">
          <Card title="Nozzles" flush action={owner && <Button size="sm" variant="secondary" onClick={() => setNozzle('new')}>Add nozzle</Button>}>{gear.nozzles.length ? (
            <table className="table"><thead><tr><th>Nozzle</th><th>Tank</th><th className="r">Meter</th><th /></tr></thead><tbody>{gear.nozzles.map((n) => <tr key={n.id}><td className="font-medium">{n.name} {!n.active && <Badge>Not in use</Badge>}</td><td>{n.tankName}</td><td className="r">{qty(n.meter, n.unit)}</td><td className="r">{n.inUse ? <span className="text-ink-2">In a shift</span> : <Button size="sm" variant="ghost" onClick={() => setNozzle(n)}>Edit</Button>}</td></tr>)}</tbody></table>
          ) : <Empty title="No nozzles yet" />}</Card>
          <Card title="Tanks" flush action={owner && <Button size="sm" variant="secondary" onClick={() => setTank('new')}>Add tank</Button>}>
            <table className="table"><thead><tr><th>Tank</th><th>Fuel</th><th className="r">Capacity</th><th className="r">Reorder at</th><th className="r">Dead stock</th><th /></tr></thead><tbody>{gear.tanks.map((t) => <tr key={t.id}><td className="font-medium">{t.name} {!t.active && <Badge>Not in use</Badge>}</td><td>{t.fuelName}</td><td className="r">{qty(t.capacity, t.unit, 0)}</td><td className="r">{qty(t.lowLevel, t.unit, 0)}</td><td className="r">{qty(t.deadStock, t.unit, 0)}</td><td className="r">{owner && <Button size="sm" variant="ghost" onClick={() => setTank(t)}>Edit</Button>}</td></tr>)}</tbody></table>
          </Card>
          {tank && <Dialog title={tank === 'new' ? 'Add a tank' : `Edit ${tank.name}`} onClose={closeTank}><TankForm gear={gear} tank={tank === 'new' ? undefined : tank} onDone={closeTank} /></Dialog>}
          {nozzle && <Dialog title={nozzle === 'new' ? 'Add a nozzle' : `Edit ${nozzle.name}`} onClose={closeNozzle}><NozzleForm gear={gear} nozzle={nozzle === 'new' ? undefined : nozzle} onDone={closeNozzle} /></Dialog>}
        </div>
      )}</Load>
    </>
  );
}
