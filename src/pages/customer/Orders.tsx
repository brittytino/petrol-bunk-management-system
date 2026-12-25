import { Check, MapPin, Star } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useInfiniteQuery } from '@tanstack/react-query';
import { api, useAction, useApi } from '@/lib/api';
import { dateTime, dayKey, money, payModeLabel, qty, reg, relativeDay, timeRange } from '@/lib/format';
import type { Order, Sale, Shop } from '@/lib/types';
import { Button, ButtonLink, Card, Confirm, Empty, Field, Figure, Figures, Form, Load, Notice, PageHeader, StatusBadge, Textarea, buttonClass, cx } from '@/ui';
import { Bill } from '@/ui/Bill';
import { mapLink } from '../public/Home';

export const isActive = (o: Order) => ['pending', 'accepted', 'arrived'].includes(o.status);

const OrderRow = ({ order }: { order: Order }) => (
  <li>
    <Link to={`/my/orders/${order.id}`} className="flex items-center gap-3 p-4 -outline-offset-3 hover:bg-ground">
      <span className="h-10 w-1.5 shrink-0 rounded" style={{ background: order.color }} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{order.status === 'completed' ? `${qty(order.filledQty ?? order.qty, order.unit)} ${order.fuelName}` : `${qty(order.qty, order.unit)} ${order.fuelName}`}</span>
        <span className="block text-ink-2">{relativeDay(dayKey(order.slotStart))}, {reg(order.vehicleReg)}</span>
      </span>
      <span className="text-right"><span className="num block font-semibold">{money(order.billedAmount ?? order.amount)}</span><StatusBadge status={order.status} /></span>
    </Link>
  </li>
);

export function OrderList() {
  const query = useInfiniteQuery({
    queryKey: ['/my/orders'],
    queryFn: ({ pageParam }) => api.get<Order[]>(`/my/orders${pageParam ? `?before=${pageParam}` : ''}`),
    initialPageParam: 0,
    getNextPageParam: (last) => (last.length === 20 ? last.at(-1)!.id : undefined),
  });
  const orders = query.data?.pages.flat();
  const active = orders?.filter(isActive) ?? [];
  const past = orders?.filter((o) => !isActive(o)) ?? [];
  return (
    <>
      <PageHeader title="Your orders"><ButtonLink to="/my/new">Pre-order fuel</ButtonLink></PageHeader>
      <Load query={{ data: orders, error: query.error as never, refetch: query.refetch }}>
        {() => (orders!.length === 0 ? <div className="card"><Empty art="car" title="No orders yet">Your pre-orders and their pickup codes will show here.</Empty></div> : (
          <div className="space-y-6">
            {active.map((o) => (
              <Link key={o.id} to={`/my/orders/${o.id}`} className="board block p-5 hover:bg-[#1d1d1d]">
                <div className="flex items-start justify-between gap-4">
                  <div><p className="text-white/75">{relativeDay(dayKey(o.slotStart))}, {timeRange(o.slotStart, o.slotEnd)}</p><p className="mt-1 text-xl font-semibold">{qty(o.qty, o.unit)} {o.fuelName}</p><p className="text-white/75">{reg(o.vehicleReg)}</p></div>
                  <div className="text-right">{o.status === 'pending' ? <StatusBadge status={o.status} /> : <><p className="text-sm text-white/75">Pickup code</p><p className="board-digits text-4xl leading-none">{o.pickupCode}</p></>}</div>
                </div>
              </Link>
            ))}
            {past.length > 0 && <Card title="Past orders"><ul className="-m-4 divide-y divide-line">{past.map((o) => <OrderRow key={o.id} order={o} />)}</ul></Card>}
            {query.hasNextPage && <Button variant="secondary" className="w-full" busy={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>Show older orders</Button>}
          </div>
        ))}
      </Load>
    </>
  );
}

function Progress({ order }: { order: Order }) {
  const steps = [
    { label: 'Sent', at: order.createdAt }, { label: 'Confirmed by the bunk', at: order.acceptedAt }, { label: 'You arrived', at: order.arrivedAt }, { label: 'Filled', at: order.completedAt },
  ].filter((s) => s.at || order.status !== 'completed');
  return (
    <ol className="space-y-3">
      {steps.map((s) => (
        <li key={s.label} className={cx('flex items-center gap-3', !s.at && 'text-ink-3')}>
          <span className={cx('grid size-6 shrink-0 place-items-center rounded-full', s.at ? 'bg-cobalt text-white' : 'border-2 border-line')} aria-hidden>{s.at && <Check className="size-4" />}</span>
          <span className="flex-1">{s.label}</span>{s.at && <span className="text-sm text-ink-2">{dateTime(s.at)}</span>}
        </li>
      ))}
    </ol>
  );
}

function Rate({ order }: { order: Order }) {
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState('');
  const send = useAction(() => api.post(`/my/orders/${order.id}/rating`, { rating, review }), { done: 'Thank you for telling us' });
  return (
    <Card title="How was it?">
      <Form onSubmit={() => send.mutate()}>
        <fieldset><legend className="sr-only">Rating</legend><div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="rounded-lg p-1.5 has-focus-visible:outline-3 has-focus-visible:outline-cobalt"><input type="radio" name="rating" className="sr-only" required checked={rating === n} onChange={() => setRating(n)} /><span className="sr-only">{n} out of 5</span><Star className={cx('size-8', n <= rating ? 'fill-signal text-signal' : 'text-ink-3')} aria-hidden /></label>
          ))}
        </div></fieldset>
        <Field label="Anything to add?" optional hint="Shown on our page with your first name"><Textarea maxLength={500} value={review} onChange={(e) => setReview(e.target.value)} /></Field>
        <Button type="submit" disabled={!rating} busy={send.isPending}>Send</Button>
      </Form>
    </Card>
  );
}

