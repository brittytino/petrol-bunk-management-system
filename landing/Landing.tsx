import { BarChart3, BookUser, Droplets, Gauge, Timer } from 'lucide-react';
import { Car } from '@/art/Car';
import { Hero, introButtonClass, introTitleClass, pillClass, type HeroCard } from '@/pages/public/Hero';
import { buttonClass } from '@/ui';
import customer from '../docs/customer.png';
import queue from '../docs/queue.png';
import today from '../docs/today.png';

const REPO = 'https://github.com/brittytino/petrol-bunk-management-system';

const cards: HeroCard[] = [
  { icon: Timer, title: 'Orders\nbefore arrival', body: 'Customers pick a time slot on their phone and show a 4-digit code at the pump.' },
  { icon: Gauge, title: 'Shifts that\nadd up', body: 'Meter readings against cash, UPI and card. Any shortage shows before the shift closes.' },
  { icon: Droplets, title: 'Fuel stock\nyou can trust', body: 'Tank levels, tanker deliveries and dip readings, with the variation worked out daily.' },
  { icon: BookUser, title: 'Khata with\nlimits', body: 'Credit accounts for fleets and regulars, with statements and WhatsApp reminders.' },
  { icon: BarChart3, title: 'Reports\nevery night', body: 'Day sheet, sales, GST and stock register, ready to print or download.' },
];
const fuels = [
  { id: 1, name: 'Petrol', price: 10_284, color: '#0f8a5f' }, { id: 2, name: 'Diesel', price: 9_410, color: '#e07b00' }, { id: 3, name: 'Premium petrol', price: 11_175, color: '#6d4bc3' },
];
const people = [
  { who: 'Customers', what: 'Pre-order, pay at the pump, and keep every bill.' },
  { who: 'Attendants', what: 'Work the live queue, make bills and close the shift from a phone.' },
  { who: 'Managers', what: 'Look after stock, khata, prices, cash and staff.' },
  { who: 'Owners', what: 'See the whole day on one screen, download backups, and check who changed what.' },
];
const steps = [
  { title: 'Get it', code: `git clone ${REPO}.git bunk\ncd bunk` },
  { title: 'Start it', code: 'docker compose up -d --build' },
  { title: 'Open it', code: 'docker compose logs bunk' , note: 'The log shows a setup code. Open port 5000 on that computer in a browser, enter the code, and add your fuels.' },
];

