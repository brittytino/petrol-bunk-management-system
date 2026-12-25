// Dates are local to the bunk (config sets process.env.TZ). Timestamps are
// stored as UTC ISO strings, which sort correctly as text.
export const now = () => new Date().toISOString();

const pad = (n) => String(n).padStart(2, '0');

export function dateKey(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(key, days) {
  const [y, m, d] = key.split('-').map(Number);
  return dateKey(new Date(y, m - 1, d + days));
}

/** Local wall-clock time on a date key, as a Date. "24:00" is next midnight. */
export function atTime(key, hhmm) {
  const [y, m, d] = key.split('-').map(Number);
  const [h, min] = hhmm.split(':').map(Number);
  return new Date(y, m - 1, d, h, min);
}

/** Indian financial year label, e.g. "2026-27" for 1 Apr 2026 to 31 Mar 2027. */
export function financialYear(key) {
  const [y, m] = key.split('-').map(Number);
  const start = m >= 4 ? y : y - 1;
  return `${start}-${pad((start + 1) % 100)}`;
}

export function listDays(from, to) {
  const days = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  return days;
}
