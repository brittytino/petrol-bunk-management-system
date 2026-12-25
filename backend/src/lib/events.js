// Live updates over Server-Sent Events. A message only names what changed; the
// browser refetches through the normal API, so access rules live in one place.
const clients = new Set();

export function subscribe(req, res) {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();
  res.write('retry: 3000\n\n');
  const client = { res, userId: req.user.id, isStaff: req.user.role !== 'customer', token: req.sessionToken };
  clients.add(client);
  req.on('close', () => clients.delete(client));
}

function send(filter, event) {
  const data = `data: ${JSON.stringify(event)}\n\n`;
  for (const client of clients) if (filter(client)) client.res.write(data);
}

export const toStaff = (event) => send((c) => c.isStaff, event);
export const toUser = (userId, event) => send((c) => c.userId === userId, event);
export const toEveryone = (event) => send(() => true, event);

/** Ends streams whose session was signed out or whose user was disabled. */
export function disconnect(match) {
  for (const client of clients) {
    if (match(client)) {
      clients.delete(client);
      client.res.end();
    }
  }
}

export const clientCount = () => clients.size;

const heartbeat = setInterval(() => {
  for (const client of clients) client.res.write(': ping\n\n');
}, 25_000);
heartbeat.unref();
