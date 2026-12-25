// Spreadsheets run cells that start with these as formulas, and names come
// from customers.
const cell = (value) => {
  if (value === null || value === undefined) return '';
  let s = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

export const rupees = (paise) => (paise == null ? '' : Number((paise / 100).toFixed(2)));
export const units = (milli) => (milli == null ? '' : Number((milli / 1000).toFixed(3)));

/** columns: [header, row => value][] */
export function sendCsv(res, filename, columns, rows) {
  const lines = [columns.map(([header]) => cell(header)).join(',')];
  for (const row of rows) lines.push(columns.map(([, get]) => cell(get(row))).join(','));
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.attachment(filename);
  // The BOM makes Excel read ₹ and Indian names as UTF-8.
  res.send(`\uFEFF${lines.join('\r\n')}\r\n`);
}
