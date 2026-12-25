import { Clock, MapPin, MessageCircle, Phone, Star } from 'lucide-react';
import type { Shop, User } from '@/lib/types';
import { dateTime, whatsappLink } from '@/lib/format';
import { Link } from 'react-router-dom';
import { Car } from '@/art/Car';
import { Badge, ButtonLink, buttonClass } from '@/ui';
import { PriceBoard } from '@/ui/PriceBoard';
import { Hero } from './Hero';

const clock = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`;
};
export const mapLink = ({ bunk }: Shop) => {
  const place = bunk.latitude !== null && bunk.longitude !== null ? `${bunk.latitude},${bunk.longitude}` : [bunk.name, bunk.address, bunk.city, bunk.pincode].filter(Boolean).join(', ');
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place)}`;
};

/** A made-up street plan. It sets the scene; the button opens the real map. */
const StreetArt = () => (
  <svg viewBox="0 0 640 420" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full" aria-hidden="true">
    <rect width="640" height="420" fill="#ecedf1" />
    <path d="M470 0c-30 90 40 150 0 230s-60 110-30 190h200V0z" fill="#dfe7ff" /><rect x="40" y="250" width="130" height="110" rx="14" fill="#dcefe5" />
    <g stroke="#fff" fill="none" strokeLinecap="round"><path d="M-20 210H660" strokeWidth="34" /><path d="M300 -20V440" strokeWidth="26" /><path d="M-20 90H660M-20 330H660M120 -20V440M470 -20L400 440" strokeWidth="12" /></g>
    <path d="M-20 210H300V165" stroke="#2f63ff" strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="2 14" />
    <ellipse cx="300" cy="168" rx="24" ry="8" fill="#111" opacity="0.18" /><path d="M300 166c-34-44-46-62-46-86a46 46 0 0 1 92 0c0 24-12 42-46 86z" fill="#2f63ff" /><circle cx="300" cy="80" r="19" fill="#fff" />
  </svg>
);

