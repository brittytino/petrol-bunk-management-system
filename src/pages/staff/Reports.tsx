import { Star } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, useAction, useApi } from '@/lib/api';
import { day, dayKey, money, qty, shiftDay, statusLabel } from '@/lib/format';
import type { CashEntry, DaySummary, OrderStatus, Shift, ShiftNozzle, ShiftRow, Shop, StockDay, Tank, Unit } from '@/lib/types';
import { Badge, Button, Card, DateRange, Empty, Field, Figure, Figures, Input, Load, Notice, PageHeader, Select, Stat, Tabs, buttonClass, cx } from '@/ui';
import { Difference } from './Shifts';

type Tab = 'day' | 'summary' | 'stock' | 'staff' | 'gst' | 'orders';
const tabs: { value: Tab; label: string }[] = [{ value: 'day', label: 'Day sheet' }, { value: 'summary', label: 'Sales' }, { value: 'stock', label: 'Stock register' }, { value: 'staff', label: 'Shifts and staff' }, { value: 'gst', label: 'GST' }, { value: 'orders', label: 'Pre-orders' }];

export function Reports({ shop }: { shop: Shop }) {
  const [params, setParams] = useSearchParams();
  const tab = tabs.find((t) => t.value === params.get('tab'))?.value ?? 'day';
  const [range, setRange] = useState({ from: `${dayKey().slice(0, 8)}01`, to: dayKey() });
  const query = `from=${range.from}&to=${range.to}`;
  const bar = (csv?: string) => (
    <DateRange {...range} onChange={(from, to) => setRange({ from, to })}>
      <Button variant="secondary" onClick={() => setRange({ from: shiftDay(dayKey(), -6), to: dayKey() })}>7 days</Button>
      <Button variant="secondary" onClick={() => setRange({ from: shiftDay(dayKey(), -29), to: dayKey() })}>30 days</Button>
      {csv && <a className={buttonClass('secondary')} href={`/api/reports/${csv}${csv.includes('?') ? '&' : '?'}${query}&format=csv`}>Download CSV</a>}
      <Button variant="secondary" onClick={() => window.print()}>Print</Button>
    </DateRange>
  );
  return (
    <>
      <PageHeader title="Reports" />
      <Tabs value={tab} onChange={(t) => setParams({ tab: t }, { replace: true })} tabs={tabs} />
      {tab === 'day' && <DaySheet shop={shop} date={params.get('date') ?? dayKey()} setDate={(date) => setParams({ tab: 'day', date }, { replace: true })} />}
      {tab === 'summary' && <>{bar('summary')}<Summary shop={shop} query={query} /></>}
      {tab === 'stock' && <StockRegister query={query} bar={bar} />}
      {tab === 'staff' && <>{bar('shifts')}<StaffReport query={query} /></>}
      {tab === 'gst' && <>{bar('gst')}<Gst query={query} /></>}
      {tab === 'orders' && <>{bar()}<OrdersReport query={query} /></>}
    </>
  );
}

interface DayData {
  summary: DaySummary; shifts: ShiftRow[]; nozzles: (ShiftNozzle & { userName: string; status: Shift['status'] })[]; tanks: StockDay[]; cash: CashEntry[];
  products: { productId: number; name: string; unit: string; qty: number; amount: number }[];
  credit: { kind: 'sale' | 'payment'; amount: number; payMode: string | null; note: string | null; accountName: string; billNo: string | null }[];
  deliveries: { id: number; tankName: string; qty: number; unit: Unit; invoiceNo: string | null }[];
}

