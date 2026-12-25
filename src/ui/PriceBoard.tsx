import type { ShopFuel } from '@/lib/types';

/** Today's prices, laid out like the sign at the road. */
export function PriceBoard({ fuels, title }: { fuels: ShopFuel[]; title?: string }) {
  return (
    <div className="board overflow-hidden">
      {title && <p className="border-b border-white/15 px-5 py-3 text-lg font-semibold">{title}</p>}
      <ul className="divide-y divide-white/15">
        {fuels.map((f) => (
          <li key={f.id} className="flex items-center gap-4 py-3 pr-5 pl-0">
            <span className="h-12 w-2 shrink-0 rounded-r" style={{ background: f.color }} aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-xl leading-tight font-semibold">{f.name}</span>
              {!f.available && <span className="text-sm text-signal">Not open for pre-order</span>}
            </span>
            <span className="text-right leading-none">
              <span className="board-digits text-4xl sm:text-5xl"><span className="mr-0.5 text-2xl font-medium">₹</span>{(f.price / 100).toFixed(2)}</span>
              <span className="ml-1.5 text-white/75">/{f.unit}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
