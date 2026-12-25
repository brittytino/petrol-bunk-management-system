import { useState } from 'react';
import { api, useAction, useApi } from '@/lib/api';
import { dateTime, money } from '@/lib/format';
import type { Product } from '@/lib/types';
import { Badge, Button, Card, Checkbox, Choices, Dialog, Empty, Field, Form, Input, Load, MoneyInput, NumberInput, PageHeader, Select } from '@/ui';

function ProductForm({ product, onDone }: { product?: Product; onDone: () => void }) {
  const [p, setP] = useState({ name: product?.name ?? '', unit: product?.unit ?? 'pc', hsn: product?.hsn ?? '', gstRate: product?.gstRate ?? 18, price: product?.price ?? null, cost: product?.cost ?? null, lowLevel: product?.lowLevel ?? null, stock: null as number | null, active: product?.active ?? true });
  const body = { ...p, cost: p.cost ?? 0, lowLevel: p.lowLevel ?? 0, stock: p.stock ?? 0 };
  const save = useAction(() => (product ? api.put(`/products/${product.id}`, body) : api.post('/products', body)), { done: 'Product saved', onDone });
  return (
    <Form onSubmit={() => save.mutate()}>
      <Field label="Name"><Input required maxLength={100} placeholder="Engine oil 20W-40, 1 L" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Selling price" hint="Including GST"><MoneyInput required value={p.price} onChange={(price) => setP({ ...p, price })} /></Field>
        <Field label="Buying price" optional hint="Including GST, for the profit estimate"><MoneyInput value={p.cost} onChange={(cost) => setP({ ...p, cost })} /></Field>
        <Field label="GST"><Select value={p.gstRate} onChange={(e) => setP({ ...p, gstRate: Number(e.target.value) })}>{[0, 5, 12, 18, 28, 40].map((r) => <option key={r} value={r}>{r}%</option>)}</Select></Field>
        <Field label="HSN code" optional><Input inputMode="numeric" maxLength={12} value={p.hsn} onChange={(e) => setP({ ...p, hsn: e.target.value })} /></Field>
        <Field label="Unit"><Input required maxLength={20} value={p.unit} onChange={(e) => setP({ ...p, unit: e.target.value })} /></Field>
        <Field label="Reorder level"><NumberInput value={p.lowLevel} onChange={(lowLevel) => setP({ ...p, lowLevel })} placeholder="0" /></Field>
        {!product && <Field label="In stock now"><NumberInput value={p.stock} onChange={(stock) => setP({ ...p, stock })} placeholder="0" /></Field>}
      </div>
      {product && <Checkbox label="On sale" hint="Turn off to hide it from the billing screen" checked={p.active} onChange={(e) => setP({ ...p, active: e.target.checked })} />}
      <Button type="submit" busy={save.isPending}>Save product</Button>
    </Form>
  );
}

function StockForm({ product, onDone }: { product: Product; onDone: () => void }) {
  const [kind, setKind] = useState<'purchase' | 'more' | 'less'>('purchase');
  const [count, setCount] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const moves = useApi<{ id: number; kind: string; qty: number; balanceAfter: number; note: string | null; billNo: string | null; createdAt: string }[]>(`/products/${product.id}/movements`);
  const save = useAction(() => api.post(`/products/${product.id}/stock`, { kind: kind === 'purchase' ? 'purchase' : 'adjust', qty: kind === 'less' ? -(count ?? 0) : count, note }), { done: 'Stock updated', onDone });
  const names: Record<string, string> = { opening: 'Opening', purchase: 'Purchase', sale: 'Sale', void: 'Cancelled bill', adjust: 'Correction' };
  return (
    <>
      <Form onSubmit={() => save.mutate()}>
        <p>{product.stock} {product.unit} in stock.</p>
        <Choices legend="What happened" value={kind} onChange={setKind} columns="grid-cols-3" options={[{ value: 'purchase', label: 'Bought' }, { value: 'less', label: 'Lost or damaged' }, { value: 'more', label: 'Found more' }]} />
        <Field label="Quantity"><NumberInput required value={count} onChange={setCount} /></Field>
        <Field label={kind === 'purchase' ? 'Supplier or bill number' : 'Reason'} optional={kind === 'purchase'}><Input required={kind !== 'purchase'} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <Button type="submit" busy={save.isPending}>Update stock</Button>
      </Form>
      {!!moves.data?.length && <div className="mt-5 max-h-72 overflow-auto border-t border-line pt-3"><table className="table"><thead><tr><th>When</th><th>Entry</th><th className="r">Change</th><th className="r">Stock</th></tr></thead><tbody>{moves.data.map((m) => <tr key={m.id}><td className="whitespace-nowrap">{dateTime(m.createdAt)}</td><td>{names[m.kind]}{(m.billNo ?? m.note) && <span className="block text-sm text-ink-2">{m.billNo ?? m.note}</span>}</td><td className="r">{m.qty > 0 && '+'}{m.qty}</td><td className="r">{m.balanceAfter}</td></tr>)}</tbody></table></div>}
    </>
  );
}

export function Products() {
  const query = useApi<Product[]>('/products');
  const [editing, setEditing] = useState<Product | 'new' | null>(null);
  const [stocking, setStocking] = useState<Product | null>(null);
  return (
    <>
      <PageHeader title="Products" note="Engine oil, coolant, distilled water and anything else you sell"><Button onClick={() => setEditing('new')}>Add product</Button></PageHeader>
      <Load query={query}>{(rows) => <Card flush>{rows.length ? (
        <table className="table"><thead><tr><th>Product</th><th className="r">Price</th><th className="r">GST</th><th className="r">Stock</th><th /></tr></thead>
          <tbody>{rows.map((p) => <tr key={p.id} className={p.active ? '' : 'text-ink-3'}><td className="min-w-40 font-medium">{p.name} {!p.active && <Badge>Not on sale</Badge>}</td><td className="r">{money(p.price)}</td><td className="r">{p.gstRate}%</td><td className="r">{p.stock} {p.unit}{p.active && p.stock <= p.lowLevel && <span className="ml-2"><Badge tone="warn">Low</Badge></span>}</td><td className="r"><Button variant="ghost" size="sm" onClick={() => setStocking(p)}>Stock</Button><Button variant="ghost" size="sm" onClick={() => setEditing(p)}>Edit</Button></td></tr>)}</tbody></table>
      ) : <Empty art="bottle" title="No products yet">Add what you sell besides fuel. It then shows on the billing screen.</Empty>}</Card>}</Load>
      {editing && <Dialog title={editing === 'new' ? 'Add a product' : 'Edit product'} onClose={() => setEditing(null)}><ProductForm product={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} /></Dialog>}
      {stocking && <Dialog title={stocking.name} onClose={() => setStocking(null)}><StockForm product={stocking} onDone={() => setStocking(null)} /></Dialog>}
    </>
  );
}
