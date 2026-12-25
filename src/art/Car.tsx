import { useId } from 'react';

/** A wheel standing on y=0, centred on x. The `data-spin` group is what turns. */
export function Wheel({ x, r = 62 }: { x: number; r?: number }) {
  return (
    <g transform={`translate(${x} ${-r}) scale(${r / 62})`}>
      <circle r="62" fill="#17171a" /><circle r="56" fill="none" stroke="#2c2c31" strokeWidth="3" />
      <g data-spin>
        <circle r="43" fill="#d9dadf" /><circle r="43" fill="none" stroke="#8d8f98" strokeWidth="3" />
        {[0, 72, 144, 216, 288].map((a) => <path key={a} d="M-9 -11 L-15 -36 A40 40 0 0 1 15 -36 L9 -11Z" fill="#33343a" transform={`rotate(${a + 36})`} />)}
        <circle r="10" fill="#f4f4f6" stroke="#8d8f98" strokeWidth="2" />
      </g>
    </g>
  );
}

/** Side view facing right, wheels on y=0, about 900 wide and 305 high. */
export function Car({ color = '#2f63ff', dark = '#1b45cc', light = '#7c9dff' }: { color?: string; dark?: string; light?: string }) {
  const id = useId();
  return (
    <g>
      <defs>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={light} /><stop offset="0.28" stopColor={color} /><stop offset="1" stopColor={dark} /></linearGradient>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#4b5261" /><stop offset="0.5" stopColor="#23262e" /><stop offset="1" stopColor="#15171c" /></linearGradient>
      </defs>
      <path d="M86 -192C108 -262 146 -296 214 -301C300 -307 382 -307 444 -300C506 -292 556 -240 612 -190Z" fill={`url(#${id}b)`} />
      <path d="M176 -304C260 -313 370 -313 452 -303" fill="none" stroke="#1a1a1d" strokeWidth="7" strokeLinecap="round" />
      <path d="M124 -198C142 -250 172 -276 222 -280L318 -285V-198Z" fill={`url(#${id}g)`} />
      <path d="M336 -286C382 -287 414 -286 440 -281C482 -271 518 -236 556 -198H336Z" fill={`url(#${id}g)`} />
      <path d="M352 -286L330 -198M420 -284L380 -198" stroke="#fff" strokeOpacity="0.13" strokeWidth="16" />
      <path d="M26 -72C22 -118 28 -152 46 -174C62 -192 90 -198 130 -199H600C672 -196 742 -186 798 -172C848 -158 868 -132 872 -96L874 -70C874 -56 866 -50 852 -50H48C34 -50 27 -58 26 -72Z" fill={`url(#${id}b)`} />
      <path d="M52 -168C250 -184 560 -186 790 -164" fill="none" stroke="#fff" strokeOpacity="0.45" strokeWidth="4" strokeLinecap="round" />
      <path d="M60 -112C300 -124 600 -122 866 -106" fill="none" stroke={dark} strokeOpacity="0.55" strokeWidth="4" />
      <path d="M328 -199V-66M330 -286V-199M566 -196C584 -150 580 -96 560 -66" fill="none" stroke={dark} strokeOpacity="0.8" strokeWidth="3.5" />
      <path d="M44 -76H860L866 -50H48C38 -50 40 -66 44 -76Z" fill="#1c1c20" />
      <path d="M118 -46a76 76 0 0 1 144 0zM628 -46a76 76 0 0 1 144 0z" fill="#101012" /><path d="M114 -58a76 76 0 0 1 152 0M624 -58a76 76 0 0 1 152 0" fill="none" stroke="#1c1c20" strokeWidth="13" />
      <rect x="352" y="-168" width="44" height="9" rx="4.5" fill="#fff" fillOpacity="0.75" /><rect x="244" y="-168" width="44" height="9" rx="4.5" fill="#fff" fillOpacity="0.75" />
      <path d="M548 -214q24 -10 34 6l-4 16h-34z" fill={dark} />
      <path d="M800 -160C838 -152 858 -138 864 -118L818 -128C802 -134 796 -146 800 -160Z" fill="#f3f7ff" stroke="#b8c4e6" strokeWidth="3" />
      <path d="M36 -158C30 -146 28 -134 28 -122L62 -128C72 -138 70 -152 62 -162Z" fill="#ff4b3e" />
      <rect x="126" y="-160" width="34" height="34" rx="7" fill={color} stroke={dark} strokeWidth="3.5" />
      <Wheel x={190} /><Wheel x={700} />
    </g>
  );
}
