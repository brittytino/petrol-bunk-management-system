import { FileText, QrCode, Star, Timer, Truck, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { Car } from '@/art/Car';
import { Skyline, Station, Totem } from '@/art/Station';
import type { Shop } from '@/lib/types';
import { ButtonLink, Notice, cx } from '@/ui';

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);
/** Progress through one part of the story, eased. */
const part = (q: number, from: number, to: number) => ease(clamp((q - from) / (to - from)));

const FILM = 2.4; // viewports of scroll for the forecourt scene
const CAR = 0.55; // the car drawing is 900 wide; the world is in smaller units
const PARKED = 500;

const cards: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: Timer, title: 'Order\nahead', body: 'Pick a time and a quantity from your phone. The bunk sets the fuel aside for you.' },
  { icon: QrCode, title: 'Pay after\nfilling', body: 'Show your 4-digit code at the pump. Pay once the fuel is in, at the price on the board.' },
  { icon: Truck, title: 'Khata for\nfleets', body: 'Regular customers can fill on credit up to an agreed limit, with a statement to check any time.' },
  { icon: FileText, title: 'Every bill\nkept', body: 'Each fill has its own numbered bill. Find it, print it or save it whenever you need it.' },
  { icon: Star, title: 'Tell us\nhow it went', body: 'Rate the visit once your tank is full. The bunk reads every one.' },
];

function layout() {
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const small = vw < 768 || vw <= vh;
  return { vw, vh, small, u: small ? Math.min(vw / 430, 1.4) : Math.min(vw / 1440, vh / 960) };
}

