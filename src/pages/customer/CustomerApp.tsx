import { Bell, Car, ClipboardList, Plus, UserRound } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { api, useAction, useApi } from '@/lib/api';
import { dateTime } from '@/lib/format';
import type { Shop, User } from '@/lib/types';
import { cx, Dialog, Empty } from '@/ui';
import { NewOrder } from './NewOrder';
import { OrderBill, OrderDetail, OrderList } from './Orders';
import { Vehicles } from './Vehicles';
import { Account } from './Account';

export function NotificationBell({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const { data } = useApi<{ unread: number; items: { id: number; title: string; body: string; link: string | null; readAt: string | null; createdAt: string }[] }>('/notifications');
  const read = useAction(() => api.post('/notifications/read'), { quiet: true });
  const close = () => { setOpen(false); if (data?.unread) read.mutate(); };
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={data?.unread ? `Notifications, ${data.unread} unread` : 'Notifications'} className={cx('relative grid size-11 place-items-center rounded-lg', className)}>
        <Bell className="size-5" aria-hidden />
        {!!data?.unread && <span className="absolute top-1 right-1 grid h-5 min-w-5 place-items-center rounded-full bg-signal px-1 text-xs font-bold text-ink">{data.unread > 9 ? '9+' : data.unread}</span>}
      </button>
      {open && (
        <Dialog title="Notifications" onClose={close}>
          {data?.items.length ? (
            <ul className="-my-3 divide-y divide-line">
              {data.items.map((n) => {
                const body = <><span className="flex justify-between gap-3"><span className={n.readAt ? '' : 'font-semibold'}>{n.title}</span><span className="shrink-0 text-sm text-ink-2">{dateTime(n.createdAt)}</span></span><span className="block text-ink-2">{n.body}</span></>;
                return <li key={n.id} className="py-3">{n.link ? <Link to={n.link} onClick={close} className="block hover:underline">{body}</Link> : body}</li>;
              })}
            </ul>
          ) : <Empty art="bell" title="Nothing yet">Order updates will show here.</Empty>}
        </Dialog>
      )}
    </>
  );
}

const nav = [
  { to: '/my', label: 'Orders', icon: ClipboardList, end: true },
  { to: '/my/new', label: 'Pre-order', icon: Plus },
  { to: '/my/vehicles', label: 'Vehicles', icon: Car },
  { to: '/my/account', label: 'Account', icon: UserRound },
];

export function CustomerApp({ shop, user }: { shop: Shop; user: User }) {
  return (
    <div className="min-h-dvh pb-24 sm:pb-10">
      <header className="no-print sticky top-0 z-20 bg-ink text-white">
        <div className="mx-auto flex max-w-3xl items-center gap-2 px-4 py-2">
          <Link to="/" className="flex min-w-0 flex-1 items-center gap-2 font-semibold"><img src="/icon.svg" alt="" className="size-9" /><span className="truncate">{shop.bunk.name}</span></Link>
          <nav className="hidden sm:flex">{nav.map((n) => <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => cx('rounded-full px-4 py-2 font-medium', isActive ? 'bg-cobalt' : 'text-white/80 hover:text-white')}>{n.label}</NavLink>)}</nav>
          <NotificationBell className="hover:bg-white/10" />
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-6">
        <Routes>
          <Route index element={<OrderList />} />
          <Route path="new" element={<NewOrder shop={shop} user={user} />} />
          <Route path="orders/:id" element={<OrderDetail shop={shop} />} />
          <Route path="orders/:id/bill" element={<OrderBill shop={shop} />} />
          <Route path="vehicles" element={<Vehicles shop={shop} />} />
          <Route path="account" element={<Account user={user} />} />
          <Route path="*" element={<Navigate to="/my" replace />} />
        </Routes>
      </main>
      <nav className="no-print fixed inset-x-0 bottom-0 z-10 grid grid-cols-4 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] sm:hidden">
        {nav.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => cx('flex h-16 flex-col items-center justify-center gap-0.5 text-sm font-medium -outline-offset-3', isActive ? 'text-cobalt' : 'text-ink-2')}><Icon className="size-6" aria-hidden />{label}</NavLink>
        ))}
      </nav>
    </div>
  );
}
