import { BarChart3, BookUser, ClipboardList, Droplets, Fuel, Gauge, IndianRupee, LayoutDashboard, Menu, Package, Receipt, Server, Settings2, Timer, UserRound, Users, Wallet } from 'lucide-react';
import { useState, type ComponentType } from 'react';
import { Link, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { useApi } from '@/lib/api';
import { isAtLeast } from '@/lib/session';
import type { Order, Role, Shop, User } from '@/lib/types';
import { cx, Dialog, PageHeader } from '@/ui';
import { NotificationBell } from '../customer/CustomerApp';
import { ProfileCards } from '../customer/Account';
import { DashboardPage } from './Dashboard';
import { OrderHistory, Queue } from './Queue';
import { CounterPage } from './Counter';
import { BillPage, Bills } from './Bills';
import { CloseShift, MyShift, ShiftDetail, Shifts } from './Shifts';
import { Stock } from './Stock';
import { Products } from './Products';
import { Credit, CreditAccountPage } from './Credit';
import { Cash } from './Cash';
import { Reports } from './Reports';
import { Prices } from './Prices';
import { EquipmentPage } from './Equipment';
import { People } from './People';
import { SettingsPage } from './Settings';
import { System } from './System';

interface NavItem { to: string; label: string; icon: ComponentType<{ className?: string }>; role: Role; end?: boolean }
const groups: { label: string; items: NavItem[] }[] = [
  { label: 'At the pump', items: [
    { to: '/staff/queue', label: 'Queue', icon: ClipboardList, role: 'attendant' },
    { to: '/staff/counter', label: 'New bill', icon: Receipt, role: 'attendant' },
    { to: '/staff/shift', label: 'My shift', icon: Timer, role: 'attendant' },
    { to: '/staff/bills', label: 'Bills', icon: IndianRupee, role: 'attendant' },
  ] },
  { label: 'Office', items: [
    { to: '/staff/dashboard', label: 'Today', icon: LayoutDashboard, role: 'manager' },
    { to: '/staff/shifts', label: 'Shifts', icon: Gauge, role: 'manager' },
    { to: '/staff/stock', label: 'Fuel stock', icon: Droplets, role: 'manager' },
    { to: '/staff/products', label: 'Products', icon: Package, role: 'manager' },
    { to: '/staff/credit', label: 'Khata', icon: BookUser, role: 'manager' },
    { to: '/staff/cash', label: 'Cash book', icon: Wallet, role: 'manager' },
    { to: '/staff/reports', label: 'Reports', icon: BarChart3, role: 'manager' },
  ] },
  { label: 'Set up', items: [
    { to: '/staff/prices', label: 'Prices', icon: IndianRupee, role: 'manager' },
    { to: '/staff/equipment', label: 'Pumps and tanks', icon: Fuel, role: 'manager' },
    { to: '/staff/people', label: 'People', icon: Users, role: 'manager' },
    { to: '/staff/settings', label: 'Settings', icon: Settings2, role: 'owner' },
    { to: '/staff/system', label: 'Backups and log', icon: Server, role: 'owner' },
  ] },
];

function NavGroups({ user, waiting, onNavigate }: { user: User; waiting: number; onNavigate?: () => void }) {
  return groups.map((g) => {
    const items = g.items.filter((i) => isAtLeast(user, i.role));
    if (!items.length) return null;
    return (
      <div key={g.label} className="mb-4">
        <p className="mb-1 px-3 font-mono text-xs text-current/65">{g.label}</p>
        {items.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} onClick={onNavigate} className={({ isActive }) => cx('flex h-10 items-center gap-3 rounded-full px-3.5 font-medium', isActive ? 'bg-cobalt text-white' : 'hover:bg-current/10')}>
            <Icon className="size-5" aria-hidden /><span className="flex-1">{label}</span>
            {to === '/staff/queue' && waiting > 0 && <span className="grid h-6 min-w-6 place-items-center rounded-full bg-signal px-1.5 text-sm font-bold text-ink">{waiting}</span>}
          </NavLink>
        ))}
      </div>
    );
  });
}

