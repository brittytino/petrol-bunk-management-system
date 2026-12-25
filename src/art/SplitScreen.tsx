import type { ReactNode } from 'react';
import { Car } from './Car';
import { Skyline, Station } from './Station';

/** A form beside the forecourt. The picture is dropped on small screens. */
export function SplitScreen({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className="grid min-h-dvh bg-white lg:grid-cols-2">
      <main className={`mx-auto w-full px-5 py-8 sm:py-14 ${wide ? 'max-w-xl' : 'max-w-md'}`}>{children}</main>
      <div className="sticky top-0 hidden h-dvh overflow-hidden bg-ground lg:block" aria-hidden="true">
        <svg viewBox="150 -760 800 1000" preserveAspectRatio="xMidYMid slice" className="size-full">
          <g transform="translate(-200 0)"><Skyline /></g>
          <Station name="" amount="1000.00" qty="9.72 L" />
          <rect x="-1000" width="3000" height="600" fill="#111" />
          <g transform="translate(500 0) scale(.55)"><Car /></g>
          <path d="M487 -120C560 -10 520 -20 578 -78" fill="none" stroke="#111" strokeWidth="6" strokeLinecap="round" />
          <text x="190" y="150" fontSize="86" fill="#fff" fontFamily="var(--font-display)">PULL IN. FILL. GO.</text>
        </svg>
      </div>
    </div>
  );
}
