import { z } from 'zod';
import { badRequest } from './errors.js';

export { z };

export function parse(schema, input) {
  const result = schema.safeParse(input ?? {});
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const field = issue.path.join('.');
  const isPlain = /^[A-Z].*[.]$/.test(issue.message); // our own messages are sentences
  throw badRequest(isPlain || !field ? issue.message : `${field}: ${issue.message}`, { field });
}

export const id = z.coerce.number().int().positive();
export const text = (max = 200) => z.string().trim().max(max);
export const required = (label, max = 200) =>
  z.string({ error: `${label} is required.` }).trim().min(1, `${label} is required.`).max(max);
export const optionalText = (max = 200) =>
  text(max).nullish().transform((v) => v || null);
export const paise = z.number().int().min(0).max(1e12);
export const milli = z.number().int().min(0).max(1e12);
export const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date.');
export const payMode = z.enum(['cash', 'upi', 'card', 'credit']);

/** Indian mobile number, stored as its 10 digits. */
export const phone = z
  .string({ error: 'Mobile number is required.' })
  .transform((v) => v.replace(/\D/g, '').replace(/^(?:0|91)(?=\d{10}$)/, ''))
  .refine((v) => /^[6-9]\d{9}$/.test(v), 'Enter a valid 10-digit mobile number.');

export const regNo = z
  .string({ error: 'Vehicle number is required.' })
  .transform((v) => v.toUpperCase().replace(/[^A-Z0-9]/g, ''))
  .refine((v) => /^[A-Z0-9]{4,12}$/.test(v), 'Enter a valid vehicle number.');

export const optionalRegNo = z
  .string()
  .nullish()
  .transform((v) => (v ? v.toUpperCase().replace(/[^A-Z0-9]/g, '') : null) || null)
  .refine((v) => v === null || /^[A-Z0-9]{4,12}$/.test(v), 'Enter a valid vehicle number.');

// bcrypt ignores everything after 72 bytes, so longer passwords are refused.
export const password = z
  .string({ error: 'Password is required.' })
  .min(8, 'Use at least 8 characters for the password.')
  .refine((v) => Buffer.byteLength(v) <= 72, 'Use a password of 72 characters or fewer.');