export default function StaffApp({ shop, user }: { shop: Shop; user: User }) {
  const [menu, setMenu] = useState(false);
  const queue = useApi<Order[]>('/orders/queue');
  // What needs a person now: orders to accept, and customers at the pump.
  const waiting = queue.data?.filter((o) => o.status !== 'accepted').length ?? 0;
  const manager = isAtLeast(user, 'manager');
  const owner = user.role === 'owner';
  const tabs = manager
    ? [{ to: '/staff/dashboard', label: 'Today', icon: LayoutDashboard }, { to: '/staff/queue', label: 'Queue', icon: ClipboardList }, { to: '/staff/counter', label: 'New bill', icon: Receipt }]
    : [{ to: '/staff/queue', label: 'Queue', icon: ClipboardList }, { to: '/staff/counter', label: 'New bill', icon: Receipt }, { to: '/staff/shift', label: 'My shift', icon: Timer }];
  const start = manager ? '/staff/dashboard' : '/staff/queue';
  return (
    <div className="min-h-dvh lg:pl-60 print:pl-0">
      <aside className="no-print fixed inset-y-0 left-0 hidden w-60 flex-col bg-ink text-white lg:flex">
        <Link to="/" className="flex items-center gap-2.5 px-5 py-4 leading-tight font-semibold"><img src="/icon.svg" alt="" className="size-9 shrink-0 rounded-lg ring-1 ring-white/25" />{shop.bunk.name}</Link>
        <nav className="flex-1 overflow-y-auto px-2 pt-2"><NavGroups user={user} waiting={waiting} /></nav>
        <div className="flex items-center gap-1 border-t border-white/15 p-2">
          <Link to="/staff/account" className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-3 py-1.5 hover:bg-white/10"><UserRound className="size-5 shrink-0" aria-hidden /><span className="min-w-0"><span className="block truncate leading-tight font-medium">{user.name}</span><span className="block text-sm leading-tight text-white/65 capitalize">{user.role}</span></span></Link>
          <NotificationBell className="hover:bg-white/10" />
        </div>
      </aside>

      <header className="no-print sticky top-0 z-20 flex items-center gap-2 bg-ink px-4 py-1.5 text-white lg:hidden">
        <Link to={start} className="flex min-w-0 flex-1 items-center gap-2 font-semibold"><img src="/icon.svg" alt="" className="size-8" /><span className="truncate">{shop.bunk.name}</span></Link>
        <NotificationBell className="hover:bg-white/10" />
      </header>

      <main className="mx-auto max-w-6xl px-4 py-5 pb-24 lg:px-8 lg:py-7 lg:pb-12 print:max-w-none print:p-0">
        <Routes>
          <Route index element={<Navigate to={start} replace />} />
          <Route path="queue" element={<Queue shop={shop} user={user} />} />
          <Route path="orders" element={<OrderHistory />} />
          <Route path="counter" element={<CounterPage shop={shop} />} />
          <Route path="shift" element={<MyShift user={user} />} />
          <Route path="shifts/:id" element={<ShiftDetail user={user} />} />
          <Route path="shifts/:id/close" element={<CloseShift user={user} />} />
          <Route path="bills" element={<Bills user={user} />} />
          <Route path="bills/:id" element={<BillPage shop={shop} user={user} />} />
          <Route path="account" element={<><PageHeader title="Your account" /><ProfileCards user={user} /></>} />
          {manager && <>
            <Route path="dashboard" element={<DashboardPage shop={shop} />} />
            <Route path="shifts" element={<Shifts />} />
            <Route path="stock" element={<Stock />} />
            <Route path="products" element={<Products />} />
            <Route path="credit" element={<Credit />} />
            <Route path="credit/:id" element={<CreditAccountPage shop={shop} />} />
            <Route path="cash" element={<Cash />} />
            <Route path="reports" element={<Reports shop={shop} />} />
            <Route path="prices" element={<Prices user={user} />} />
            <Route path="equipment" element={<EquipmentPage user={user} />} />
            <Route path="people" element={<People user={user} />} />
          </>}
          {owner && <><Route path="settings" element={<SettingsPage />} /><Route path="system" element={<System />} /></>}
          <Route path="*" element={<Navigate to={start} replace />} />
        </Routes>
      </main>

      <nav className="no-print fixed inset-x-0 bottom-0 z-10 grid grid-cols-4 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {tabs.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} className={({ isActive }) => cx('relative flex h-16 flex-col items-center justify-center gap-0.5 text-sm font-medium -outline-offset-3', isActive ? 'text-cobalt' : 'text-ink-2')}>
            <Icon className="size-6" aria-hidden />{label}
            {to === '/staff/queue' && waiting > 0 && <span className="absolute top-1.5 left-1/2 ml-2 grid h-5 min-w-5 place-items-center rounded-full bg-signal px-1 text-xs font-bold text-ink">{waiting}</span>}
          </NavLink>
        ))}
        <button type="button" onClick={() => setMenu(true)} className="flex h-16 flex-col items-center justify-center gap-0.5 text-sm font-medium text-ink-2 -outline-offset-3"><Menu className="size-6" aria-hidden />More</button>
      </nav>
      {menu && (
        <Dialog title={user.name} onClose={() => setMenu(false)}>
          <nav><NavGroups user={user} waiting={waiting} onNavigate={() => setMenu(false)} /><NavLink to="/staff/account" onClick={() => setMenu(false)} className="flex h-10 items-center gap-3 rounded-lg px-3 font-medium hover:bg-ground"><UserRound className="size-5" aria-hidden />Your account</NavLink></nav>
        </Dialog>
      )}
    </div>
  );
}