export function Landing() {
  return (
    <div className="bg-white">
      <header className="absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-4 px-5 py-4 md:px-8">
        <a href="#top" className="flex items-center gap-2.5 text-lg font-semibold tracking-tight"><img src="/icon.svg" alt="" className="size-9" />Petrol Bunk</a>
        <nav className="flex items-center gap-6 font-medium"><a href="#screens" className="hidden hover:text-cobalt sm:block">Screens</a><a href="#install" className="hidden hover:text-cobalt sm:block">Install</a><a href={REPO} className={buttonClass('secondary', 'sm')}>GitHub</a></nav>
      </header>
      <main id="top">
        <Hero
          name="Your bunk" fuels={fuels} cards={cards} letters="ONE SYSTEM"
          intro={(
            <>
              <h1 className={introTitleClass}>Your bunk. <span className="block text-cobalt">Your own <br />server.</span></h1>
              <p className="mt-3 max-w-sm text-ink-2 md:mt-4 md:text-lg">Free, open source software for pre-orders, billing, shifts, stock and khata at one petrol bunk.</p>
              <div className="mt-4 flex flex-wrap gap-2 md:mt-6 md:gap-3"><a href="#install" className={buttonClass('primary', 'md', introButtonClass)}>Install it</a><a href="#screens" className={buttonClass('secondary', 'md', introButtonClass)}>See the screens</a></div>
            </>
          )}
          lead={<>Everything your<br />bunk needs.<br /><span className="text-[#5c85ff]">In one system.</span></>}
          paragraphs={['From the first pre-order of the morning to the last cash count at night, each litre and each rupee has a record.', 'It runs on one computer at the bunk. There is no monthly fee, and your data stays with you.']}
          pill={<a href="#install" className={pillClass}>Install it</a>}
        />

        <section id="screens" className="overflow-hidden bg-ground">
          <div className="mx-auto max-w-6xl px-5 py-20 md:px-8 md:py-28">
            <h2 className="display max-w-3xl text-5xl md:text-7xl">The whole day on one screen</h2>
            <p className="mt-5 max-w-xl text-lg text-ink-2">Sales, tank levels, open shifts and what needs you now. Shown here with sample data.</p>
            <img src={today} width={2560} height={1720} loading="lazy" alt="Today screen with sales, a 14-day chart, tank levels and staff on duty" className="mt-10 h-auto w-full rounded-2xl border border-line" />
            <div className="mt-20 grid items-center gap-12 lg:grid-cols-[1fr_1.2fr]">
              <div>
                <h2 className="display text-5xl md:text-6xl">One app for everyone</h2>
                <dl className="mt-8 divide-y divide-line border-y border-line">{people.map((p) => <div key={p.who} className="grid gap-1 py-4 sm:grid-cols-[8rem_1fr]"><dt className="font-semibold">{p.who}</dt><dd className="text-ink-2">{p.what}</dd></div>)}</dl>
              </div>
              <div className="grid grid-cols-2 gap-4 sm:gap-6">
                <img src={customer} width={780} height={1600} loading="lazy" alt="Customer page on a phone, with a pre-order button and live prices" className="h-auto w-full rounded-3xl border border-line" />
                <img src={queue} width={780} height={1600} loading="lazy" alt="Attendant's queue on a phone, with a customer waiting at the bunk" className="mt-12 h-auto w-full rounded-3xl border border-line" />
              </div>
            </div>
          </div>
        </section>

        <section id="install" className="mx-auto max-w-6xl px-5 py-20 md:px-8 md:py-28">
          <h2 className="display text-5xl md:text-7xl">Three steps to run it</h2>
          <p className="mt-5 max-w-xl text-lg text-ink-2">Any always-on computer with Docker will do. A small PC with 2 GB of memory is enough.</p>
          <ol className="mt-10 grid gap-4 lg:grid-cols-3">{steps.map((s, i) => (
            <li key={s.title} className="flex min-w-0 flex-col rounded-2xl bg-ink p-6 text-white"><h3 className="display text-3xl">{i + 1}. {s.title}</h3><pre className="mt-4 font-mono text-sm leading-relaxed break-all whitespace-pre-wrap text-[#a9c0ff]">{s.code}</pre>{s.note && <p className="mt-4 text-white/70">{s.note}</p>}</li>
          ))}</ol>
          <a href={`${REPO}#readme`} className={buttonClass('secondary', 'md', 'mt-8')}>Read the full guide</a>
        </section>
      </main>
      <footer className="overflow-hidden bg-ink text-white">
        <div className="mx-auto max-w-6xl px-5 pt-20 md:px-8"><p className="display text-6xl md:text-9xl">Free. Open.<br />Yours.</p><a href={REPO} className={buttonClass('primary', 'lg', 'mt-8')}>View on GitHub</a></div>
        <svg viewBox="0 0 1200 190" className="mt-6 block w-full" aria-hidden="true"><path d="M0 178H1200" stroke="#fff" strokeWidth="2" /><g transform="translate(760 178) scale(.5)"><Car /></g></svg>
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-x-6 gap-y-2 px-5 py-6 text-sm text-white/70 md:px-8"><p>MIT licence. Made by <a href="https://tinobritty.in" className="underline hover:text-white">Tino Britty</a></p><a href={`${REPO}/blob/main/CONTRIBUTING.md`} className="hover:text-white">Contribute</a></div>
      </footer>
    </div>
  );
}
