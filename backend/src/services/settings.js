import { run, value } from '../db.js';
import { z, required, optionalText } from '../lib/validate.js';


const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter a time as HH:MM.');

export const bunkSchema = z.object({
  name: required('Bunk name', 100),
  company: optionalText(60),
  dealerCode: optionalText(40),
  address: required('Address', 300),
  city: required('City', 80),
  state: optionalText(80),
  pincode: optionalText(10),
  phone: required('Contact number', 20),
  whatsapp: optionalText(20),
  email: z.union([z.literal(''), z.email('Enter a valid email address.')]).nullish().transform((v) => v || null),
  gstin: optionalText(20),
  latitude: z.number().min(-90).max(90).nullish().transform((v) => v ?? null),
  longitude: z.number().min(-180).max(180).nullish().transform((v) => v ?? null),
  upiId: z
    .union([z.literal(''), z.string().trim().regex(/^[\w.-]{2,}@[a-zA-Z][\w.-]*$/, 'Enter a valid UPI ID, for example name@bank.')])
    .nullish()
    .transform((v) => v || null),
  open24: z.boolean(),
  openTime: time,
  closeTime: time,
  services: z.array(z.string().trim().min(1).max(40)).max(20),
  receiptNote: optionalText(200),
});

export const preorderSchema = z.object({
  enabled: z.boolean(),
  autoAccept: z.boolean(),
  slotMinutes: z.union([z.literal(15), z.literal(30), z.literal(60)]),
  slotCapacity: z.number().int().min(1).max(500),
  daysAhead: z.number().int().min(0).max(14),
  minQty: z.number().int().min(500).max(1e6),
  maxQty: z.number().int().min(1000).max(1e7),
  maxActive: z.number().int().min(1).max(20),
  graceMinutes: z.number().int().min(0).max(1440),
}).refine((v) => v.maxQty >= v.minQty, 'The largest order must be at least the smallest order.');

const defaults = {
  bunk: {
    name: 'My Petrol Bunk', company: null, dealerCode: null, address: '', city: '', state: null, pincode: null,
    phone: '', whatsapp: null, email: null, gstin: null, latitude: null, longitude: null, upiId: null,
    open24: false, openTime: '06:00', closeTime: '22:00', services: [], receiptNote: 'Thank you. Drive safely.',
  },
  preorder: {
    enabled: true, autoAccept: false, slotMinutes: 30, slotCapacity: 8, daysAhead: 2,
    minQty: 1000, maxQty: 200_000, maxActive: 3, graceMinutes: 60,
  },
};

export function getSetting(key) {
  const stored = value('SELECT value FROM settings WHERE key = ?', key);
  return { ...defaults[key], ...(stored ? JSON.parse(stored) : {}) };
}

export function saveSetting(key, data) {
  run(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    key, JSON.stringify(data),
  );
}

export const isSetUp = () => Boolean(value("SELECT 1 FROM users WHERE role = 'owner' LIMIT 1"));
