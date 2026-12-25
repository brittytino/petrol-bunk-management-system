import type { ReactNode } from 'react';

const ink = '#111', blue = '#2f63ff', pale = '#e9eeff', grey = '#d9dbe2';
const line = { fill: 'none', stroke: ink, strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

// Small scenes on a 200 by 120 board, ground line at y=104.
const scenes = {
  road: (
    <><path d="M58 104l30-64h24l30 64z" fill={ink} /><path d="M100 48v10m0 10v10m0 10v12" stroke="#fff" strokeWidth="4" strokeDasharray="10 8" />
      <path d="M150 104V62" {...line} /><path d="M136 40h36l10 11-10 11h-36z" fill={blue} /><circle cx="42" cy="38" r="13" fill="#ffb800" /></>
  ),
  queue: (
    <><rect x="78" y="22" width="44" height="82" rx="6" fill="#fff" stroke={ink} strokeWidth="3" /><path d="M78 34v-6a6 6 0 0 1 6-6h32a6 6 0 0 1 6 6v6z" fill={blue} /><rect x="86" y="42" width="28" height="20" rx="3" fill={ink} />
      <path d="M100 70c6 8 9 12 9 17a9 9 0 0 1-18 0c0-5 3-9 9-17z" fill={blue} /><path d="M122 52h9q7 0 7 7v26q0 8 7 8t7-8V58l-9-9" {...line} /></>
  ),
  receipt: (
    <><path d="M68 16h64v88l-9-7-8 7-8-7-7 7-8-7-8 7-8-7-8 7z" fill="#fff" stroke={ink} strokeWidth="3" strokeLinejoin="round" /><path d="M80 34h26M80 48h40M80 60h40" {...line} stroke={grey} /><path d="M80 78h18" {...line} /><path d="M106 78h14" {...line} stroke={blue} strokeWidth="5" /></>
  ),
  tank: (
    <><rect x="42" y="46" width="116" height="58" rx="29" fill="#fff" stroke={ink} strokeWidth="3" /><path d="M44 76h112a29 29 0 0 1-27 26.500H71A29 29 0 0 1 44 76z" fill={blue} /><path d="M44 76q14-8 28 0t28 0 28 0 28 0v6H46z" fill="#7c9dff" /><path d="M88 46V32h24v14" {...line} /><path d="M100 32V18" {...line} /></>
  ),
  book: (
    <><path d="M100 36c-14-10-32-12-50-9v66c18-3 36-1 50 9 14-10 32-12 50-9V27c-18-3-36-1-50 9z" fill="#fff" stroke={ink} strokeWidth="3" strokeLinejoin="round" /><path d="M100 36v66" {...line} /><path d="M62 44c10-1 18 0 26 4M62 58c10-1 18 0 26 4" {...line} stroke={grey} /><path d="M114 60h20m-20-10h20m-13 0c12 0 12 16 0 16h-6l16 16" {...line} stroke={blue} /></>
  ),
  people: (
    <><circle cx="100" cy="44" r="16" fill={blue} /><path d="M70 104c0-22 12-34 30-34s30 12 30 34z" fill={blue} /><circle cx="56" cy="56" r="11" fill="#fff" stroke={ink} strokeWidth="3" /><path d="M34 104c0-17 9-26 22-26 6 0 10 2 13 5" {...line} /><circle cx="144" cy="56" r="11" fill="#fff" stroke={ink} strokeWidth="3" /><path d="M166 104c0-17-9-26-22-26-6 0-10 2-13 5" {...line} /></>
  ),
  shift: (
    <><circle cx="100" cy="60" r="42" fill="#fff" stroke={ink} strokeWidth="3" /><path d="M100 60V24a36 36 0 0 1 31 54z" fill={pale} /><path d="M100 34v26l18 11" {...line} stroke={blue} strokeWidth="5" /><path d="M100 22v4M100 94v4M62 60h4M134 60h4" {...line} /></>
  ),
  bottle: (
    <><path d="M82 40l8-8V20h20v12l8 8v64H82z" fill="#fff" stroke={ink} strokeWidth="3" strokeLinejoin="round" /><rect x="88" y="14" width="24" height="9" rx="3" fill={ink} /><rect x="82" y="54" width="36" height="34" fill={blue} /><path d="M100 60c5 7 8 10 8 14a8 8 0 0 1-16 0c0-4 3-7 8-14z" fill="#fff" /><path d="M136 104V66h22v38z" fill="#fff" stroke={ink} strokeWidth="3" /><path d="M136 78h22" {...line} /></>
  ),
  cash: (
    <><rect x="48" y="40" width="92" height="50" rx="6" fill={pale} stroke={ink} strokeWidth="3" transform="rotate(-8 94 65)" /><rect x="58" y="46" width="92" height="50" rx="6" fill="#fff" stroke={ink} strokeWidth="3" /><circle cx="104" cy="71" r="15" fill={blue} /><path d="M98 64h12m-12 6h12m-9-6c9 0 9 9 0 9l8 7" stroke="#fff" strokeWidth="2.500" fill="none" strokeLinecap="round" /></>
  ),
  car: (
    <><g transform="translate(44 104) scale(.125)"><path d="M86 -192C108 -262 146 -296 214 -301C300 -307 382 -307 444 -300C506 -292 556 -240 612 -190Z" fill={blue} /><path d="M124 -198C142 -250 172 -276 222 -280L318 -285V-198ZM336 -286C450 -290 500 -260 556 -198H336Z" fill={ink} /><path d="M26 -72C22 -170 40 -199 130 -199H600C800 -190 872 -160 874 -70C874 -50 866 -50 852 -50H48C34 -50 27 -58 26 -72Z" fill={blue} />{[190, 700].map((x) => <g key={x}><circle cx={x} cy="-62" r="66" fill={ink} /><circle cx={x} cy="-62" r="28" fill="#fff" /></g>)}</g></>
  ),
  bell: (
    <><path d="M66 84c10-8 8-22 9-34 2-16 12-24 25-24s23 8 25 24c1 12-1 26 9 34z" fill="#fff" stroke={ink} strokeWidth="3" strokeLinejoin="round" /><path d="M90 92a10 10 0 0 0 20 0z" fill={blue} /><path d="M100 26v-8M144 36q8 10 8 22M56 36q-8 10-8 22" {...line} /></>
  ),
} satisfies Record<string, ReactNode>;
export type SpotName = keyof typeof scenes;

export const Spot = ({ name, className }: { name: SpotName; className?: string }) => (
  <svg viewBox="0 0 200 120" className={className} aria-hidden="true">
    <ellipse cx="100" cy="66" rx="86" ry="46" fill="#f2f3f7" />{scenes[name]}<path d="M18 104h164" stroke={ink} strokeWidth="3" strokeLinecap="round" />
  </svg>
);

const W = ({ x, r = 13 }: { x: number; r?: number }) => <g><circle cx={x} cy={52 - r} r={r} fill={ink} /><circle cx={x} cy={52 - r} r={r * 0.42} fill="#fff" /></g>;
const vehicles: Record<string, ReactNode> = {
  car: <><path d="M12 31c2-10 8-15 18-15h16c9 0 14 7 20 14 12 1 21 3 22 11v3H5v-6c0-4 2-6 7-7z" fill={blue} /><path d="M20 28c2-6 5-8 10-8h6v8zm20-8h6c5 0 8 3 12 8H40z" fill={ink} /><W x={23} r={9} /><W x={70} r={9} /></>,
  bike: <><path d="M10 38c0-10 8-14 16-14h16l4 14h10l8-24h-8" fill="none" stroke={ink} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /><path d="M8 40c0-10 7-16 18-16h16l5 16z" fill={blue} /><path d="M20 20h22" stroke={ink} strokeWidth="6" strokeLinecap="round" /><path d="M66 20l7 18" stroke={blue} strokeWidth="6" strokeLinecap="round" /><W x={22} r={10} /><W x={74} r={10} /></>,
  auto: <><path d="M12 44V22c0-8 5-12 14-12h26c8 0 13 6 18 18l12 6v10z" fill={blue} /><path d="M12 22c0-8 5-12 14-12h26c4 0 7 2 10 5v4H12z" fill={ink} /><path d="M46 22h16l7 12H46z" fill="#fff" /><W x={24} r={9} /><W x={74} r={9} /></>,
  truck: <><rect x="4" y="10" width="52" height="31" rx="3" fill={blue} /><path d="M59 18h14l13 13v10H59z" fill={ink} /><path d="M64 22h7l8 9H64z" fill="#fff" /><W x={18} r={9} /><W x={36} r={9} /><W x={74} r={9} /></>,
  van: <><path d="M5 43V18c0-6 3-9 9-9h36c8 0 14 6 20 16 11 2 16 5 16 12v6z" fill={blue} /><path d="M46 15h5c6 0 9 4 13 10H46zM28 15h13v10H28z" fill={ink} /><W x={24} r={9} /><W x={70} r={9} /></>,
  bus: <><rect x="4" y="8" width="82" height="35" rx="6" fill={blue} /><path d="M10 15h14v11H10zm18 0h14v11H28zm18 0h14v11H46zm18 0h16l2 11H64z" fill={ink} /><W x={22} r={8} /><W x={68} r={8} /></>,
  tractor: <><path d="M34 32V10h22l4 18h22v14H36z" fill={blue} /><path d="M40 15h12l3 13H40z" fill="#fff" /><path d="M74 28V14" stroke={ink} strokeWidth="4" strokeLinecap="round" /><W x={24} r={16} /><W x={74} r={9} /></>,
};
export const VehicleArt = ({ type, className }: { type: string; className?: string }) => (
  <svg viewBox="0 0 92 54" className={className} aria-hidden="true">{vehicles[type] ?? vehicles.car}</svg>
);