export function OrderDetail({ shop }: { shop: Shop }) {
  const { id } = useParams();
  const query = useApi<Order>(`/my/orders/${id}`);
  const [cancelling, setCancelling] = useState(false);
  const arrive = useAction(() => api.post(`/my/orders/${id}/arrive`), { done: 'The staff know you are here' });
  const cancel = useAction(() => api.post(`/my/orders/${id}/cancel`), { done: 'Pre-order cancelled', onDone: () => setCancelling(false) });
  return (
    <Load query={query}>
      {(o) => {
        const canArrive = o.status === 'accepted' && Date.now() >= Date.parse(o.slotStart) - 3_600_000;
        return (
          <div className="space-y-4">
            <PageHeader back={{ to: '/my', label: 'Your orders' }} title={`${qty(o.filledQty ?? o.qty, o.unit)} ${o.fuelName}`} note={`Order #${o.id}`}><StatusBadge status={o.status} /></PageHeader>
            {isActive(o) && (
              <div className="board relative overflow-hidden p-6 text-center">
                {o.status === 'pending' ? <><p className="text-xl font-semibold">Waiting for the bunk to confirm</p><p className="mt-1 text-white/75">This page updates by itself. Your pickup code appears once they confirm.</p></> : (
                  <>
                    <p className="text-white/75">Show this code at the pump</p>
                    <p className="board-digits my-1 text-7xl leading-none tracking-[0.08em]">{o.pickupCode}</p>
                    <p className="text-white/75">{relativeDay(dayKey(o.slotStart))}, {timeRange(o.slotStart, o.slotEnd)}</p>
                    {canArrive && <Button variant="signal" size="lg" className="mt-4 w-full" busy={arrive.isPending} onClick={() => arrive.mutate()}>I'm at the bunk</Button>}
                    {o.status === 'accepted' && !canArrive && <p className="mt-3 text-sm text-white/75">You can check in from one hour before your time.</p>}
                    {o.status === 'arrived' && <p className="mt-3 font-semibold text-signal">You are in the queue. Staff will call you to a pump.</p>}
                  </>
                )}
              </div>
            )}
            {o.status === 'rejected' && <Notice tone="bad">The bunk could not take this order: {o.reason}</Notice>}
            {o.status === 'expired' && <Notice>This order was not picked up in time, so the fuel was released.</Notice>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Card title="Details"><Figures>
                <Figure label="Vehicle">{reg(o.vehicleReg)}</Figure>
                <Figure label="Pickup">{relativeDay(dayKey(o.slotStart))}, {timeRange(o.slotStart, o.slotEnd)}</Figure>
                <Figure label="Payment">{payModeLabel[o.paidBy ?? o.payMode]}</Figure>
                <Figure label="Price">{money(o.filledRate ?? o.currentRate)} per {o.unit}</Figure>
                {o.notes && <Figure label="Your note">{o.notes}</Figure>}
                <Figure strong label={o.billedAmount ? 'Paid' : 'Estimate'}>{money(o.billedAmount ?? (o.mode === 'amount' ? o.amount : Math.round((o.qty * o.currentRate) / 1000)))}</Figure>
              </Figures></Card>
              <Card title="Progress"><Progress order={o} /></Card>
            </div>
            <div className="flex flex-wrap gap-2">
              {isActive(o) && <a className={buttonClass('secondary')} href={mapLink(shop)} target="_blank" rel="noreferrer"><MapPin className="size-5" aria-hidden />Directions</a>}
              {isActive(o) && <Button variant="ghost" onClick={() => setCancelling(true)}>Cancel order</Button>}
              {o.saleId && <ButtonLink variant="secondary" to={`/my/orders/${o.id}/bill`}>View bill</ButtonLink>}
              {!isActive(o) && <ButtonLink to={`/my/new?again=${o.id}`}>Order again</ButtonLink>}
            </div>
            {o.status === 'completed' && !o.rating && <Rate order={o} />}
            {cancelling && <Confirm title="Cancel this pre-order?" action="Cancel pre-order" busy={cancel.isPending} onClose={() => setCancelling(false)} onConfirm={() => cancel.mutate()}>Your pickup time goes to someone else. There is no charge.</Confirm>}
          </div>
        );
      }}
    </Load>
  );
}

export function OrderBill({ shop }: { shop: Shop }) {
  const { id } = useParams();
  const query = useApi<Sale>(`/my/orders/${id}/bill`);
  return <><PageHeader title="Bill" back={{ to: `/my/orders/${id}`, label: 'Order' }}><Button onClick={() => window.print()}>Print</Button></PageHeader><Load query={query}>{(sale) => <Bill sale={sale} bunk={shop.bunk} />}</Load></>;
}