export function Hero({ shop, isStaff }: { shop: Shop; isStaff: boolean }) {
  const [still] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const root = useRef<HTMLDivElement>(null);
  const firstPrice = shop.fuels[0]?.price ?? 10_000;

  useEffect(() => {
    const track = root.current!;
    const $ = <T extends Element = HTMLElement>(name: string) => track.querySelector<T & ElementCSSInlineStyle>(`[data-el="${name}"]`)!;
    const el = { world: $('world'), far: $('far'), car: $('car'), hose: $('hose'), band: $('band'), strip: $('strip'), letters: $('letters'), intro: $('intro'), speed: $('speed'), pill: $('pill') };
    const words = [...track.querySelectorAll<HTMLElement>('[data-word]')];
    const reveals = [...track.querySelectorAll<HTMLElement>('[data-card]')];
    const wheels = track.querySelectorAll('[data-el="car"] [data-spin]');
    const [amount, qty] = ['amount', 'qty'].map((n) => track.querySelector(`[data-live] [data-${n}]`)!);
    let size = layout();
    let stripWidth = 0;
    let lettersWidth = 0;
    let slide = 0;
    let frame = 0;
    let lastY = window.scrollY;
    let lastT = performance.now();
    let speed = 0;
    let q = -1;
    let r = -1;

    const measure = () => {
      size = layout();
      track.style.setProperty('--u', `${size.u}px`);
      stripWidth = el.strip.scrollWidth;
      lettersWidth = el.letters.scrollWidth;
      slide = still ? 0 : ((stripWidth + 0.45 * size.vw) / size.vw) * 1.1;
      track.style.height = still ? '' : `${(1 + FILM + slide) * size.vh}px`;
      q = -1;
    };

    const draw = () => {
      const { vw, vh, small } = size;
      const zoom = part(q, 0.08, 0.32);
      const away = part(q, 0.66, 0.97);
      // Where the car is, in world units.
      const carX = mix(-1500, PARKED, 1 - (1 - clamp(q / 0.3)) ** 3) + 2600 * ease(clamp((q - 0.62) / 0.35)) + Math.max(0, r) * 1500 * (small ? 0.5 : 1);
      const wide = small ? (0.98 * vw) / 1180 : Math.min((0.6 * vh) / 480, (0.64 * vw) / 1180);
      const near = small ? (0.95 * vw) / 560 : Math.min((0.6 * vw) / 560, (0.62 * vh) / 330);
      const far = small ? (0.74 * vw) / 495 : Math.min((0.46 * vw) / 495, (0.3 * vh) / 165);
      const scale = mix(mix(wide, near, zoom), far, away);
      // The world point held at `atX` of the screen.
      const focus = mix(690, carX + 250, away);
      const atX = mix(mix(small ? 0.5 : 0.66, 0.5, zoom), small ? 0.5 : 0.41, away);
      const ground = mix(small ? 0.88 - 0.16 * zoom : 0.829, small ? 0.36 : 0.448, away) * vh;
      const left = atX * vw - focus * scale;
      el.world.setAttribute('transform', `translate(${left} ${ground}) scale(${scale})`);
      el.far.setAttribute('transform', `translate(${(focus - 690) * 0.55 - 500} 0) scale(1.15)`);
      // The town clears away, so the giant letters read cleanly behind the car.
      el.far.style.opacity = String(1 - away);
      el.car.setAttribute('transform', `translate(${carX} 0) scale(${CAR})`);
      const turn = `rotate(${((carX / CAR / 62) * 180) / Math.PI})`;
      wheels.forEach((w) => w.setAttribute('transform', turn));

      const hose = part(q, 0.3, 0.37) * (1 - part(q, 0.58, 0.63));
      el.hose.style.strokeDashoffset = String(1 - hose);
      el.hose.style.opacity = hose > 0.02 ? '1' : '0';
      const paid = Math.round(clamp((q - 0.37) / 0.2) * 100_000);
      amount.textContent = (paid / 100).toFixed(2);
      qty.textContent = `${(paid / firstPrice).toFixed(2)} L`;

      el.band.style.top = `${ground}px`;
      el.letters.style.top = `${ground}px`;
      const intro = still ? 1 : 1 - part(q, 0.03, 0.12);
      el.intro.style.opacity = String(intro);
      el.intro.style.visibility = intro < 0.02 ? 'hidden' : 'visible';
      el.intro.style.transform = `translateY(${(1 - intro) * -40}px)`;
      const step = q < 0.12 || q > 0.88 ? -1 : q < 0.33 ? 0 : q < 0.62 ? 1 : 2;
      words.forEach((w, i) => { w.style.opacity = i === step ? '1' : '0'; w.style.transform = `translateY(${i === step ? 0 : i < step ? -24 : 24}px)`; });
      const settled = q >= 0.94;
      el.speed.style.opacity = settled ? '1' : '0';
      el.pill.style.opacity = settled ? '1' : '0';
      el.pill.style.visibility = settled ? 'visible' : 'hidden';
      el.pill.style.transform = `translate(-50%, ${settled ? 0 : 24}px)`;

      el.strip.style.transform = `translateX(${vw - r * (stripWidth + 0.45 * vw)}px)`;
      el.letters.style.transform = `translate(${vw - r * (lettersWidth + vw)}px, -100%)`;
      for (const card of reveals) card.style.setProperty('--s', `${clamp((0.98 - card.getBoundingClientRect().left / vw) / 0.3, -0.4, 1.6) * 100}%`);
    };

    const tick = (t: number) => {
      const y = window.scrollY - track.offsetTop;
      const dt = Math.max(1, t - lastT);
      speed += ((Math.abs(y - lastY) / dt) * 1000 / 32 - speed) * 0.15;
      lastY = y;
      lastT = t;
      el.speed.textContent = `${String(Math.min(99, Math.round(speed))).padStart(2, '0')} KM/H`;
      const wantQ = clamp(y / (FILM * size.vh));
      const wantR = clamp((y - FILM * size.vh) / (slide * size.vh));
      if (q < 0 || Math.abs(wantQ - q) > 0.0002 || Math.abs(wantR - r) > 0.0002) {
        const k = q < 0 ? 1 : 1 - 0.8 ** (dt / 16.7);
        q = q < 0 ? wantQ : q + (wantQ - q) * k;
        r = r < 0 ? wantR : r + (wantR - r) * k;
        draw();
      }
      frame = requestAnimationFrame(tick);
    };

    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(document.documentElement);
    resize.observe(el.strip);
    if (still) { q = 0; r = 0; draw(); } else frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); resize.disconnect(); };
  }, [firstPrice, still]);

  const order = shop.preorder.enabled && !isStaff;
  return (
    <div ref={root} className="relative bg-white" style={{ '--u': '1px' } as CSSProperties}>
      <div className="sticky top-0 h-lvh overflow-hidden bg-white">
        <div data-el="letters" className="hero-letters absolute left-0 will-change-transform max-md:text-[calc(var(--u)*180)]" aria-hidden="true">OUR SERVICES</div>
        <svg className="absolute inset-0 size-full" role="img" aria-label={`A car pulls into ${shop.bunk.name}, fills up and drives away`}>
          <g data-el="world">
            <g data-el="far"><Skyline /></g>
            <Station name={shop.bunk.name} />
            <Totem x={1090} fuels={shop.fuels} />
            <path data-el="hose" d="M487 -120C560 -8 520 -8 580 -78" pathLength="1" strokeDasharray="1" strokeDashoffset="1" fill="none" stroke="#111" strokeWidth="6" strokeLinecap="round" />
            <g data-el="car"><Car /></g>
          </g>
        </svg>

        <div data-el="intro" className="absolute inset-x-0 top-20 px-5 md:top-1/2 md:right-auto md:w-[34vw] md:-translate-y-1/2 md:px-0 md:pl-[calc(var(--u)*56)]">
          <h1 className="display text-[calc(var(--u)*62)] md:text-[clamp(3.25rem,calc(var(--u)*96),8rem)] leading-[0.98]!">Order <br className="max-md:hidden" />ahead. <span className="block text-cobalt">Pull in, <br />fill, go.</span></h1>
          <p className="mt-3 max-w-sm md:mt-4 md:text-lg text-ink-2">Pick a time at {shop.bunk.name}. Your fuel is kept ready, and you pay after filling.</p>
          <div className="mt-4 flex flex-wrap gap-2 md:mt-6 md:gap-3">
            {order && <ButtonLink to="/my/new" className="md:h-13 md:px-7 md:text-lg">Pre-order fuel</ButtonLink>}
            <a href="#prices" className="inline-flex h-11 items-center rounded-full border border-ink px-5 md:h-13 md:px-7 md:text-lg font-semibold hover:bg-ink hover:text-white">Today's prices</a>
          </div>
          {!shop.preorder.enabled && <div className="mt-4 max-w-sm"><Notice tone="info">Pre-orders are paused right now. The pumps are working as usual.</Notice></div>}
        </div>

        <p data-el="speed" className="absolute top-14 left-6 font-mono text-xs opacity-0 transition-opacity" aria-hidden="true">00 KM/H</p>

        <div data-el="band" className={cx('absolute inset-x-0 -bottom-px bg-ink text-white')}>
          <div className="absolute inset-x-5 top-5 md:inset-x-[calc(var(--u)*56)]" aria-hidden="true">
            {['Pull in', 'Fill', 'Go'].map((w) => <p key={w} data-word className="display absolute text-[calc(var(--u)*92)] md:text-[clamp(3.5rem,calc(var(--u)*120),9rem)] leading-none! opacity-0 transition-[opacity,transform] duration-300">{w}</p>)}
          </div>
          <div data-el="strip" className={cx('flex w-max gap-14 pt-11 pl-6 will-change-transform md:gap-[calc(var(--u)*120)] md:pt-[calc(var(--u)*76)]', still && 'hidden')}>
            <div className="flex shrink-0 flex-col gap-6 md:flex-row md:gap-16">
              <h2 className="display text-[clamp(2.75rem,calc(var(--u)*64),5.5rem)] leading-[0.98]!">Everything your<br />drive needs.<br /><span className="text-[#5c85ff]">Under one roof.</span></h2>
              <div className="w-72 space-y-4 text-[0.9375rem] text-white/70 md:w-64">
                <p>From the first litre in the morning to the last lorry at night, the forecourt is ready when you are.</p>
                <p>One phone number, one pickup code and one clear price. No waiting in line to find out.</p>
              </div>
            </div>
            <ul className="flex shrink-0">
              {cards.map(({ icon: Icon, title, body }, i) => (
                <li key={title} data-card className={cx('w-64 shrink-0 px-7 md:w-[max(16.5rem,calc(var(--u)*270))]', i > 0 && 'border-l border-white/12')}>
                  <Icon className="mb-6 size-10" strokeWidth={1.4} aria-hidden />
                  <h3 className="sweep display mb-3 text-[1.75rem] whitespace-pre-line">{title}</h3>
                  <p className="sweep text-[0.9375rem]">{body}</p>
                </li>
              ))}
            </ul>
          </div>
          <div data-el="pill" className="absolute bottom-9 left-1/2 opacity-0 transition-[opacity,transform] duration-500">
            <Link to={isStaff ? '/staff' : '/my/new'} className="inline-flex h-11 items-center rounded-full border border-white/60 px-6 font-semibold whitespace-nowrap hover:bg-white hover:text-ink">{isStaff ? 'Staff area' : 'Pre-order fuel'}</Link>
          </div>
        </div>
      </div>
      {still && (
        <section className="bg-ink px-5 py-16 text-white md:px-14">
          <h2 className="display mb-10 text-5xl">Our services</h2>
          <ul className="grid gap-10 sm:grid-cols-2 lg:grid-cols-5">{cards.map(({ icon: Icon, title, body }) => <li key={title}><Icon className="mb-4 size-10" strokeWidth={1.4} aria-hidden /><h3 className="display mb-2 text-2xl whitespace-pre-line">{title}</h3><p className="text-white/75">{body}</p></li>)}</ul>
        </section>
      )}
    </div>
  );
}
