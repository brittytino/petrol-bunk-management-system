import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, useAction, useApi } from '@/lib/api';
import { dateTime, dayKey, money, payModeLabel, reg, whatsappLink } from '@/lib/format';
import { isAtLeast } from '@/lib/session';
import type { Sale, SaleRow, Shop, User } from '@/lib/types';
import { Badge, Button, Card, Confirm, DateRange, Empty, Field, Input, Load, PageHeader, buttonClass, cx } from '@/ui';
import { Bill } from '@/ui/Bill';

export function BillTable({ rows }: { rows: SaleRow[] }) {
  if (!rows.length) return <Empty art="receipt" title="No bills here" />;
  return (
    <table className="table"><thead><tr><th>Bill</th><th>Items</th><th>Vehicle</th><th>Paid by</th><th className="r">Total</th></tr></thead>
      <tbody>{rows.map((s) => (
        <tr key={s.id} className={cx(s.voidedAt && 'text-ink-3')}>
          <td className="whitespace-nowrap"><Link to={`/staff/bills/${s.id}`} className="num font-semibold text-cobalt underline">{s.billNo}</Link><br /><span className="text-sm text-ink-2">{dateTime(s.createdAt)}</span></td>
          <td className="min-w-40">{s.summary}</td><td className="num whitespace-nowrap">{reg(s.vehicleReg)}</td>
          <td>{payModeLabel[s.payMode]}{s.creditAccountName && <span className="block text-sm text-ink-2">{s.creditAccountName}</span>}</td>
          <td className="r">{s.voidedAt ? <><span className="line-through">{money(s.total)}</span><br /><Badge tone="bad">Cancelled</Badge></> : money(s.total)}</td>
        </tr>
      ))}</tbody></table>
  );
}

export function Bills({ user }: { user: User }) {
  const [range, setRange] = useState({ from: dayKey(), to: dayKey() });
  const [search, setSearch] = useState('');
  const query = useApi<{ total: number; amount: number; rows: SaleRow[] }>(`/sales?from=${range.from}&to=${range.to}&limit=500${search && `&search=${encodeURIComponent(search)}`}`, { placeholderData: (d) => d });
  return (
    <>
      <PageHeader title="Bills" note={isAtLeast(user, 'manager') ? undefined : 'Bills from your own shifts'} />
      <DateRange {...range} onChange={(from, to) => setRange({ from, to })}><Field label="Search" className="w-56"><Input type="search" placeholder="Bill, vehicle or name" value={search} onChange={(e) => setSearch(e.target.value)} /></Field></DateRange>
      <Load query={query}>{({ rows, total, amount }) => <><p className="mb-2 text-ink-2">{total} {total === 1 ? 'bill' : 'bills'}, {money(amount)}{total > rows.length && `. Showing the latest ${rows.length}.`}</p><Card flush><BillTable rows={rows} /></Card></>}</Load>
    </>
  );
}

export function BillPage({ shop, user }: { shop: Shop; user: User }) {
  const { id } = useParams();
  const query = useApi<Sale>(`/sales/${id}`);
  const [cancelling, setCancelling] = useState(false);
  const cancel = useAction((reason: string) => api.post(`/sales/${id}/void`, { reason }), { done: 'Bill cancelled', onDone: () => setCancelling(false) });
  return (
    <Load query={query}>{(sale) => (
      <>
        <PageHeader title={`Bill ${sale.billNo}`} back={{ to: '/staff/bills', label: 'Bills' }}>
          <Button onClick={() => window.print()}>Print</Button>
          {sale.customerPhone && <a className={buttonClass('secondary')} target="_blank" rel="noreferrer" href={whatsappLink(sale.customerPhone, `${shop.bunk.name}\nBill ${sale.billNo}\n${sale.items.map((i) => `${i.name}: ${money(i.amount)}`).join('\n')}\nTotal: ${money(sale.total)}\nThank you.`)}>Send on WhatsApp</a>}
          {!sale.voidedAt && isAtLeast(user, 'manager') && <Button variant="ghost" onClick={() => setCancelling(true)}>Cancel bill</Button>}
        </PageHeader>
        <Bill sale={sale} bunk={shop.bunk} />
        {cancelling && <Confirm title={`Cancel bill ${sale.billNo}?`} askReason="Reason" action="Cancel bill" busy={cancel.isPending} onClose={() => setCancelling(false)} onConfirm={(r) => cancel.mutate(r)}>Stock and credit go back to where they were. The bill number stays in the records, marked cancelled. This works only while the shift is open.</Confirm>}
      </>
    )}</Load>
  );
}
