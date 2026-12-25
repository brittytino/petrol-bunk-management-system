import { one, run, sql, tx } from '../db.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { audit } from '../lib/audit.js';
import { dateKey, now } from '../lib/time.js';
import { formatMoney } from '../lib/units.js';

/** Positive amounts are owed to the bunk. Must run inside a transaction. */
export function postLedger(accountId, kind, amount, extra) {
  sql('UPDATE credit_accounts SET balance = balance + ? WHERE id = ?').run(amount, accountId);
  const { balance } = one('SELECT balance FROM credit_accounts WHERE id = ?', accountId);
  const { lastInsertRowid } = run(
    `INSERT INTO ledger_entries (credit_account_id, kind, amount, balance_after, pay_mode, reference, note, sale_id, shift_id,
                                 user_id, business_date, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    accountId, kind, amount, balance, extra.payMode ?? null, extra.reference ?? null, extra.note ?? null,
    extra.saleId ?? null, extra.shiftId ?? null, extra.userId, extra.businessDate ?? dateKey(), now(),
  );
  return { id: Number(lastInsertRowid), balance };
}

export function chargeAccount(accountId, amount, extra) {
  const account = one('SELECT * FROM credit_accounts WHERE id = ?', accountId);
  if (!account) throw notFound('Credit account');
  if (!account.active) throw conflict(`${account.name}'s credit account is closed.`);
  if (account.balance + amount > account.creditLimit) {
    const left = Math.max(0, account.creditLimit - account.balance);
    throw conflict(`${account.name} has ${formatMoney(left)} of credit left, less than this bill of ${formatMoney(amount)}.`);
  }
  return postLedger(accountId, 'sale', amount, extra);
}

/** The shift a money entry belongs to: the actor's own open shift, or one a manager picks. */
export function resolveShift(actor, shiftId) {
  if (actor.role === 'attendant') {
    const own = one("SELECT * FROM shifts WHERE user_id = ? AND status = 'open'", actor.id);
    if (!own) throw conflict('Open your shift first.');
    return own;
  }
  if (!shiftId) return null;
  const shift = one("SELECT * FROM shifts WHERE id = ? AND status = 'open'", shiftId);
  if (!shift) throw conflict('That shift is already closed.');
  return shift;
}

export function receivePayment(actor, accountId, input) {
  return tx(() => {
    const account = one('SELECT * FROM credit_accounts WHERE id = ?', accountId);
    if (!account) throw notFound('Credit account');
    const shift = resolveShift(actor, input.shiftId);
    if (shift && input.payMode === 'bank') {
      throw badRequest('A bank transfer does not pass through a shift. Record it against the office.');
    }
    const entry = postLedger(accountId, 'payment', -input.amount, {
      payMode: input.payMode, reference: input.reference, note: input.note, userId: actor.id,
      shiftId: shift?.id, businessDate: shift?.businessDate,
    });
    audit(actor, 'credit.payment', { account: account.name, amount: input.amount, payMode: input.payMode });
    return entry;
  });
}

export function adjustAccount(actor, accountId, input) {
  return tx(() => {
    const account = one('SELECT * FROM credit_accounts WHERE id = ?', accountId);
    if (!account) throw notFound('Credit account');
    const entry = postLedger(accountId, 'adjust', input.amount, { note: input.note, userId: actor.id });
    audit(actor, 'credit.adjust', { account: account.name, amount: input.amount, note: input.note });
    return entry;
  });
}