export function Home({ shop, user }: { shop: Shop; user: User | null }) {
  const { bunk, preorder, fuels, rating, reviews } = shop;
  const updated = fuels.map((f) => f.priceSince).sort().at(-1);
  const isStaff = Boolean(user && user.role !== 'customer');
  return (
    <div className="bg-white">
      <header className="absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-4 px-5 py-4 md:px-8">
        <Link to="/" className="flex min-w-0 items-center gap-2.5 text-lg leading-tight font-semibold tracking-tight"><img src="/icon.svg" alt="" className="size-9" /><span className="truncate">{bunk.name}</span></Link>
        <nav className="flex shrink-0 items-center gap-6 font-medium">
          <a href="#prices" className="hidden hover:text-cobalt sm:block">Prices</a>
          <a href="#find-us" className="hidden hover:text-cobalt sm:block">Find us</a>
          {user ? <ButtonLink to={isStaff ? '/staff' : '/my'} variant="secondary" size="sm">{isStaff ? 'Staff area' : 'My orders'}</ButtonLink> : <ButtonLink to="/login" variant="secondary" size="sm">Sign in</ButtonLink>}
        </nav>
      </header>
      <main>
        <Hero shop={shop} isStaff={isStaff} />

        <section id="prices" className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-20 md:px-8 md:py-28 lg:grid-cols-[1fr_1.1fr] lg:gap-20">
          <div>
            <h2 className="display text-5xl md:text-7xl">Today's prices</h2>
            <p className="mt-5 max-w-md text-lg text-ink-2">The same numbers as the board at the road. If the price changes before you arrive, you pay the one at the pump.</p>
            {preorder.enabled && !isStaff && <ButtonLink to="/my/new" size="lg" className="mt-7">Pre-order fuel</ButtonLink>}
          </div>
          <div><PriceBoard fuels={fuels} />{updated && <p className="mt-3 text-sm text-ink-2">Last changed {dateTime(updated)}</p>}</div>
        </section>

        <section id="find-us" className="bg-ground">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 md:px-8 md:py-28 lg:grid-cols-2 lg:gap-16">
            <div>
              <h2 className="display text-5xl md:text-7xl">Find us</h2>
              <p className="mt-4">{shop.isOpen ? <Badge tone="good">Open now</Badge> : <Badge tone="bad">Closed now</Badge>}</p>
              <div className="mt-6 space-y-4 text-lg">
                <p className="flex gap-3"><MapPin className="mt-0.5 size-6 shrink-0 text-cobalt" aria-hidden /><span>{bunk.address}<br />{[bunk.city, bunk.state, bunk.pincode].filter(Boolean).join(', ')}</span></p>
                <p className="flex gap-3"><Clock className="mt-0.5 size-6 shrink-0 text-cobalt" aria-hidden />{bunk.open24 ? 'Open 24 hours, every day' : `${clock(bunk.openTime)} to ${clock(bunk.closeTime)}, every day`}</p>
              </div>
              <div className="mt-7 flex flex-wrap gap-2">
                <a className={buttonClass('primary')} href={mapLink(shop)} target="_blank" rel="noreferrer"><MapPin className="size-5" aria-hidden />Directions</a>
                <a className={buttonClass('secondary')} href={`tel:${bunk.phone.replace(/[^\d+]/g, '')}`}><Phone className="size-5" aria-hidden />{bunk.phone}</a>
                {bunk.whatsapp && <a className={buttonClass('secondary')} href={whatsappLink(bunk.whatsapp)} target="_blank" rel="noreferrer"><MessageCircle className="size-5" aria-hidden />WhatsApp</a>}
              </div>
              {bunk.services.length > 0 && <><h3 className="mt-10 mb-3 text-lg font-semibold">Also here</h3><ul className="flex flex-wrap gap-2">{bunk.services.map((s) => <li key={s} className="rounded-full border border-line bg-white px-4 py-2 font-medium">{s}</li>)}</ul></>}
            </div>
            <div className="relative min-h-72 overflow-hidden rounded-3xl"><StreetArt /></div>
          </div>
        </section>

        {reviews.length > 0 && (
          <section className="mx-auto max-w-6xl px-5 py-20 md:px-8 md:py-28">
            <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
              <h2 className="display text-5xl md:text-7xl">What drivers say</h2>
              <p className="flex items-center gap-2 text-lg"><Star className="size-6 fill-cobalt text-cobalt" aria-hidden /><b className="font-semibold">{rating.average}</b><span className="text-ink-2">from {rating.count} {rating.count === 1 ? 'rating' : 'ratings'}</span></p>
            </div>
            <ul className="columns-1 gap-4 sm:columns-2 lg:columns-3">
              {reviews.map((r) => (
                <li key={r.id} className="card mb-4 break-inside-avoid p-6">
                  <p className="mb-3 flex gap-0.5" role="img" aria-label={`${r.rating} out of 5`}>{[1, 2, 3, 4, 5].map((n) => <Star key={n} className={n <= r.rating ? 'size-4 fill-cobalt text-cobalt' : 'size-4 fill-line text-line'} aria-hidden />)}</p>
                  <p className="text-lg leading-snug">{r.review}</p><p className="mt-3 text-ink-2">{r.name}</p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
      <footer className="overflow-hidden bg-ink text-white">
        <div className="mx-auto max-w-6xl px-5 pt-20 md:px-8">
          <p className="display text-6xl md:text-9xl">See you at<br />the pump.</p>
          {preorder.enabled && !isStaff && <ButtonLink to="/my/new" size="lg" className="mt-8">Pre-order fuel</ButtonLink>}
        </div>
        <svg viewBox="0 0 1200 190" className="mt-6 block w-full" aria-hidden="true"><path d="M0 178H1200" stroke="#fff" strokeWidth="2" /><g transform="translate(760 178) scale(.5)"><Car /></g></svg>
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-x-6 gap-y-2 px-5 py-6 text-sm text-white/70 md:px-8">
          <p>{bunk.name}, {bunk.city}</p><a href="https://github.com/brittytino/fuel-preordering-platform" className="hover:text-white">Open source software for petrol bunks</a>
        </div>
      </footer>
    </div>
  );
}
