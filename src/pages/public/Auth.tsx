import { useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api, useAction } from '@/lib/api';
import type { Shop } from '@/lib/types';
import { Button, Field, Form, Input, Notice } from '@/ui';

const Shell = ({ title, children }: { title: string; children: ReactNode }) => (
  <main className="mx-auto max-w-md px-4 py-10 sm:py-20">
    <Link to="/" className="mb-6 flex items-center gap-2.5 font-semibold"><img src="/icon.svg" alt="" className="size-9" />Back to prices</Link>
    <div className="card p-5 sm:p-7"><h1 className="mb-5 text-2xl font-bold">{title}</h1>{children}</div>
  </main>
);
const PhoneField = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
  <Field label="Mobile number"><Input type="tel" inputMode="tel" autoComplete="username" placeholder="10 digits" required value={value} onChange={(e) => onChange(e.target.value)} /></Field>
);

export function Login({ shop }: { shop: Shop }) {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const { state } = useLocation();
  const login = useAction(() => api.post('/auth/login', { phone, password }), { quiet: true });
  return (
    <Shell title="Sign in">
      <Form onSubmit={() => login.mutate()}>
        {login.error && <Notice tone="bad">{login.error.message}</Notice>}
        <PhoneField value={phone} onChange={setPhone} />
        <Field label="Password"><Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <Button type="submit" className="w-full" busy={login.isPending}>Sign in</Button>
      </Form>
      <p className="mt-5">New here? <Link to="/register" state={state} className="font-semibold text-petrol underline">Create an account</Link></p>
      <p className="mt-1 text-sm text-ink-2">Forgot your password? Ask at the counter or call {shop.bunk.phone} for a temporary one.</p>
    </Shell>
  );
}

export function Register({ shop }: { shop: Shop }) {
  const [form, setForm] = useState({ name: '', phone: '', email: '', password: '' });
  const { state } = useLocation();
  const set = (patch: Partial<typeof form>) => setForm({ ...form, ...patch });
  const register = useAction(() => api.post('/auth/register', form), { quiet: true });
  return (
    <Shell title="Create an account">
      <Form onSubmit={() => register.mutate()}>
        {register.error && <Notice tone="bad">{register.error.message}</Notice>}
        <Field label="Your name"><Input autoComplete="name" required maxLength={80} value={form.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <PhoneField value={form.phone} onChange={(phone) => set({ phone })} />
        <Field label="Email" optional><Input type="email" autoComplete="email" value={form.email} onChange={(e) => set({ email: e.target.value })} /></Field>
        <Field label="Password" hint="At least 8 characters"><Input type="password" autoComplete="new-password" minLength={8} required value={form.password} onChange={(e) => set({ password: e.target.value })} /></Field>
        <Button type="submit" className="w-full" busy={register.isPending}>Create account</Button>
        <p className="text-sm text-ink-2">{shop.bunk.name} uses your number and vehicle details to prepare your orders.</p>
      </Form>
      <p className="mt-5">Already have an account? <Link to="/login" state={state} className="font-semibold text-petrol underline">Sign in</Link></p>
    </Shell>
  );
}

export function PasswordForm({ onDone }: { onDone?: () => void }) {
  const blank = { current: '', password: '' };
  const [form, setForm] = useState(blank);
  const change = useAction(() => api.post('/auth/password', form), { quiet: true, done: 'Password changed. Other devices are signed out.', onDone: () => { setForm(blank); onDone?.(); } });
  return (
    <Form onSubmit={() => change.mutate()}>
      {change.error && <Notice tone="bad">{change.error.message}</Notice>}
      <Field label="Current password"><Input type="password" autoComplete="current-password" required value={form.current} onChange={(e) => setForm({ ...form, current: e.target.value })} /></Field>
      <Field label="New password" hint="At least 8 characters"><Input type="password" autoComplete="new-password" minLength={8} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
      <Button type="submit" busy={change.isPending}>Change password</Button>
    </Form>
  );
}

export function ChangePassword({ forced }: { forced?: boolean }) {
  const logout = useAction(() => api.post('/auth/logout'));
  return (
    <main className="mx-auto max-w-md px-4 py-10 sm:py-20">
      <div className="card p-5 sm:p-7">
        <h1 className="mb-1 text-2xl font-bold">Choose your own password</h1>
        {forced && <p className="mb-5 text-ink-2">You signed in with a temporary password. Enter it once more, then set one only you know.</p>}
        <PasswordForm />
      </div>
      <Button variant="ghost" className="mt-3" onClick={() => logout.mutate()}>Sign out</Button>
    </main>
  );
}
