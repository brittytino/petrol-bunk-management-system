![A car filling up at a petrol bunk, with the words Order ahead, pull in, fill, go](docs/landing.png)

# Petrol bunk

[![Licence: MIT](https://img.shields.io/badge/licence-MIT-2f63ff)](LICENSE) [![Contributions welcome](https://img.shields.io/badge/contributions-welcome-111111)](CONTRIBUTING.md)

Software to run one petrol bunk from its own server. Customers pre-order fuel from their phones. Staff bill, run shifts and count cash. The owner sees stock, credit and profit. All the data stays on your machine.

![The Today screen: sales, tank levels and who is on duty](docs/today.png)

| Pre-order, on the customer's phone | Queue, on the attendant's phone |
| --- | --- |
| ![Pre-order page](docs/customer.png) | ![Staff queue](docs/queue.png) |

## What it does

**Customers** save their vehicles, pick a time slot, and get a 4-digit pickup code. They pay at the pump, see their bills, and rate the visit. Regulars with a khata account can order on credit and read their statement.

**Attendants** open a shift with their nozzles and float, fill pre-orders by code, make bills, show a UPI QR code for the exact amount, and close the shift with meter readings and a cash count. The software works out how much cash should be there.

**Managers** get:

- a day sheet, sales, stock register, GST and staff reports, to print or download as CSV
- tank levels, tanker deliveries and dip readings, with variation tracked
- khata accounts with credit limits, payments and statements
- the cash book: handovers, floats, expenses and bank deposits
- products such as oils and coolant, with stock
- price changes that split running shifts at the meter reading, so each litre is billed at the right price

**Owners** also set up pumps, tanks, staff and rules, download backups, and read a log of who changed what.

## Try it

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
npm run setup
npm run demo
```

Open http://localhost:5000. The demo has two weeks of made-up trade in its own database, and prints its sign-ins when it starts.

## Install at the bunk

Any always-on computer works. A small PC with 2 GB of memory is enough.

### With Docker

```bash
git clone https://github.com/brittytino/petrol-bunk-management-system.git bunk
cd bunk
docker compose up -d --build
docker compose logs bunk
```

The log shows a **setup code**. Open `http://<server address>:5000`, enter the code, and follow the three steps: your sign-in, the bunk, and the fuels.

### Without Docker

On Debian or Ubuntu, with Node.js 22.12 or newer and git installed:

```bash
sudo useradd --system --home /opt/bunk --shell /usr/sbin/nologin bunk
sudo git clone https://github.com/brittytino/petrol-bunk-management-system.git /opt/bunk
cd /opt/bunk
sudo npm run setup
sudo install -d -o bunk -g bunk data
sudo cp deploy/bunk.service /etc/systemd/system/
sudo systemctl enable --now bunk
sudo journalctl -u bunk | grep "setup code"
```

### Let customers reach it from outside

Staff can use the bunk's Wi-Fi. For customers, the server needs a domain name and HTTPS. **Do not open it to the internet over plain HTTP**, because passwords would travel unprotected.

With Docker, point your domain at the server, open ports 80 and 443, and put this in `.env`:

```
DOMAIN=bunk.example.com
TRUST_PROXY=1
```

Then run `docker compose --profile https up -d --build`. Certificates are fetched and renewed for you. Also block port 5000 at your router or firewall.

With your own reverse proxy, set `TRUST_PROXY=1`, pass the original `Host` header through, and turn off response buffering for `/api/events`.

## First day

1. **Pumps and tanks:** set each nozzle's meter to what the dispenser shows, and check the tank levels.
2. **Prices:** enter your commission per litre, so profit estimates work.
3. **People:** add staff. Each gets a temporary password to change at first sign-in.
4. **Khata** and **Products:** add credit customers with what they already owe, and what you sell besides fuel.
5. **Settings:** set pickup slots and pre-order limits.

## Every day

1. An attendant opens a shift, checking the meters against the dispenser.
2. They fill pre-orders from the queue, and bill credit sales, products and anyone who wants a bill. Other cash sales need no bill, because the meters count them.
3. At the end they enter closing readings, the UPI and card totals, and the cash count. The screen shows any shortage before they confirm.
4. The manager takes a dip between shifts, records deliveries and deposits, and prints the day sheet.

Fuel stock drops when a shift closes. A bill can be cancelled only while its shift is open.

## Backups

A backup is made every day, and the last 14 are kept. They are on the same machine, so **download one each week** from *Backups and log*, or (without Docker) set `BACKUP_DIR` in `.env` to another disk.

To restore, stop the server first. The current data is kept as a `before-restore` file.

```bash
# Docker: put the file in this folder first
docker compose stop bunk
docker compose run --rm -v "$PWD:/restore:ro" bunk node scripts/restore.js /restore/bunk-20260101-020000.db
docker compose start bunk

# Without Docker
sudo systemctl stop bunk
cd /opt/bunk && sudo -u bunk node backend/scripts/restore.js bunk-20260101-020000.db
sudo systemctl start bunk
```

## Update

Download a backup, then:

```bash
git pull && docker compose up -d --build                                  # Docker
sudo git pull && sudo npm run setup && sudo systemctl restart bunk        # without Docker
```

## Forgotten passwords

A manager or the owner can reset one under *People*. If the owner is locked out, run this on the server with the owner's mobile number:

```bash
docker compose exec bunk node scripts/reset-password.js 9876543210        # Docker
sudo -u bunk node backend/scripts/reset-password.js 9876543210            # without Docker
```

## Settings file

Everything in [`.env.example`](.env.example) is optional. Copy it to `.env` to change the port, time zone, backup location or proxy setting.

**SMS or WhatsApp messages.** In-app messages work without any setup. To send them out as well, set `NOTIFY_WEBHOOK_URL` to your gateway or a small relay. Each message is a JSON POST:

```json
{ "to": { "name": "Asha", "phone": "+919876543210" }, "title": "Pre-order confirmed", "message": "…", "bunk": "My Bunk", "sentAt": "2026-01-01T04:30:00.000Z" }
```

With `NOTIFY_WEBHOOK_SECRET` set, `X-Signature` carries the hex HMAC-SHA256 of the body.

## Limits

- One bunk per install.
- Customers pay at the pump. There is no online payment, which would need a payment gateway account.
- UPI payments are not confirmed automatically. Check the UPI app before the vehicle leaves.
- Meter readings are typed in. It does not connect to dispensers or tank gauges.
- Profit is an estimate from your commission and margins. It is not a set of accounts.

## The project's public page

`landing/` is a separate static page that introduces this software. It has no server and holds no bunk data. `vercel.json` is set up for it: import the repository in Vercel and deploy without changing any setting. Any static host works too, with `npm run build:landing` and the `dist-landing` folder.

The app itself does not run on Vercel. It needs a disk and an always-on server, so run it with Docker as described above.

## For developers

```bash
npm ci && npm --prefix backend ci
npm run dev      # web on :3000, API on :5000
npm test
npm run lint
npm run build
```

The server is Node.js, Express and SQLite, in `backend/`. The web app is React, TypeScript and Tailwind, in `src/`. Money is stored as whole paise and fuel as whole millilitres, so totals are exact. To change the database, add a migration to the end of `backend/src/schema.js`.

`docs/archive` holds the documents of the earlier multi-station college project. They do not describe this software.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) to get started, and [SECURITY.md](SECURITY.md) to report a security problem. Changes are listed in [CHANGELOG.md](CHANGELOG.md).

## Licence

[MIT](LICENSE). The fonts (Anton, Archivo and JetBrains Mono) are under the SIL Open Font License, and the interface icons are from Lucide under the ISC licence. All other drawings were made for this project.
