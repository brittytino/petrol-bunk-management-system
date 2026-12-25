// Usage: npm run reset-password -- <mobile number>
// For an owner who is locked out. Everyone else can be reset from the People page.
import { one, run } from '../src/db.js';
import { endAllSessions, hashPassword } from '../src/lib/auth.js';
import { audit } from '../src/lib/audit.js';
import { randomBytes } from 'node:crypto';

const phone = (process.argv[2] ?? '').replace(/\D/g, '').slice(-10);
const user = phone && one('SELECT id, name, role FROM users WHERE phone = ?', phone);
if (!user) {
  console.error(phone ? `No account uses ${phone}.` : 'Usage: npm run reset-password -- <mobile number>');
  process.exit(1);
}
const password = randomBytes(6).toString('hex');
run('UPDATE users SET password_hash = ?, must_change_password = 1, active = 1 WHERE id = ?', await hashPassword(password), user.id);
endAllSessions(user.id);
audit(null, 'password.reset', { name: user.name, by: 'command line' });
console.log(`Temporary password for ${user.name} (${user.role}): ${password}\nThey will be asked to choose a new one when they sign in.`);
