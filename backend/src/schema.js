// Each entry is applied once, in order; PRAGMA user_version records progress.
// Never edit a released migration. Append a new one.
//
// Units: money is integer paise, fuel is integer millilitres (grams for CNG).
// Rates are paise per litre or per kg. Integers keep every total exact.

export const migrations = [
  /* 1: initial schema */ `
  CREATE TABLE settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE counters (
    name  TEXT PRIMARY KEY,
    value INTEGER NOT NULL
  );

  CREATE TABLE credit_accounts (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    name         TEXT NOT NULL,
    contact_name TEXT,
    phone        TEXT,
    gstin        TEXT,
    address      TEXT,
    vehicles     TEXT NOT NULL DEFAULT '[]',
    credit_limit INTEGER NOT NULL DEFAULT 0 CHECK (credit_limit >= 0),
    balance      INTEGER NOT NULL DEFAULT 0,
    active       INTEGER NOT NULL DEFAULT 1,
    created_at   TEXT NOT NULL
  );

  CREATE TABLE users (
    id                   INTEGER PRIMARY KEY AUTOINCREMENT,
    role                 TEXT NOT NULL CHECK (role IN ('owner','manager','attendant','customer')),
    name                 TEXT NOT NULL,
    phone                TEXT NOT NULL UNIQUE,
    email                TEXT,
    password_hash        TEXT NOT NULL,
    must_change_password INTEGER NOT NULL DEFAULT 0,
    active               INTEGER NOT NULL DEFAULT 1,
    credit_account_id    INTEGER REFERENCES credit_accounts(id),
    created_at           TEXT NOT NULL,
    last_login_at        TEXT
  );
  CREATE INDEX idx_users_role ON users(role);

  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    ip         TEXT,
    user_agent TEXT
  );
  CREATE INDEX idx_sessions_user ON sessions(user_id);

  CREATE TABLE fuels (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL UNIQUE COLLATE NOCASE,
    unit       TEXT NOT NULL DEFAULT 'L' CHECK (unit IN ('L','kg')),
    price      INTEGER NOT NULL CHECK (price > 0),
    commission INTEGER NOT NULL DEFAULT 0 CHECK (commission >= 0),
    color      TEXT NOT NULL DEFAULT '#0b5d66',
    active     INTEGER NOT NULL DEFAULT 1,
    sort       INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE price_history (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    fuel_id    INTEGER NOT NULL REFERENCES fuels(id),
    price      INTEGER NOT NULL,
    previous   INTEGER,
    user_id    INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL
  );
  CREATE INDEX idx_price_history_fuel ON price_history(fuel_id, created_at);

  CREATE TABLE tanks (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL UNIQUE COLLATE NOCASE,
    fuel_id    INTEGER NOT NULL REFERENCES fuels(id),
    capacity   INTEGER NOT NULL CHECK (capacity > 0),
    dead_stock INTEGER NOT NULL DEFAULT 0 CHECK (dead_stock >= 0),
    low_level  INTEGER NOT NULL DEFAULT 0 CHECK (low_level >= 0),
    stock      INTEGER NOT NULL DEFAULT 0,
    active     INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE nozzles (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    name    TEXT NOT NULL UNIQUE COLLATE NOCASE,
    tank_id INTEGER NOT NULL REFERENCES tanks(id),
    meter   INTEGER NOT NULL DEFAULT 0 CHECK (meter >= 0),
    active  INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE vehicles (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       INTEGER NOT NULL REFERENCES users(id),
    reg_no        TEXT NOT NULL,
    type          TEXT NOT NULL,
    label         TEXT,
    fuel_id       INTEGER NOT NULL REFERENCES fuels(id),
    tank_capacity INTEGER,
    active        INTEGER NOT NULL DEFAULT 1,
    created_at    TEXT NOT NULL
  );
  CREATE UNIQUE INDEX idx_vehicles_user_reg ON vehicles(user_id, reg_no) WHERE active = 1;

  CREATE TABLE shifts (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id        INTEGER NOT NULL REFERENCES users(id),
    business_date  TEXT NOT NULL,
    status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
    opening_cash   INTEGER NOT NULL DEFAULT 0 CHECK (opening_cash >= 0),
    opened_at      TEXT NOT NULL,
    opened_by      INTEGER NOT NULL REFERENCES users(id),
    closed_at      TEXT,
    closed_by      INTEGER REFERENCES users(id),
    fuel_value     INTEGER,
    product_value  INTEGER,
    credit_value   INTEGER,
    receipts_value INTEGER,
    expense_value  INTEGER,
    upi_total      INTEGER,
    card_total     INTEGER,
    expected_cash  INTEGER,
    cash_counted   INTEGER,
    difference     INTEGER,
    denominations  TEXT,
    note           TEXT
  );
  CREATE UNIQUE INDEX idx_shifts_one_open ON shifts(user_id) WHERE status = 'open';
  CREATE INDEX idx_shifts_date ON shifts(business_date);

  -- A nozzle gets one row per price in force during the shift. A price change
  -- closes the running row at the meter reading and starts another.
  CREATE TABLE shift_nozzles (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    shift_id   INTEGER NOT NULL REFERENCES shifts(id),
    nozzle_id  INTEGER NOT NULL REFERENCES nozzles(id),
    tank_id    INTEGER NOT NULL REFERENCES tanks(id),
    fuel_id    INTEGER NOT NULL REFERENCES fuels(id),
    rate       INTEGER NOT NULL,
    commission INTEGER NOT NULL DEFAULT 0,
    opening    INTEGER NOT NULL,
    closing    INTEGER,
    test_qty   INTEGER NOT NULL DEFAULT 0,
    qty        INTEGER,
    value      INTEGER
  );
  CREATE INDEX idx_shift_nozzles_shift ON shift_nozzles(shift_id);
  CREATE UNIQUE INDEX idx_nozzle_one_open ON shift_nozzles(nozzle_id) WHERE closing IS NULL;

  CREATE TABLE products (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    name      TEXT NOT NULL UNIQUE COLLATE NOCASE,
    unit      TEXT NOT NULL DEFAULT 'pc',
    hsn       TEXT,
    gst_rate  INTEGER NOT NULL DEFAULT 18,
    price     INTEGER NOT NULL CHECK (price >= 0),
    cost      INTEGER NOT NULL DEFAULT 0 CHECK (cost >= 0),
    stock     INTEGER NOT NULL DEFAULT 0,
    low_level INTEGER NOT NULL DEFAULT 0,
    active    INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE orders (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       INTEGER NOT NULL REFERENCES users(id),
    vehicle_id    INTEGER REFERENCES vehicles(id),
    vehicle_reg   TEXT NOT NULL,
    fuel_id       INTEGER NOT NULL REFERENCES fuels(id),
    mode          TEXT NOT NULL CHECK (mode IN ('qty','amount')),
    qty           INTEGER NOT NULL CHECK (qty > 0),
    rate          INTEGER NOT NULL,
    amount        INTEGER NOT NULL,
    slot_start    TEXT NOT NULL,
    slot_end      TEXT NOT NULL,
    pay_mode      TEXT NOT NULL CHECK (pay_mode IN ('cash','upi','card','credit')),
    notes         TEXT,
    pickup_code   TEXT NOT NULL,
    status        TEXT NOT NULL CHECK (status IN
                    ('pending','accepted','arrived','completed','rejected','cancelled','expired')),
    reason        TEXT,
    created_at    TEXT NOT NULL,
    accepted_at   TEXT,
    arrived_at    TEXT,
    completed_at  TEXT,
    closed_at     TEXT,
    rating        INTEGER CHECK (rating BETWEEN 1 AND 5),
    review        TEXT,
    reviewed_at   TEXT,
    review_hidden INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX idx_orders_user ON orders(user_id, created_at);
  CREATE INDEX idx_orders_status ON orders(status, slot_start);
  CREATE INDEX idx_orders_slot ON orders(slot_start);
  CREATE UNIQUE INDEX idx_orders_active_code ON orders(pickup_code)
    WHERE status IN ('pending','accepted','arrived');

  CREATE TABLE sales (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    bill_no           TEXT NOT NULL UNIQUE,
    shift_id          INTEGER NOT NULL REFERENCES shifts(id),
    user_id           INTEGER NOT NULL REFERENCES users(id),
    order_id          INTEGER REFERENCES orders(id),
    credit_account_id INTEGER REFERENCES credit_accounts(id),
    customer_name     TEXT,
    customer_phone    TEXT,
    vehicle_reg       TEXT,
    pay_mode          TEXT NOT NULL CHECK (pay_mode IN ('cash','upi','card','credit')),
    reference         TEXT,
    total             INTEGER NOT NULL CHECK (total > 0),
    business_date     TEXT NOT NULL,
    created_at        TEXT NOT NULL,
    voided_at         TEXT,
    voided_by         INTEGER REFERENCES users(id),
    void_reason       TEXT
  );
  CREATE INDEX idx_sales_shift ON sales(shift_id);
  CREATE INDEX idx_sales_date ON sales(business_date);
  CREATE UNIQUE INDEX idx_sales_order ON sales(order_id)
    WHERE order_id IS NOT NULL AND voided_at IS NULL;

  CREATE TABLE sale_items (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    sale_id    INTEGER NOT NULL REFERENCES sales(id),
    kind       TEXT NOT NULL CHECK (kind IN ('fuel','product')),
    name       TEXT NOT NULL,
    unit       TEXT NOT NULL,
    fuel_id    INTEGER REFERENCES fuels(id),
    nozzle_id  INTEGER REFERENCES nozzles(id),
    tank_id    INTEGER REFERENCES tanks(id),
    product_id INTEGER REFERENCES products(id),
    hsn        TEXT,
    gst_rate   INTEGER NOT NULL DEFAULT 0,
    qty        INTEGER NOT NULL CHECK (qty > 0),
    rate       INTEGER NOT NULL,
    cost       INTEGER NOT NULL DEFAULT 0,
    amount     INTEGER NOT NULL
  );
  CREATE INDEX idx_sale_items_sale ON sale_items(sale_id);

  CREATE TABLE product_movements (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id    INTEGER NOT NULL REFERENCES products(id),
    kind          TEXT NOT NULL CHECK (kind IN ('opening','purchase','sale','void','adjust')),
    qty           INTEGER NOT NULL,
    balance_after INTEGER NOT NULL,
    sale_id       INTEGER REFERENCES sales(id),
    note          TEXT,
    user_id       INTEGER REFERENCES users(id),
    created_at    TEXT NOT NULL
  );
  CREATE INDEX idx_product_movements ON product_movements(product_id, id);

  CREATE TABLE deliveries (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    tank_id       INTEGER NOT NULL REFERENCES tanks(id),
    fuel_id       INTEGER NOT NULL REFERENCES fuels(id),
    business_date TEXT NOT NULL,
    invoice_no    TEXT,
    invoice_qty   INTEGER,
    qty           INTEGER NOT NULL CHECK (qty > 0),
    amount        INTEGER,
    supplier      TEXT,
    tanker_no     TEXT,
    density       REAL,
    temperature   REAL,
    note          TEXT,
    user_id       INTEGER NOT NULL REFERENCES users(id),
    created_at    TEXT NOT NULL
  );
  CREATE INDEX idx_deliveries_date ON deliveries(business_date);

  CREATE TABLE dips (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    tank_id       INTEGER NOT NULL REFERENCES tanks(id),
    business_date TEXT NOT NULL,
    measured      INTEGER NOT NULL CHECK (measured >= 0),
    book          INTEGER NOT NULL,
    variance      INTEGER NOT NULL,
    adjusted      INTEGER NOT NULL,
    water_mm      INTEGER,
    note          TEXT,
    user_id       INTEGER NOT NULL REFERENCES users(id),
    created_at    TEXT NOT NULL
  );
  CREATE INDEX idx_dips_tank ON dips(tank_id, business_date);

  CREATE TABLE tank_movements (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    tank_id       INTEGER NOT NULL REFERENCES tanks(id),
    kind          TEXT NOT NULL CHECK (kind IN ('opening','delivery','sale','dip')),
    qty           INTEGER NOT NULL,
    balance_after INTEGER NOT NULL,
    ref_id        INTEGER,
    business_date TEXT NOT NULL,
    created_at    TEXT NOT NULL
  );
  CREATE INDEX idx_tank_movements ON tank_movements(tank_id, business_date, id);

  CREATE TABLE ledger_entries (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    credit_account_id INTEGER NOT NULL REFERENCES credit_accounts(id),
    kind              TEXT NOT NULL CHECK (kind IN ('opening','sale','payment','void','adjust')),
    amount            INTEGER NOT NULL,
    balance_after     INTEGER NOT NULL,
    pay_mode          TEXT CHECK (pay_mode IN ('cash','upi','card','bank')),
    reference         TEXT,
    note              TEXT,
    sale_id           INTEGER REFERENCES sales(id),
    shift_id          INTEGER REFERENCES shifts(id),
    user_id           INTEGER NOT NULL REFERENCES users(id),
    business_date     TEXT NOT NULL,
    created_at        TEXT NOT NULL
  );
  CREATE INDEX idx_ledger_account ON ledger_entries(credit_account_id, id);
  CREATE INDEX idx_ledger_shift ON ledger_entries(shift_id);

  CREATE TABLE cash_entries (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    kind          TEXT NOT NULL CHECK (kind IN ('expense','deposit','cash_in')),
    category      TEXT NOT NULL,
    amount        INTEGER NOT NULL CHECK (amount > 0),
    shift_id      INTEGER REFERENCES shifts(id),
    reference     TEXT,
    note          TEXT,
    business_date TEXT NOT NULL,
    user_id       INTEGER NOT NULL REFERENCES users(id),
    created_at    TEXT NOT NULL
  );
  CREATE INDEX idx_cash_entries_date ON cash_entries(business_date);
  CREATE INDEX idx_cash_entries_shift ON cash_entries(shift_id);

  CREATE TABLE notifications (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users(id),
    title      TEXT NOT NULL,
    body       TEXT NOT NULL,
    link       TEXT,
    read_at    TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX idx_notifications_user ON notifications(user_id, id);

  CREATE TABLE audit_log (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER REFERENCES users(id),
    action     TEXT NOT NULL,
    detail     TEXT NOT NULL DEFAULT '{}',
    ip         TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX idx_audit_created ON audit_log(created_at);
  `,
];
