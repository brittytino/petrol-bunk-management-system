import type { Bunk, Sale } from '@/lib/types';
import { dateTime, money, payModeLabel, qty, reg } from '@/lib/format';
import { cx } from '@/ui';

/** A bill sized for an 80 mm thermal roll, and readable on screen. */
export function Bill({ sale, bunk }: { sale: Sale; bunk: Bunk }) {
  const taxes = new Map<number, number>();
  for (const i of sale.items) if (i.gstRate > 0) taxes.set(i.gstRate, (taxes.get(i.gstRate) ?? 0) + i.amount);
  return (
    <article className="card relative mx-auto max-w-[21rem] p-5 text-[0.9375rem] print:m-0 print:w-[72mm] print:max-w-none print:border-0 print:p-0">
      <style>{'@media print { @page { size: 80mm auto; margin: 4mm; } }'}</style>
      <header className="border-b border-dashed border-ink-3 pb-3 text-center">
        <h2 className="text-lg font-bold">{bunk.name}</h2>
        {bunk.company && <p>{bunk.company} dealer</p>}
        <p>{[bunk.address, bunk.city, bunk.pincode].filter(Boolean).join(', ')}</p>
        <p>Ph {bunk.phone}</p>
        {bunk.gstin && <p>GSTIN {bunk.gstin}</p>}
      </header>
      {sale.voidedAt && <p className="mt-3 border-2 border-bad py-1 text-center font-bold text-bad">CANCELLED: {sale.voidReason}</p>}
      <dl className="num grid grid-cols-[auto_1fr] gap-x-3 py-3">
        <dt>Bill</dt><dd className="text-right">{sale.billNo}</dd>
        <dt>Date</dt><dd className="text-right">{dateTime(sale.createdAt)}</dd>
        {sale.vehicleReg && <><dt>Vehicle</dt><dd className="text-right font-semibold">{reg(sale.vehicleReg)}</dd></>}
        {(sale.creditAccountName ?? sale.customerName) && <><dt>Customer</dt><dd className="text-right">{sale.creditAccountName ?? sale.customerName}</dd></>}
        <dt>Served by</dt><dd className="text-right">{sale.userName}</dd>
      </dl>
      <ul className="space-y-2 border-y border-dashed border-ink-3 py-3">
        {sale.items.map((i) => (
          <li key={i.id} className="num">
            <p className="flex justify-between gap-3 font-semibold"><span>{i.name}</span><span>{money(i.amount)}</span></p>
            <p>{i.kind === 'fuel' ? qty(i.qty, i.unit) : `${i.qty} ${i.unit}`} at {money(i.rate)}{i.nozzleName && `, ${i.nozzleName}`}{i.hsn && `, HSN ${i.hsn}`}</p>
          </li>
        ))}
      </ul>
      <p className={cx('num flex justify-between py-3 text-xl font-bold', sale.voidedAt && 'line-through')}><span>Total</span><span>{money(sale.total)}</span></p>
      <p className="num flex justify-between"><span>Paid by</span><span>{payModeLabel[sale.payMode]}{sale.reference && ` (${sale.reference})`}</span></p>
      {[...taxes].map(([rate, gross]) => <p key={rate} className="num flex justify-between"><span>Includes GST {rate}%</span><span>{money(gross - Math.round((gross * 100) / (100 + rate)))}</span></p>)}
      {bunk.receiptNote && <p className="mt-3 border-t border-dashed border-ink-3 pt-3 text-center">{bunk.receiptNote}</p>}
    </article>
  );
}
