import { useState } from 'react';
import { api, useAction, useApi } from '@/lib/api';
import type { Bunk, PreorderRules } from '@/lib/types';
import { Button, Card, Checkbox, Field, Form, Input, Load, NumberInput, PageHeader, QtyInput, Select } from '@/ui';

function BunkForm({ bunk }: { bunk: Bunk }) {
  const [b, setB] = useState(bunk);
  const [services, setServices] = useState(bunk.services.join(', '));
  const [position, setPosition] = useState(bunk.latitude !== null ? `${bunk.latitude}, ${bunk.longitude}` : '');
  const save = useAction(() => {
    const [latitude, longitude] = position.split(',').map((v) => Number.parseFloat(v));
    return api.put('/settings/bunk', { ...b, latitude: Number.isFinite(latitude) && Number.isFinite(longitude) ? latitude : null, longitude: Number.isFinite(latitude) && Number.isFinite(longitude) ? longitude : null, services: services.split(',').map((s) => s.trim()).filter(Boolean) });
  }, { done: 'Bunk details saved' });
  const text = (key: keyof Bunk, label: string, options: { required?: boolean; hint?: string; placeholder?: string; className?: string } = {}) => (
    <Field label={label} optional={!options.required} hint={options.hint} className={options.className}><Input required={options.required} placeholder={options.placeholder} value={(b[key] as string | null) ?? ''} onChange={(e) => setB({ ...b, [key]: e.target.value })} /></Field>
  );
  return (
    <Form onSubmit={() => save.mutate()}>
      <div className="grid gap-4 sm:grid-cols-2">
        {text('name', 'Bunk name', { required: true })}{text('company', 'Oil company')}
        {text('address', 'Address', { required: true, className: 'sm:col-span-2' })}
        {text('city', 'City or town', { required: true })}{text('state', 'State')}{text('pincode', 'PIN code')}
        <Field label="Map position" optional hint="Latitude, longitude. In Google Maps, press and hold on the bunk to copy it."><Input placeholder="11.0168, 76.9558" pattern="\s*-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?\s*" title="Two numbers separated by a comma" value={position} onChange={(e) => setPosition(e.target.value)} /></Field>
        {text('phone', 'Contact number', { required: true })}{text('whatsapp', 'WhatsApp number')}{text('email', 'Email')}
        {text('upiId', 'UPI ID', { placeholder: 'name@bank', hint: 'For payment QR codes at the pump' })}{text('gstin', 'GSTIN')}{text('dealerCode', 'Dealer code')}
        <Field label="Services" optional hint="Separate with commas" className="sm:col-span-2"><Input placeholder="Free air, Toilets, Drinking water, Puncture shop" value={services} onChange={(e) => setServices(e.target.value)} /></Field>
        {text('receiptNote', 'Line at the end of bills', { className: 'sm:col-span-2' })}
      </div>
      <Checkbox label="Open 24 hours" checked={b.open24} onChange={(e) => setB({ ...b, open24: e.target.checked })} />
      {!b.open24 && <div className="grid grid-cols-2 gap-4"><Field label="Opens"><Input type="time" required value={b.openTime} onChange={(e) => setB({ ...b, openTime: e.target.value })} /></Field><Field label="Closes"><Input type="time" required value={b.closeTime} onChange={(e) => setB({ ...b, closeTime: e.target.value })} /></Field></div>}
      <Button type="submit" busy={save.isPending}>Save bunk details</Button>
    </Form>
  );
}

function RulesForm({ rules }: { rules: PreorderRules }) {
  const [r, setR] = useState(rules);
  const save = useAction(() => api.put('/settings/preorder', r), { done: 'Pre-order rules saved' });
  return (
    <Form onSubmit={() => save.mutate()}>
      <Checkbox label="Take pre-orders" hint="Turn off during a shortage or a rush" checked={r.enabled} onChange={(e) => setR({ ...r, enabled: e.target.checked })} />
      <Checkbox label="Confirm orders automatically" hint="Orders within stock and slot limits are accepted without waiting for staff" checked={r.autoAccept} onChange={(e) => setR({ ...r, autoAccept: e.target.checked })} />
      <div className="grid grid-cols-2 gap-4">
        <Field label="Pickup slots of"><Select value={r.slotMinutes} onChange={(e) => setR({ ...r, slotMinutes: Number(e.target.value) as 15 })}>{[15, 30, 60].map((m) => <option key={m} value={m}>{m} minutes</option>)}</Select></Field>
        <Field label="Orders per slot"><NumberInput required value={r.slotCapacity} onChange={(v) => setR({ ...r, slotCapacity: v ?? 0 })} /></Field>
        <Field label="Smallest order"><QtyInput required value={r.minQty} onChange={(v) => setR({ ...r, minQty: v ?? 0 })} /></Field>
        <Field label="Largest order"><QtyInput required value={r.maxQty} onChange={(v) => setR({ ...r, maxQty: v ?? 0 })} /></Field>
        <Field label="Days ahead" hint="0 means today only"><NumberInput required value={r.daysAhead} onChange={(v) => setR({ ...r, daysAhead: v ?? 0 })} /></Field>
        <Field label="Open orders per customer"><NumberInput required value={r.maxActive} onChange={(v) => setR({ ...r, maxActive: v ?? 0 })} /></Field>
        <Field label="Hold after the slot ends" hint="Then a no-show expires"><NumberInput required suffix="min" value={r.graceMinutes} onChange={(v) => setR({ ...r, graceMinutes: v ?? 0 })} /></Field>
      </div>
      <Button type="submit" busy={save.isPending}>Save rules</Button>
    </Form>
  );
}

export function SettingsPage() {
  const query = useApi<{ bunk: Bunk; preorder: PreorderRules }>('/settings');
  return <><PageHeader title="Settings" /><Load query={query}>{(s) => <div className="grid items-start gap-4 xl:grid-cols-2"><Card title="Bunk details"><BunkForm bunk={s.bunk} /></Card><Card title="Pre-orders"><RulesForm rules={s.preorder} /></Card></div>}</Load></>;
}
