import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SplitScreen } from '@/art/SplitScreen';
import { api, useAction } from '@/lib/api';
import type { Unit } from '@/lib/types';
import { FUEL_COLORS } from '@/lib/fuelColors';
import { Button, Checkbox, Field, Form, Input, MoneyInput, Notice, NumberInput, QtyInput, Select } from '@/ui';

interface FuelRow { key: number; name: string; unit: Unit; price: number | null; color: string; tankCapacity: number | null; stock: number | null; nozzles: number | null }
const row = (key: number, name: string, unit: Unit = 'L'): FuelRow => ({ key, name, unit, price: null, color: FUEL_COLORS[key % FUEL_COLORS.length].value, tankCapacity: null, stock: null, nozzles: 2 });

export default function Setup() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [code, setCode] = useState('');
  const [owner, setOwner] = useState({ name: '', phone: '', password: '' });
  const [bunk, setBunk] = useState({ name: '', company: '', address: '', city: '', state: '', pincode: '', phone: '', upiId: '', open24: false, openTime: '06:00', closeTime: '22:00' });
  const [fuels, setFuels] = useState([row(0, 'Petrol'), row(1, 'Diesel')]);
  const save = useAction(() => api.post('/setup', { code, owner, bunk: { ...bunk, services: [] }, fuels: fuels.map((f) => ({ ...f, key: undefined, stock: f.stock ?? 0 })) }), { quiet: true, onDone: () => navigate('/staff', { replace: true }) });
  const edit = (key: number, patch: Partial<FuelRow>) => setFuels(fuels.map((f) => (f.key === key ? { ...f, ...patch } : f)));
  const steps = ['Owner', 'Bunk', 'Fuels'];

  return (
    <SplitScreen wide>
      <img src="/icon.svg" alt="" className="mb-4 size-12" />
      <h1 className="display text-4xl sm:text-5xl">Set up your bunk</h1>
      <p className="mt-1 mb-6 text-ink-2">Step {step} of 3: {steps[step - 1]}</p>
      <div>
        {step === 1 && (
          <Form onSubmit={() => setStep(2)}>
            <Field label="Setup code" hint="Printed in the server log when it starts. With Docker, run: docker compose logs bunk"><Input required value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" autoCapitalize="characters" /></Field>
            <Field label="Your name"><Input required autoComplete="name" value={owner.name} onChange={(e) => setOwner({ ...owner, name: e.target.value })} /></Field>
            <Field label="Your mobile number" hint="You sign in with this number"><Input required type="tel" autoComplete="username" value={owner.phone} onChange={(e) => setOwner({ ...owner, phone: e.target.value })} /></Field>
            <Field label="Password" hint="At least 8 characters"><Input required type="password" minLength={8} autoComplete="new-password" value={owner.password} onChange={(e) => setOwner({ ...owner, password: e.target.value })} /></Field>
            <Button type="submit">Next: bunk details</Button>
          </Form>
        )}
        {step === 2 && (
          <Form onSubmit={() => setStep(3)}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Bunk name"><Input required value={bunk.name} onChange={(e) => setBunk({ ...bunk, name: e.target.value })} /></Field>
              <Field label="Oil company" optional><Input placeholder="IndianOil, HP, BPCL" value={bunk.company} onChange={(e) => setBunk({ ...bunk, company: e.target.value })} /></Field>
              <Field label="Address" className="sm:col-span-2"><Input required value={bunk.address} onChange={(e) => setBunk({ ...bunk, address: e.target.value })} /></Field>
              <Field label="City or town"><Input required value={bunk.city} onChange={(e) => setBunk({ ...bunk, city: e.target.value })} /></Field>
              <Field label="PIN code" optional><Input inputMode="numeric" maxLength={6} value={bunk.pincode} onChange={(e) => setBunk({ ...bunk, pincode: e.target.value })} /></Field>
              <Field label="Contact number for customers"><Input required type="tel" value={bunk.phone} onChange={(e) => setBunk({ ...bunk, phone: e.target.value })} /></Field>
              <Field label="UPI ID" optional hint="For payment QR codes at the pump"><Input placeholder="name@bank" value={bunk.upiId} onChange={(e) => setBunk({ ...bunk, upiId: e.target.value })} /></Field>
            </div>
            <Checkbox label="Open 24 hours" checked={bunk.open24} onChange={(e) => setBunk({ ...bunk, open24: e.target.checked })} />
            {!bunk.open24 && (
              <div className="grid grid-cols-2 gap-4">
                <Field label="Opens"><Input type="time" required value={bunk.openTime} onChange={(e) => setBunk({ ...bunk, openTime: e.target.value })} /></Field>
                <Field label="Closes"><Input type="time" required value={bunk.closeTime} onChange={(e) => setBunk({ ...bunk, closeTime: e.target.value })} /></Field>
              </div>
            )}
            <div className="flex gap-2"><Button variant="secondary" onClick={() => setStep(1)}>Back</Button><Button type="submit">Next: fuels</Button></div>
          </Form>
        )}
        {step === 3 && (
          <Form onSubmit={() => save.mutate()}>
            <p className="text-ink-2">Each fuel gets one tank for now. You can add tanks, rename nozzles and enter meter readings under Pumps and tanks.</p>
            {fuels.map((f) => (
              <fieldset key={f.key} className="relative rounded-lg border border-line p-4 pl-6">
                <span className="absolute inset-y-0 left-0 w-2 rounded-l-lg" style={{ background: f.color }} aria-hidden />
                <legend className="sr-only">{f.name || 'New fuel'}</legend>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Fuel"><Input required value={f.name} onChange={(e) => edit(f.key, { name: e.target.value })} /></Field>
                  <Field label="Sold in"><Select value={f.unit} onChange={(e) => edit(f.key, { unit: e.target.value as Unit })}><option value="L">Litres</option><option value="kg">Kilograms (CNG)</option></Select></Field>
                  <Field label={`Price per ${f.unit}`}><MoneyInput required value={f.price} onChange={(price) => edit(f.key, { price })} /></Field>
                  <Field label="Tank capacity"><QtyInput required suffix={f.unit} value={f.tankCapacity} onChange={(tankCapacity) => edit(f.key, { tankCapacity })} /></Field>
                  <Field label="In the tank now"><QtyInput required suffix={f.unit} value={f.stock} onChange={(stock) => edit(f.key, { stock })} /></Field>
                  <Field label="Nozzles"><NumberInput required value={f.nozzles} onChange={(nozzles) => edit(f.key, { nozzles })} /></Field>
                </div>
                {fuels.length > 1 && <Button variant="ghost" size="sm" className="mt-3 -ml-3" onClick={() => setFuels(fuels.filter((x) => x.key !== f.key))}><Trash2 className="size-4" aria-hidden />Remove {f.name || 'fuel'}</Button>}
              </fieldset>
            ))}
            <Button variant="secondary" onClick={() => setFuels([...fuels, row(Math.max(...fuels.map((f) => f.key)) + 1, '')])}><Plus className="size-4" aria-hidden />Add a fuel</Button>
            {save.error && <Notice tone="bad">{save.error.message}</Notice>}
            <div className="flex gap-2 border-t border-line pt-4"><Button variant="secondary" onClick={() => setStep(save.error?.status === 403 ? 1 : 2)}>Back</Button><Button type="submit" busy={save.isPending}>Finish setup</Button></div>
          </Form>
        )}
      </div>
    </SplitScreen>
  );
}