function DaySheet({ shop, date, setDate }: { shop: Shop; date: string; setDate: (d: string) => void }) {
  const query = useApi<DayData>(`/reports/day?date=${date}`, { placeholderData: (d) => d });
  return (
    <>
      <div className="no-print mb-4 flex flex-wrap items-end gap-2">
        <Button variant="secondary" onClick={() => setDate(shiftDay(date, -1))}>Previous day</Button>
        <Field label="Date" className="w-40"><Input type="date" max={dayKey()} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></Field>
        <Button variant="secondary" disabled={date >= dayKey()} onClick={() => setDate(shiftDay(date, 1))}>Next day</Button>
        <Button onClick={() => window.print()}>Print</Button>
      </div>
      <Load query={query}>{(d) => {
        const s = d.summary;
        return (
          <div className="space-y-4">
            <div className="hidden print:block"><h2 className="text-xl font-bold">{shop.bunk.name}: day sheet</h2></div>
            <p className="text-lg font-semibold">{day(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
            {d.shifts.some((x) => x.status === 'open') && <Notice>A shift is still open, so this sheet is not final. Open shifts show only the bills entered so far.</Notice>}
            <Card title="Meter readings" flush>{d.nozzles.length ? <table className="table"><thead><tr><th>Nozzle</th><th>Attendant</th><th className="r">Opening</th><th className="r">Closing</th><th className="r">Test</th><th className="r">Sold</th><th className="r">Price</th><th className="r">Value</th></tr></thead><tbody>{d.nozzles.map((n) => <tr key={n.id}><td>{n.nozzleName}, {n.fuelName}</td><td>{n.userName}</td><td className="r">{qty(n.opening, n.unit)}</td><td className="r">{qty(n.closing, n.unit)}</td><td className="r">{n.testQty ? qty(n.testQty, n.unit) : '–'}</td><td className="r">{qty(n.qty, n.unit)}</td><td className="r">{money(n.rate)}</td><td className="r">{money(n.value)}</td></tr>)}</tbody></table> : <Empty art="shift" title="No shifts on this day" />}</Card>
            <div className="grid items-start gap-4 md:grid-cols-2 print:grid-cols-2">
              <Card title="Sales"><Figures>{shop.fuels.filter((f) => s.fuels[f.id]).map((f) => <Figure key={f.id} label={`${f.name}, ${qty(s.fuels[f.id].qty, f.unit)}`}>{money(s.fuels[f.id].value)}</Figure>)}{d.products.map((p) => <Figure key={p.productId} label={`${p.name}, ${p.qty} ${p.unit}`}>{money(p.amount)}</Figure>)}<Figure strong label="Total sales">{money(s.sales)}</Figure></Figures></Card>
              <Card title="How it was paid"><Figures><Figure label="Cash">{money(s.cash)}</Figure><Figure label="UPI">{money(s.upi)}</Figure><Figure label="Card">{money(s.card)}</Figure><Figure label="Khata">{money(s.credit)}</Figure><Figure label="Of this, khata payments taken in shifts">{money(s.receipts)}</Figure><Figure strong label="Cash short or over"><Difference paise={s.difference} /></Figure></Figures></Card>
            </div>
            <Card title="Tanks" flush><table className="table"><thead><tr><th>Tank</th><th className="r">Opening</th><th className="r">Received</th><th className="r">Sold</th><th className="r">Closing</th><th className="r">Dip</th><th className="r">Variation</th></tr></thead><tbody>{d.tanks.map((t) => <tr key={t.tankId}><td>{t.tankName}</td><td className="r">{qty(t.opening, t.unit)}</td><td className="r">{qty(t.received, t.unit)}</td><td className="r">{qty(t.sold, t.unit)}</td><td className="r">{qty(t.closing, t.unit)}</td><td className="r">{qty(t.dip, t.unit)}</td><td className="r">{qty(t.variance, t.unit)}</td></tr>)}</tbody></table></Card>
            <div className="grid items-start gap-4 md:grid-cols-2 print:grid-cols-2">
              <Card title="Khata"><Figures>{d.credit.map((c, i) => <Figure key={i} label={`${c.accountName}${c.kind === 'sale' ? `, bill ${c.billNo}` : `, paid by ${c.payMode === 'upi' ? 'UPI' : c.payMode}`}`}>{c.kind === 'sale' ? money(c.amount) : `−${money(-c.amount)}`}</Figure>)}{!d.credit.length && <p className="text-ink-2">None</p>}</Figures></Card>
              <Card title="Expenses and deposits"><Figures>{d.cash.map((c) => <Figure key={c.id} label={c.kind === 'deposit' ? `Deposit to ${c.category}` : c.category}>{money(c.amount)}</Figure>)}{!d.cash.length && <p className="text-ink-2">None</p>}</Figures></Card>
            </div>
          </div>
        );
      }}</Load>
    </>
  );
}

function Summary({ shop, query }: { shop: Shop; query: string }) {
  const report = useApi<{ days: DaySummary[]; total: DaySummary; openShifts: number }>(`/reports/summary?${query}`, { placeholderData: (d) => d });
  return (
    <Load query={report}>{({ days, total, openShifts }) => {
      const row = (d: DaySummary) => <>{shop.fuels.map((f) => <td key={f.id} className="r">{qty(d.fuels[f.id]?.qty ?? 0, f.unit)}</td>)}<td className="r">{money(d.productValue)}</td><td className="r font-semibold">{money(d.sales)}</td><td className="r">{money(d.cash)}</td><td className="r">{money(d.upi)}</td><td className="r">{money(d.card)}</td><td className="r">{money(d.credit)}</td><td className="r">{money(d.expenses)}</td><td className={cx('r', d.difference < 0 && 'text-bad')}>{money(d.difference)}</td><td className="r">{money(d.profit)}</td></>;
      const active = days.filter((d) => d.sales || d.expenses || d.receipts).reverse();
      return (
        <>
          {openShifts > 0 && <div className="mb-4"><Notice>{openShifts} {openShifts === 1 ? 'shift is' : 'shifts are'} still open in these dates. Their meter sales are not included yet.</Notice></div>}
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4"><Stat label="Total sales" value={money(total.sales)} /><Stat label="Fuel commission" value={money(total.commission)} detail="Set per fuel under Prices" /><Stat label="Product margin" value={money(total.productMargin)} /><Stat label="Estimated profit" value={money(total.profit)} detail={`After ${money(total.expenses)} of expenses`} /></div>
          <Card flush>{active.length ? <table className="table"><thead><tr><th>Date</th>{shop.fuels.map((f) => <th key={f.id} className="r">{f.name}</th>)}<th className="r">Products</th><th className="r">Sales</th><th className="r">Cash</th><th className="r">UPI</th><th className="r">Card</th><th className="r">Khata</th><th className="r">Expenses</th><th className="r">Short or over</th><th className="r">Est. profit</th></tr></thead><tbody>{active.map((d) => <tr key={d.date}><td className="whitespace-nowrap"><Link to={`/staff/reports?tab=day&date=${d.date}`} className="text-cobalt underline">{day(d.date, { day: 'numeric', month: 'short' })}</Link></td>{row(d)}</tr>)}</tbody><tfoot><tr><td>Total</td>{row(total)}</tr></tfoot></table> : <Empty title="No sales in these dates" />}</Card>
        </>
      );
    }}</Load>
  );
}

function StockRegister({ query, bar }: { query: string; bar: (csv?: string) => ReactNode }) {
  const tanks = useApi<Tank[]>('/stock/tanks');
  const [chosen, setChosen] = useState<number | null>(null);
  const tankId = chosen ?? tanks.data?.[0]?.id;
  const report = useApi<{ days: StockDay[] }>(tankId ? `/reports/stock?tankId=${tankId}&${query}` : null, { placeholderData: (d) => d });
  return (
    <>
      {bar(`stock?tankId=${tankId}`)}
      <Field label="Tank" className="no-print mb-4 max-w-xs"><Select value={tankId} onChange={(e) => setChosen(Number(e.target.value))}>{tanks.data?.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select></Field>
      <Load query={report}>{({ days }) => <Card title={`${days[0]?.tankName} register`} flush><table className="table"><thead><tr><th>Date</th><th className="r">Opening</th><th className="r">Received</th><th className="r">Sold</th><th className="r">Corrected</th><th className="r">Closing</th><th className="r">Dip</th><th className="r">Variation</th><th className="r">% of sales</th></tr></thead><tbody>{days.filter((d) => d.opening || d.received || d.sold || d.closing || d.dip !== null).reverse().map((d) => <tr key={d.date}><td className="whitespace-nowrap">{day(d.date, { day: 'numeric', month: 'short' })}</td><td className="r">{qty(d.opening, d.unit)}</td><td className="r">{qty(d.received, d.unit)}</td><td className="r">{qty(d.sold, d.unit)}</td><td className="r">{d.corrected ? qty(d.corrected, d.unit) : '–'}</td><td className="r font-semibold">{qty(d.closing, d.unit)}</td><td className="r">{qty(d.dip, d.unit)}</td><td className="r">{qty(d.variance, d.unit)}</td><td className="r">{d.variancePercent === null ? '–' : `${d.variancePercent}%`}</td></tr>)}</tbody></table></Card>}</Load>
    </>
  );
}

function StaffReport({ query }: { query: string }) {
  const report = useApi<{ shifts: ShiftRow[]; attendants: { userName: string; shifts: number; fuelValue: number; productValue: number; difference: number; short: number }[] }>(`/reports/shifts?${query}`, { placeholderData: (d) => d });
  return (
    <Load query={report}>{({ shifts, attendants }) => (
      <div className="space-y-4">
        <Card title="By attendant" flush>{attendants.length ? <table className="table"><thead><tr><th>Attendant</th><th className="r">Shifts</th><th className="r">Fuel</th><th className="r">Products</th><th className="r">Total short</th><th className="r">Net short or over</th></tr></thead><tbody>{attendants.map((a) => <tr key={a.userName}><td className="font-medium">{a.userName}</td><td className="r">{a.shifts}</td><td className="r">{money(a.fuelValue)}</td><td className="r">{money(a.productValue)}</td><td className="r">{money(-a.short)}</td><td className="r">{money(a.difference)}</td></tr>)}</tbody></table> : <Empty title="No closed shifts in these dates" />}</Card>
        {shifts.length > 0 && <Card title="Shifts" flush><table className="table"><thead><tr><th>Date</th><th>Attendant</th><th className="r">Fuel</th><th className="r">Expected cash</th><th className="r">Counted</th><th>Result</th></tr></thead><tbody>{shifts.map((s) => <tr key={s.id}><td className="whitespace-nowrap">{day(s.businessDate, { day: 'numeric', month: 'short' })}</td><td><Link to={`/staff/shifts/${s.id}`} className="text-cobalt underline">{s.userName}</Link></td><td className="r">{money(s.fuelValue)}</td><td className="r">{money(s.expectedCash)}</td><td className="r">{money(s.cashCounted)}</td><td>{s.status === 'open' ? <Badge tone="signal">Open</Badge> : <Difference paise={s.difference} />}</td></tr>)}</tbody></table></Card>}
      </div>
    )}</Load>
  );
}

function Gst({ query }: { query: string }) {
  const report = useApi<{ hsn: string; gstRate: number; amount: number; taxable: number; cgst: number; sgst: number }[]>(`/reports/gst?${query}`, { placeholderData: (d) => d });
  return (
    <>
      <p className="mb-3 max-w-2xl text-ink-2">Product sales only. Petrol, diesel and CNG are outside GST. Confirm the figures with your accountant before filing.</p>
      <Load query={report}>{(rows) => {
        const sum = (key: 'amount' | 'taxable' | 'cgst' | 'sgst') => money(rows.reduce((s, r) => s + r[key], 0));
        return <Card flush>{rows.length ? <table className="table"><thead><tr><th>HSN</th><th className="r">GST</th><th className="r">Taxable value</th><th className="r">CGST</th><th className="r">SGST</th><th className="r">Total</th></tr></thead><tbody>{rows.map((r) => <tr key={`${r.hsn}-${r.gstRate}`}><td>{r.hsn || 'Not set'}</td><td className="r">{r.gstRate}%</td><td className="r">{money(r.taxable)}</td><td className="r">{money(r.cgst)}</td><td className="r">{money(r.sgst)}</td><td className="r">{money(r.amount)}</td></tr>)}</tbody><tfoot><tr><td colSpan={2}>Total</td><td className="r">{sum('taxable')}</td><td className="r">{sum('cgst')}</td><td className="r">{sum('sgst')}</td><td className="r">{sum('amount')}</td></tr></tfoot></table> : <Empty title="No product sales in these dates" />}</Card>;
      }}</Load>
    </>
  );
}

function OrdersReport({ query }: { query: string }) {
  const report = useApi<{ stats: { status: OrderStatus; count: number }[]; reviews: { id: number; rating: number; review: string | null; reviewHidden: boolean; customerName: string }[] }>(`/reports/orders?${query}`, { placeholderData: (d) => d });
  const hide = useAction(({ id, hidden }: { id: number; hidden: boolean }) => api.post(`/orders/${id}/review`, { hidden }));
  return (
    <Load query={report}>{({ stats, reviews }) => (
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_2fr]">
        <Card title="Pre-orders"><Figures>{stats.map((s) => <Figure key={s.status} label={statusLabel[s.status]}>{s.count}</Figure>)}<Figure strong label="Total">{stats.reduce((a, s) => a + s.count, 0)}</Figure></Figures></Card>
        <Card title="Latest reviews">{reviews.length ? <ul className="-my-3 divide-y divide-line">{reviews.map((r) => <li key={r.id} className="flex items-start justify-between gap-4 py-3"><div><p className="flex items-center gap-1 font-semibold"><Star className="size-4 fill-signal text-signal" aria-hidden />{r.rating} from {r.customerName}{r.reviewHidden && <Badge>Hidden</Badge>}</p>{r.review && <p>{r.review}</p>}</div><Button size="sm" variant="ghost" onClick={() => hide.mutate({ id: r.id, hidden: !r.reviewHidden })}>{r.reviewHidden ? 'Show' : 'Hide'}</Button></li>)}</ul> : <Empty title="No reviews yet" />}</Card>
      </div>
    )}</Load>
  );
}
