import { useId } from 'react';
import { Link } from 'react-router-dom';
import { useApi } from '@/lib/api';
import { dateTime, day, money, moneyWhole, qty } from '@/lib/format';
import type { Dashboard, Shop, Tank } from '@/lib/types';
import { ButtonLink, Card, Figure, Figures, Load, Notice, PageHeader, Stat, cx } from '@/ui';
import { SalesChart } from '@/ui/SalesChart';

/** A tank drawn upright, filled to its live level, with the reorder mark. */
export function TankGauge({ tank }: { tank: Tank }) {
  const percent = Math.max(0, Math.min(100, (tank.level / tank.capacity) * 100));
  const surface = 110 - percent * 0.98;
  const id = useId();
  const low = tank.level <= tank.lowLevel;
  return (
    <div className="flex items-stretch gap-4">
      <svg viewBox="0 0 72 112" className="h-28 w-[4.5rem] shrink-0" role="img" aria-label={`${tank.name} is ${Math.round(percent)}% full`}>
        <defs><clipPath id={id}><rect x="6" y="12" width="60" height="98" rx="14" /></clipPath></defs>
        <rect x="27" y="2" width="18" height="12" rx="3" fill="#111" />
        <g clipPath={`url(#${id})`}>
          <rect x="6" y="12" width="60" height="98" fill={tank.color} opacity="0.13" />
          <path d={`M6 ${surface}q15 -5 30 0t30 0V112H6z`} fill={tank.color} />
          <rect x="14" y="12" width="7" height="98" fill="#fff" opacity="0.28" />
          <path d={`M6 ${110 - (tank.lowLevel / tank.capacity) * 98}h60`} stroke="#111" strokeWidth="2" strokeDasharray="5 4" />
        </g>
        <rect x="6" y="12" width="60" height="98" rx="14" fill="none" stroke="#111" strokeWidth="2.5" />
      </svg>
      <div className="min-w-0">
        <p className="font-semibold">{tank.name}</p>
        <p className="display text-2xl">{qty(tank.level, tank.unit, 0)}</p>
        <p className="text-sm text-ink-2">{Math.round(percent)}% of {qty(tank.capacity, tank.unit, 0)}</p>
        <p className={cx('text-sm', low ? 'font-semibold text-bad' : 'text-ink-2')}>{low ? 'Low: order now' : `Reorder at ${qty(tank.lowLevel, tank.unit, 0)}`}</p>
      </div>
    </div>
  );
}

export function DashboardPage({ shop }: { shop: Shop }) {
  const query = useApi<Dashboard>('/reports/dashboard');
  return (
    <Load query={query}>{(d) => {
      const t = d.today;
      const waiting = d.queue.pending + d.queue.arrived;
      return (
        <>
          <PageHeader title="Today" note={day(d.date, { weekday: 'long', day: 'numeric', month: 'long' })}><ButtonLink to={`/staff/reports?date=${d.date}`} variant="secondary">Day sheet</ButtonLink></PageHeader>
          {d.alerts.length > 0 && <div className="mb-4 space-y-2">{d.alerts.map((a) => <Notice key={a.text} tone={a.level === 'critical' ? 'bad' : 'warn'} action={<Link to={a.link} className="font-semibold text-cobalt-dark underline">Open</Link>}>{a.text}</Notice>)}</div>}
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Sales" value={moneyWhole(t.sales)} detail={`${moneyWhole(d.yesterday.sales)} yesterday`} />
            <Stat label="Pre-orders open" value={waiting + d.queue.accepted} detail={waiting ? `${waiting} need you now` : 'None waiting'} to="/staff/queue" />
            <Stat label="Office cash" value={moneyWhole(d.cashInHand)} detail="After handovers and deposits" to="/staff/cash" />
            <Stat label="Khata to collect" value={moneyWhole(d.creditOutstanding)} to="/staff/credit" />
          </div>
          <div className="grid items-start gap-4 lg:grid-cols-3">
            <Card title="Sales, last 14 days" className="lg:col-span-2" action={<Link to="/staff/reports?tab=summary" className="font-medium text-cobalt underline">As a table</Link>}><SalesChart days={d.trend} fuels={shop.fuels} /></Card>
            <Card title="Today so far"><Figures>
              {shop.fuels.map((f) => <Figure key={f.id} label={f.name}>{qty(t.fuels[f.id]?.qty ?? 0, f.unit)}</Figure>)}
              <Figure label="Products">{money(t.productValue)}</Figure>
              <hr className="my-1 border-line" />
              <Figure label="Cash">{money(t.cash)}</Figure><Figure label="UPI">{money(t.upi)}</Figure><Figure label="Card">{money(t.card)}</Figure><Figure label="Khata">{money(t.credit)}</Figure><Figure label="Expenses">{money(t.expenses)}</Figure>
              {d.openShifts.length > 0 && <p className="mt-2 text-sm text-ink-2">Open shifts count only the bills entered. Their meter sales are added when they close.</p>}
            </Figures></Card>
            <Card title="Tanks" className="lg:col-span-2"><div className="grid gap-6 sm:grid-cols-2">{d.tanks.map((tank) => <TankGauge key={tank.id} tank={tank} />)}</div></Card>
            <Card title="On duty">{d.openShifts.length ? (
              <ul className="-my-3 divide-y divide-line">{d.openShifts.map((s) => <li key={s.id} className="py-3"><Link to={`/staff/shifts/${s.id}`} className="font-semibold text-cobalt underline">{s.userName}</Link><p className="text-ink-2">{s.nozzleNames ?? 'Products only'}</p><p className="text-sm text-ink-2">Since {dateTime(s.openedAt)}, {money(s.billed)} billed</p></li>)}</ul>
            ) : <><p className="mb-3 text-ink-2">No shift is open.</p><ButtonLink to="/staff/shifts" size="sm" variant="secondary">Go to shifts</ButtonLink></>}</Card>
          </div>
        </>
      );
    }}</Load>
  );
}
