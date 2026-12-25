import { Clock, MapPin, MessageCircle, Phone, Star } from 'lucide-react';
import type { Shop, User } from '@/lib/types';
import { dateTime, whatsappLink } from '@/lib/format';
import { Badge, ButtonLink, Notice, buttonClass } from '@/ui';
import { PriceBoard } from '@/ui/PriceBoard';

const clock = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`;
};
export const mapLink = ({ bunk }: Shop) => {
  const place = bunk.latitude !== null && bunk.longitude !== null ? `${bunk.latitude},${bunk.longitude}` : [bunk.name, bunk.address, bunk.city, bunk.pincode].filter(Boolean).join(', ');
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place)}`;
};

export function Home({ shop, user }: { shop: Shop; user: User | null }) {
  const { bunk, preorder, fuels, rating, reviews } = shop;
  const updated = fuels.map((f) => f.priceSince).sort().at(-1);
  const isStaff = user && user.role !== 'customer';
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-4">
        <p className="flex items-center gap-2.5 text-lg leading-tight font-bold"><img src="/icon.svg" alt="" className="size-9" />{bunk.name}</p>
        {user ? <ButtonLink to={isStaff ? '/staff' : '/my'} variant="secondary" size="sm">{isStaff ? 'Staff area' : 'My orders'}</ButtonLink> : <ButtonLink to="/login" variant="secondary" size="sm">Sign in</ButtonLink>}
      </header>

      <main className="mx-auto max-w-5xl space-y-10 px-4 pt-4 pb-16">
        <div className="grid items-start gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-12">
          <div>
            <PriceBoard fuels={fuels} title="Today's prices" />
            {updated && <p className="mt-2 text-sm text-ink-2">Last changed {dateTime(updated)}. You pay the price at the pump when you fill.</p>}
          </div>
          <div className="lg:pt-6">
            <h1 className="mb-3 text-4xl leading-[1.08] font-bold sm:text-5xl">Order ahead. Pull in, fill, go.</h1>
            <p className="mb-6 max-w-md text-lg text-ink-2">Pick a time and we keep your fuel ready. Show your code at the pump and pay after filling.</p>
            {preorder.enabled ? (
              !isStaff && <ButtonLink to="/my/new" size="lg" className="w-full sm:w-auto">Pre-order fuel</ButtonLink>
            ) : (
              <Notice tone="info">Pre-orders are paused right now. The pumps are working as usual.</Notice>
            )}
          </div>
        </div>

        <section className="card grid gap-6 p-5 sm:grid-cols-2">
          <div className="space-y-3">
            <h2 className="flex items-center gap-2 text-xl font-semibold">Find us {shop.isOpen ? <Badge tone="good">Open now</Badge> : <Badge tone="bad">Closed now</Badge>}</h2>
            <p className="flex gap-2.5"><MapPin className="mt-0.5 size-5 shrink-0 text-ink-3" aria-hidden /><span>{bunk.address}<br />{[bunk.city, bunk.state, bunk.pincode].filter(Boolean).join(', ')}</span></p>
            <p className="flex gap-2.5"><Clock className="mt-0.5 size-5 shrink-0 text-ink-3" aria-hidden />{bunk.open24 ? 'Open 24 hours, every day' : `${clock(bunk.openTime)} to ${clock(bunk.closeTime)}, every day`}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <a className={buttonClass('secondary', 'sm')} href={mapLink(shop)} target="_blank" rel="noreferrer"><MapPin className="size-4" aria-hidden />Directions</a>
              <a className={buttonClass('secondary', 'sm')} href={`tel:${bunk.phone.replace(/[^\d+]/g, '')}`}><Phone className="size-4" aria-hidden />{bunk.phone}</a>
              {bunk.whatsapp && <a className={buttonClass('secondary', 'sm')} href={whatsappLink(bunk.whatsapp)} target="_blank" rel="noreferrer"><MessageCircle className="size-4" aria-hidden />WhatsApp</a>}
            </div>
          </div>
          {bunk.services.length > 0 && (
            <div>
              <h2 className="mb-3 text-xl font-semibold">Also here</h2>
              <ul className="grid grid-cols-2 gap-x-4 gap-y-2">{bunk.services.map((s) => <li key={s} className="border-l-3 border-signal pl-2.5">{s}</li>)}</ul>
            </div>
          )}
        </section>

        {reviews.length > 0 && (
          <section>
            <h2 className="mb-3 flex items-center gap-2 text-xl font-semibold">What customers say <span className="flex items-center gap-1 text-base font-normal text-ink-2"><Star className="size-4 fill-signal text-signal" aria-hidden />{rating.average} from {rating.count}</span></h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {reviews.map((r) => <li key={r.id} className="card p-4"><p>{r.review}</p><p className="mt-2 text-sm text-ink-2">{r.name}, {r.rating} out of 5</p></li>)}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
