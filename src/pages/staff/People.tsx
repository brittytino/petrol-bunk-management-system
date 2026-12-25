import { useState } from 'react';
import { api, useAction, useApi } from '@/lib/api';
import { dateTime, phone } from '@/lib/format';
import type { CreditAccount, Person, Role, User } from '@/lib/types';
import { Badge, Button, Card, Checkbox, Dialog, Empty, Field, Form, Input, Load, PageHeader, Select, Tabs } from '@/ui';

const roles: { value: Exclude<Role, 'customer'>; label: string; can: string }[] = [
  { value: 'attendant', label: 'Attendant', can: 'Queue, bills and their own shift' },
  { value: 'manager', label: 'Manager', can: 'Everything except settings, backups and other managers' },
  { value: 'owner', label: 'Owner', can: 'Everything' },
];

const PasswordNote = ({ name, password, onClose }: { name: string; password: string; onClose: () => void }) => (
  <Dialog title="Temporary password" onClose={onClose}>
    <p className="mb-3">Give this to {name}. It is shown only once, and they choose their own when they sign in.</p>
    <p className="board board-digits mb-4 px-4 py-5 text-center font-mono! text-3xl select-all">{password}</p>
    <Button onClick={onClose}>Done</Button>
  </Dialog>
);

function AddStaff({ user, onDone }: { user: User; onDone: (name: string, password: string) => void }) {
  const [p, setP] = useState({ name: '', phone: '', role: 'attendant' as Role });
  const save = useAction(() => api.post<{ temporaryPassword: string }>('/users', p), { onDone: (r) => onDone(p.name, r.temporaryPassword) });
  return (
    <Form onSubmit={() => save.mutate()}>
      <Field label="Name"><Input required maxLength={80} value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></Field>
      <Field label="Mobile number" hint="They sign in with this"><Input required type="tel" value={p.phone} onChange={(e) => setP({ ...p, phone: e.target.value })} /></Field>
      <Field label="Role" hint={roles.find((r) => r.value === p.role)?.can}><Select value={p.role} onChange={(e) => setP({ ...p, role: e.target.value as Role })}>{roles.filter((r) => user.role === 'owner' || r.value === 'attendant').map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</Select></Field>
      <Button type="submit" busy={save.isPending}>Add and show password</Button>
    </Form>
  );
}

function EditPerson({ person, user, onClose, onPassword }: { person: Person; user: User; onClose: () => void; onPassword: (name: string, password: string) => void }) {
  const accounts = useApi<CreditAccount[]>(person.role === 'customer' ? '/credit' : null);
  const [p, setP] = useState({ name: person.name, active: person.active, role: person.role, creditAccountId: person.creditAccountId });
  const self = person.id === user.id;
  const save = useAction(() => api.patch(`/users/${person.id}`, person.role === 'customer' ? { name: p.name, active: p.active, creditAccountId: p.creditAccountId } : { name: p.name, active: p.active, role: p.role }), { done: 'Saved', onDone: onClose });
  const reset = useAction(() => api.post<{ temporaryPassword: string }>(`/users/${person.id}/reset-password`), { onDone: (r) => onPassword(person.name, r.temporaryPassword) });
  return (
    <Form onSubmit={() => save.mutate()}>
      <Field label="Name"><Input required maxLength={80} value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></Field>
      {person.role === 'customer' ? (
        <Field label="Khata account" hint="Lets this customer pre-order on credit and see the statement"><Select value={p.creditAccountId ?? ''} onChange={(e) => setP({ ...p, creditAccountId: Number(e.target.value) || null })}><option value="">None</option>{accounts.data?.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
      ) : user.role === 'owner' && !self && <Field label="Role" hint={roles.find((r) => r.value === p.role)?.can}><Select value={p.role} onChange={(e) => setP({ ...p, role: e.target.value as Role })}>{roles.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</Select></Field>}
      {!self && <Checkbox label="Can sign in" hint="Turning this off signs them out everywhere" checked={p.active} onChange={(e) => setP({ ...p, active: e.target.checked })} />}
      <div className="flex flex-wrap gap-2"><Button type="submit" busy={save.isPending}>Save</Button>{!self && <Button variant="secondary" busy={reset.isPending} onClick={() => reset.mutate()}>Reset password</Button>}</div>
    </Form>
  );
}

export function People({ user }: { user: User }) {
  const [type, setType] = useState<'staff' | 'customer'>('staff');
  const [search, setSearch] = useState('');
  const query = useApi<Person[]>(`/users?type=${type}&search=${encodeURIComponent(search)}`, { placeholderData: (d) => d });
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Person | null>(null);
  const [password, setPassword] = useState<{ name: string; password: string } | null>(null);
  const showPassword = (name: string, value: string) => { setAdding(false); setEditing(null); setPassword({ name, password: value }); };
  const canEdit = (p: Person) => user.role === 'owner' || p.role === 'attendant' || p.role === 'customer';
  return (
    <>
      <PageHeader title="People"><Button onClick={() => setAdding(true)}>Add staff</Button></PageHeader>
      <Tabs value={type} onChange={setType} tabs={[{ value: 'staff', label: 'Staff' }, { value: 'customer', label: 'Customers' }]} />
      <Field label="Search" className="mb-4 max-w-xs"><Input type="search" placeholder="Name or number" value={search} onChange={(e) => setSearch(e.target.value)} /></Field>
      <Load query={query}>{(rows) => <Card flush>{rows.length ? (
        <table className="table"><thead><tr><th>Name</th><th>Mobile</th><th>{type === 'staff' ? 'Role' : 'Orders'}</th><th>{type === 'staff' ? 'Last sign-in' : 'Khata'}</th><th /></tr></thead>
          <tbody>{rows.map((p) => <tr key={p.id}><td className="font-medium">{p.name} {!p.active && <Badge tone="bad">Disabled</Badge>}</td><td className="num whitespace-nowrap">{phone(p.phone)}</td><td>{p.role === 'customer' ? `${p.completedOrders} filled${p.missedOrders ? `, ${p.missedOrders} missed` : ''}` : <span className="capitalize">{p.role}</span>}</td><td className="whitespace-nowrap">{type === 'staff' ? (p.lastLoginAt ? dateTime(p.lastLoginAt) : 'Never') : p.creditAccountName ?? '–'}</td><td className="r">{canEdit(p) && <Button size="sm" variant="ghost" onClick={() => setEditing(p)}>Edit</Button>}</td></tr>)}</tbody></table>
      ) : <Empty art="people" title={type === 'staff' ? 'No staff match' : 'No customers yet'}>{type === 'customer' && 'Customers create their own accounts from the public page.'}</Empty>}</Card>}</Load>
      {adding && <Dialog title="Add staff" onClose={() => setAdding(false)}><AddStaff user={user} onDone={showPassword} /></Dialog>}
      {editing && <Dialog title={editing.name} onClose={() => setEditing(null)}><EditPerson person={editing} user={user} onClose={() => setEditing(null)} onPassword={showPassword} /></Dialog>}
      {password && <PasswordNote {...password} onClose={() => setPassword(null)} />}
    </>
  );
}
