import { useState } from 'react';
import { Plus } from 'lucide-react';
import { api, useAction, useApi } from '@/lib/api';
import { qty, reg } from '@/lib/format';
import { VehicleArt } from '@/art/Spot';
import type { Shop, Vehicle } from '@/lib/types';
import { Button, Confirm, Dialog, Empty, Field, Form, Input, Load, PageHeader, QtyInput, Select } from '@/ui';

const types = { car: 'Car', bike: 'Two-wheeler', auto: 'Auto', van: 'Van', truck: 'Lorry', bus: 'Bus', tractor: 'Tractor', other: 'Other' };

export function VehicleForm({ shop, vehicle, onDone }: { shop: Shop; vehicle?: Vehicle; onDone: (id: number) => void }) {
  const [v, setV] = useState({ regNo: vehicle ? reg(vehicle.regNo) : '', type: vehicle?.type ?? 'car', label: vehicle?.label ?? '', fuelId: vehicle?.fuelId ?? shop.fuels[0]?.id, tankCapacity: vehicle?.tankCapacity ?? null });
  const save = useAction(async () => (vehicle ? (await api.put(`/my/vehicles/${vehicle.id}`, v), vehicle.id) : (await api.post<{ id: number }>('/my/vehicles', v)).id), { done: 'Vehicle saved', onDone: (id) => onDone(id as number) });
  return (
    <Form onSubmit={() => save.mutate()}>
      <Field label="Vehicle number"><Input required placeholder="TN 37 AB 1234" autoCapitalize="characters" autoComplete="off" value={v.regNo} onChange={(e) => setV({ ...v, regNo: e.target.value.toUpperCase() })} /></Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Type"><Select value={v.type} onChange={(e) => setV({ ...v, type: e.target.value })}>{Object.entries(types).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</Select></Field>
        <Field label="Fuel"><Select value={v.fuelId} onChange={(e) => setV({ ...v, fuelId: Number(e.target.value) })}>{shop.fuels.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</Select></Field>
        <Field label="Model" optional><Input placeholder="Swift" maxLength={60} value={v.label} onChange={(e) => setV({ ...v, label: e.target.value })} /></Field>
        <Field label="Tank size" optional><QtyInput suffix={shop.fuels.find((f) => f.id === v.fuelId)?.unit} value={v.tankCapacity} onChange={(tankCapacity) => setV({ ...v, tankCapacity })} /></Field>
      </div>
      <Button type="submit" busy={save.isPending}>Save vehicle</Button>
    </Form>
  );
}

export function Vehicles({ shop }: { shop: Shop }) {
  const query = useApi<Vehicle[]>('/my/vehicles');
  const [editing, setEditing] = useState<Vehicle | 'new' | null>(null);
  const [removing, setRemoving] = useState<Vehicle | null>(null);
  const remove = useAction((id: number) => api.delete(`/my/vehicles/${id}`), { done: 'Vehicle removed', onDone: () => setRemoving(null) });
  return (
    <>
      <PageHeader title="Your vehicles"><Button onClick={() => setEditing('new')}><Plus className="size-5" aria-hidden />Add vehicle</Button></PageHeader>
      <Load query={query}>
        {(vehicles) => (vehicles.length === 0 ? <div className="card"><Empty art="car" title="No vehicles yet">Add the vehicle you fill most often. It speeds up every pre-order.</Empty></div> : (
          <ul className="card divide-y divide-line">
            {vehicles.map((v) => {
              const fuel = shop.fuels.find((f) => f.id === v.fuelId);
              return (
                <li key={v.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
                  <VehicleArt type={v.type} className="h-12 w-20 shrink-0" />
                  <div className="min-w-0 flex-1 basis-32">
                    <p className="num text-lg font-semibold">{reg(v.regNo)}</p>
                    <p className="text-ink-2">{[v.label || types[v.type as keyof typeof types], fuel?.name, v.tankCapacity && `${qty(v.tankCapacity, fuel?.unit)} tank`].filter(Boolean).join(', ')}</p>
                  </div>
                  <div className="flex gap-1"><Button variant="ghost" size="sm" onClick={() => setEditing(v)}>Edit</Button><Button variant="ghost" size="sm" onClick={() => setRemoving(v)}>Remove</Button></div>
                </li>
              );
            })}
          </ul>
        ))}
      </Load>
      {editing && <Dialog title={editing === 'new' ? 'Add a vehicle' : 'Edit vehicle'} onClose={() => setEditing(null)}><VehicleForm shop={shop} vehicle={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} /></Dialog>}
      {removing && <Confirm title={`Remove ${reg(removing.regNo)}?`} action="Remove vehicle" busy={remove.isPending} onClose={() => setRemoving(null)} onConfirm={() => remove.mutate(removing.id)}>Past orders for this vehicle are kept.</Confirm>}
    </>
  );
}
