import { useId } from 'react';
import type { ShopFuel } from '@/lib/types';

export const PUMP_X = 400;

/** A dispenser on y=0, 78 wide and 205 high. */
export function Pump({ x = 0, amount, qty }: { x?: number; amount?: string; qty?: string }) {
  const id = useId();
  return (
    <g transform={`translate(${x} 0)`}>
      <defs><linearGradient id={id} x1="0" x2="1"><stop offset="0" stopColor="#fff" /><stop offset="1" stopColor="#dfe1e8" /></linearGradient></defs>
      <rect x="-10" y="-9" width="98" height="9" rx="3" fill="#c9cbd3" />
      <rect y="-205" width="78" height="198" rx="10" fill={`url(#${id})`} stroke="#b9bcc7" strokeWidth="1.5" />
      <path d="M0 -195a10 10 0 0 1 10 -10h58a10 10 0 0 1 10 10v14H0z" fill="#2f63ff" />
      <rect x="8" y="-172" width="62" height="54" rx="5" fill="#111" />
      <text data-amount x="64" y="-150" textAnchor="end" fontSize="12.5" fill="#fff" fontFamily="var(--font-mono)">{amount ?? '0.00'}</text>
      <text data-qty x="64" y="-129" textAnchor="end" fontSize="11" fill="#8fabff" fontFamily="var(--font-mono)">{qty ?? '0.00 L'}</text>
      <rect x="10" y="-106" width="26" height="8" rx="4" fill="#0f8a5f" /><rect x="42" y="-106" width="26" height="8" rx="4" fill="#e07b00" />
      <rect x="10" y="-88" width="58" height="66" rx="5" fill="#eef0f5" stroke="#cfd2db" />
      <path d="M39 -74c9 12 14 19 14 27a14 14 0 0 1-28 0c0-8 5-15 14-27z" fill="#2f63ff" />
      <rect x="78" y="-140" width="9" height="34" rx="4" fill="#33343a" />
    </g>
  );
}

/** The roadside sign, showing the bunk's real prices. */
export function Totem({ x, fuels }: { x: number; fuels: Pick<ShopFuel, 'id' | 'name' | 'price' | 'color'>[] }) {
  const rows = fuels.slice(0, 4);
  const height = 92 + rows.length * 62;
  return (
    <g transform={`translate(${x} 0)`}>
      <rect x="24" y="-190" width="14" height="190" fill="#b9bcc7" /><rect x="152" y="-190" width="14" height="190" fill="#b9bcc7" />
      <rect y={-170 - height} width="190" height={height} rx="12" fill="#111" />
      <path d={`M0 ${-158 - height}a12 12 0 0 1 12 -12h166a12 12 0 0 1 12 12v50H0z`} fill="#2f63ff" />
      <path transform={`translate(95 ${-162 - height})`} d="M0 0c12 16 18 25 18 35a18 18 0 0 1-36 0C-18 25 -12 16 0 0z" fill="#fff" />
      {rows.map((f, i) => (
        <g key={f.id} transform={`translate(0 ${-170 - height + 76 + i * 62})`}>
          <rect y="4" width="7" height="50" fill={f.color} />
          <text x="18" y="18" fontSize="13" fill="#b5b7c0" fontFamily="var(--font-sans)">{f.name}</text>
          <text x="18" y="50" fontSize="31" fill="#fff" fontFamily="var(--font-display)">{(f.price / 100).toFixed(2)}</text>
        </g>
      ))}
    </g>
  );
}

/** Canopy, pumps and island, 60 to 1040 wide, standing on y=0. */
export function Station({ name, amount, qty }: { name: string; amount?: string; qty?: string }) {
  const id = useId();
  const label = name.length > 26 ? `${name.slice(0, 25)}…` : name;
  return (
    <g>
      <defs>
        <linearGradient id={`${id}l`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2f63ff" stopOpacity="0.13" /><stop offset="1" stopColor="#2f63ff" stopOpacity="0" /></linearGradient>
        <linearGradient id={`${id}c`} x1="0" x2="1"><stop offset="0" stopColor="#f7f7f9" /><stop offset="1" stopColor="#c9ccd6" /></linearGradient>
      </defs>
      {/* shop behind */}
      <rect x="560" y="-225" width="400" height="225" fill="#eceef3" /><rect x="560" y="-250" width="400" height="32" fill="#dcdfe7" />
      {[580, 672, 764].map((x) => <g key={x}><rect x={x} y="-190" width="80" height="190" fill="#d3dbee" /><path d={`M${x + 12} -20L${x + 62} -170`} stroke="#fff" strokeWidth="10" strokeOpacity="0.6" /></g>)}
      <rect x="862" y="-180" width="80" height="180" fill="#cfd3de" /><rect x="926" y="-95" width="6" height="26" rx="3" fill="#8d8f98" />
      <path d="M110 -396H990L930 0H170Z" fill={`url(#${id}l)`} />
      <rect x="208" y="-400" width="26" height="400" fill={`url(#${id}c)`} /><rect x="866" y="-400" width="26" height="400" fill={`url(#${id}c)`} />
      <rect x="60" y="-470" width="980" height="62" rx="8" fill="#111" /><rect x="60" y="-416" width="980" height="12" fill="#2f63ff" />
      <text x="92" y="-429" fontSize="31" fill="#fff" fontFamily="var(--font-display)" letterSpacing="0.6">{label.toUpperCase()}</text>
      {[200, 380, 560, 740].map((x) => <rect key={x} x={x + 20} y="-404" width="110" height="6" rx="3" fill="#fff" stroke="#c9ccd6" />)}
      <rect x="180" y="-10" width="330" height="10" rx="4" fill="#b9bcc7" />
      <Pump x={270} /><g data-live><Pump x={PUMP_X} amount={amount} qty={qty} /></g>
      <path d="M192 -10v-58a8 8 0 0 1 16 0v58z" fill="#ffb800" /><path d="M492 -10v-58a8 8 0 0 1 16 0v58z" fill="#ffb800" />
    </g>
  );
}

const Palm = ({ x, h }: { x: number; h: number }) => (
  <g transform={`translate(${x} ${-h})`}><path d={`M-3 0C2 ${h * 0.4} -4 ${h * 0.7} -5 ${h}H7C6 ${h * 0.7} 8 ${h * 0.4} 3 0Z`} />
    {[-150, -115, -70, -30, 5, 185].map((a) => <path key={a} d="M0 0C24 -20 62 -18 86 8C58 -2 30 2 0 8Z" transform={`rotate(${a})`} />)}</g>
);
/** Pale town on the horizon. */
export const Skyline = () => (
  <g fill="#efeff2">
    {[-900, 300, 1500, 2700, 3900].map((o) => (
      <g key={o} transform={`translate(${o} 0)`}>
        <path d="M0 0V-180H90V-250H190V-130H290V-300H370V-330H380V-300H440V-160H560V-220H680V-110H800V-200H900V0Z" />
        <path d="M940 0V-90L985 -130L1030 -90V0Z" /><Palm x={-60} h={230} /><Palm x={1080} h={270} /><Palm x={1130} h={200} />
      </g>
    ))}
  </g>
);
