import type { OrderStatus, PayMode } from './types';

let timeZone = 'Asia/Kolkata';
/** The bunk's clock, from the server. Pickup times must not follow the phone's time zone. */
export const setTimeZone = (tz: string) => { timeZone = tz; };

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const inrWhole = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

export const money = (paise: number | null | undefined) => (paise == null ? '–' : inr.format(paise / 100));
export const moneyWhole = (paise: number | null | undefined) => (paise == null ? '–' : inrWhole.format(Math.round(paise / 100)));
/** Short form for axes: ₹45K, ₹1.2L, ₹3Cr. */
export function moneyShort(paise: number) {
  const v = paise / 100;
  const short = (n: number, s: string) => `₹${Number(n.toFixed(1))}${s}`;
  if (v >= 1e7) return short(v / 1e7, 'Cr');
  if (v >= 1e5) return short(v / 1e5, 'L');
  if (v >= 1e3) return short(v / 1e3, 'K');
  return `₹${v}`;
}
export const signedMoney = (paise: number) => (paise > 0 ? `+${money(paise)}` : money(paise));

export const qty = (milli: number | null | undefined, unit = 'L', digits = 2) =>
  milli == null ? '–' : `${(milli / 1000).toLocaleString('en-IN', { maximumFractionDigits: digits })} ${unit}`;

const dateFormat = (options: Intl.DateTimeFormatOptions) => (iso: string | Date) =>
  new Intl.DateTimeFormat('en-IN', { timeZone, ...options }).format(typeof iso === 'string' ? new Date(iso) : iso);
export const time = (iso: string) => dateFormat({ hour: 'numeric', minute: '2-digit', hour12: true })(iso);
export const dateTime = (iso: string) => dateFormat({ day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })(iso);
export const timeRange = (start: string, end: string) => `${time(start)} – ${time(end)}`;

/** Today as YYYY-MM-DD on the bunk's clock. */
export const dayKey = (date: Date | string = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(date));
export function shiftDay(key: string, days: number) {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
/** A YYYY-MM-DD business date, for people. */
export const day = (key: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', ...options }).format(new Date(`${key}T00:00:00Z`));
export function relativeDay(key: string) {
  const today = dayKey();
  if (key === today) return 'Today';
  if (key === shiftDay(today, 1)) return 'Tomorrow';
  if (key === shiftDay(today, -1)) return 'Yesterday';
  return day(key, { weekday: 'short', day: 'numeric', month: 'short' });
}

/** TN37AB1234 to TN 37 AB 1234. */
export function reg(no: string | null | undefined) {
  if (!no) return '';
  const m = /^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{1,4})$/.exec(no) ?? /^(\d{2})(BH)(\d{4})([A-Z]{1,2})$/.exec(no);
  return m ? m.slice(1).filter(Boolean).join(' ') : no;
}
export const phone = (digits: string) => (/^\d{10}$/.test(digits) ? `${digits.slice(0, 5)} ${digits.slice(5)}` : digits);

export const payModeLabel: Record<PayMode, string> = { cash: 'Cash', upi: 'UPI', card: 'Card', credit: 'Khata' };
export const statusLabel: Record<OrderStatus, string> = {
  pending: 'Waiting', accepted: 'Confirmed', arrived: 'At the bunk', completed: 'Filled', rejected: 'Declined', cancelled: 'Cancelled', expired: 'Expired',
};

export const whatsappLink = (number: string, text = '') => {
  const digits = number.replace(/\D/g, '').replace(/^0+/, '');
  return `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
};

export const fuelAmount = (milli: number, rate: number) => Math.round((milli * rate) / 1000);
export const fuelQty = (paise: number, rate: number) => Math.round((paise * 1000) / rate);
