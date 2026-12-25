import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { setTimeZone } from '@/lib/format';
import { useLiveUpdates, useMe, useShop } from '@/lib/session';
import { Button, Loading } from '@/ui';
import { Home } from '@/pages/public/Home';
import { ChangePassword, Login, Register } from '@/pages/public/Auth';
import { CustomerApp } from '@/pages/customer/CustomerApp';

// Customers on mobile data never download the staff screens.
const StaffApp = lazy(() => import('@/pages/staff/StaffApp'));
const Setup = lazy(() => import('@/pages/public/Setup'));

export function App() {
  const shop = useShop();
  const me = useMe();
  const location = useLocation();
  const user = me.data?.user ?? null;
  useLiveUpdates(user && !user.mustChangePassword ? user : null);
  if (shop.data) setTimeZone(shop.data.timezone);
  const name = shop.data?.bunk?.name;
  useEffect(() => { document.title = name ?? 'Petrol Bunk'; }, [name]);

  const error = (!shop.data && shop.error) || (!me.data && me.error);
  if (error) {
    return (
      <main className="mx-auto max-w-sm px-4 py-24 text-center">
        <h1 className="mb-2 text-2xl font-bold">Cannot reach the bunk</h1>
        <p className="mb-5 text-ink-2">{error.message}</p>
        <Button onClick={() => { void shop.refetch(); void me.refetch(); }}>Try again</Button>
      </main>
    );
  }
  if (!shop.data || !me.data) return <Loading />;
  if (shop.data.setupRequired) return <Suspense fallback={<Loading />}><Setup /></Suspense>;
  if (user?.mustChangePassword) return <ChangePassword forced />;

  const home = !user ? '/' : user.role === 'customer' ? '/my' : '/staff';
  const signIn = <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/" element={<Home shop={shop.data} user={user} />} />
        <Route path="/login" element={user ? <Navigate to={(location.state as { from?: string } | null)?.from ?? home} replace /> : <Login shop={shop.data} />} />
        <Route path="/register" element={user ? <Navigate to={(location.state as { from?: string } | null)?.from ?? home} replace /> : <Register shop={shop.data} />} />
        <Route path="/my/*" element={!user ? signIn : user.role === 'customer' ? <CustomerApp shop={shop.data} user={user} /> : <Navigate to="/staff" replace />} />
        <Route path="/staff/*" element={!user ? signIn : user.role !== 'customer' ? <StaffApp shop={shop.data} user={user} /> : <Navigate to="/my" replace />} />
        <Route path="*" element={<Navigate to={home} replace />} />
      </Routes>
    </Suspense>
  );
}
