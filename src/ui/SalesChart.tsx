import { useState } from 'react';
import { day, money, moneyShort } from '@/lib/format';
import type { DaySummary } from '@/lib/types';

const OTHER = '#9a9aa0';

function niceMax(value: number) {
  if (value <= 0) return 100_000;
  const step = 10 ** Math.floor(Math.log10(value));
  return ([1, 1.5, 2, 3, 4, 5, 6, 8, 10].find((m) => m * step >= value) ?? 10) * step;
}

/** Daily sales as stacked columns, one colour per fuel. */
export function SalesChart({ days, fuels }: { days: DaySummary[]; fuels: { id: number; name: string; color: string }[] }) {
  const [active, setActive] = useState<number | null>(null);
  const series = [
    ...fuels.map((f) => ({ key: String(f.id), name: f.name, color: f.color, get: (d: DaySummary) => d.fuels[f.id]?.value ?? 0 })),
    { key: 'products', name: 'Products', color: OTHER, get: (d: DaySummary) => d.productValue },
  ].filter((s) => days.some((d) => s.get(d) > 0));
  const max = niceMax(Math.max(...days.map((d) => d.sales)));
  const shown = active === null ? null : days[active];

  return (
    <div className="overflow-x-clip">
      <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-2">
        {series.map((s) => <li key={s.key} className="flex items-center gap-1.5"><span className="size-3 rounded-[3px]" style={{ background: s.color }} aria-hidden />{s.name}</li>)}
      </ul>
      <div className="relative ml-12 h-52" onPointerLeave={() => setActive(null)}>
        {[1, 0.5, 0].map((f) => (
          <div key={f} className="absolute inset-x-0 border-t border-line" style={{ bottom: `${f * 100}%` }}>
            <span className="num absolute -top-2.5 right-full pr-2 text-sm text-ink-2">{moneyShort(max * f)}</span>
          </div>
        ))}
        <div className="absolute inset-0 flex">
          {days.map((d, i) => (
            <button
              key={d.date} type="button" onPointerEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)}
              aria-label={`${day(d.date)}: ${money(d.sales)}. ${series.map((s) => `${s.name} ${money(s.get(d))}`).join(', ')}`}
              className="flex h-full min-w-0 flex-1 cursor-default! items-end justify-center -outline-offset-2"
            >
              <span className="flex w-3/5 max-w-6 flex-col-reverse gap-0.5 overflow-hidden rounded-t-sm transition-opacity" style={{ height: `${(d.sales / max) * 100}%`, opacity: active === null || active === i ? 1 : 0.55 }}>
                {series.map((s) => (s.get(d) > 0 ? <span key={s.key} style={{ background: s.color, flexGrow: s.get(d), flexBasis: 0 }} /> : null))}
              </span>
            </button>
          ))}
        </div>
        {shown && active !== null && (
          <div className="pointer-events-none absolute top-0 z-10 w-48 rounded-lg border border-line bg-white p-3 text-sm shadow-lg" style={active < days.length / 2 ? { left: `${((active + 1) / days.length) * 100}%` } : { right: `${(1 - active / days.length) * 100}%` }}>
            <p className="text-ink-2">{day(shown.date, { weekday: 'short', day: 'numeric', month: 'short' })}</p>
            <p className="mb-1.5 text-base font-semibold">{money(shown.sales)}</p>
            {series.map((s) => (
              <p key={s.key} className="flex items-center gap-2">
                <span className="h-0.5 w-3" style={{ background: s.color }} aria-hidden /><span className="flex-1 text-ink-2">{s.name}</span><span className="num font-medium">{money(s.get(shown))}</span>
              </p>
            ))}
          </div>
        )}
      </div>
      <div className="mt-1.5 ml-12 flex text-sm text-ink-2" aria-hidden>
        {days.map((d, i) => <span key={d.date} className="min-w-0 flex-1 text-center whitespace-nowrap">{(days.length - 1 - i) % 3 === 0 ? <span className="inline-block w-0 [&>span]:-translate-x-1/2"><span className="inline-block">{day(d.date, { day: 'numeric', month: 'short' })}</span></span> : ''}</span>)}
      </div>
    </div>
  );
}
