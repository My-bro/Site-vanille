-- Tous les montants sont en centimes, toutes les dates en ISO 8601 UTC.

CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL CHECK (category IN ('vanille', 'epices')),
  origin TEXT NOT NULL DEFAULT '',
  usage TEXT NOT NULL DEFAULT '',
  storage TEXT NOT NULL DEFAULT '',
  photos TEXT NOT NULL DEFAULT '[]',
  specs TEXT NOT NULL DEFAULT '[]',
  position INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE variants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  weight_g REAL NOT NULL CHECK (weight_g > 0),
  price INTEGER NOT NULL CHECK (price >= 0),
  -- La contrainte fait échouer toute commande qui dépasserait le stock.
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  position INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX variants_product ON variants(product_id);

CREATE TABLE creators (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  headline TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  photo TEXT,
  picks TEXT NOT NULL DEFAULT '[]',
  discount_pct INTEGER NOT NULL DEFAULT 10 CHECK (discount_pct BETWEEN 0 AND 90),
  commission_pct INTEGER NOT NULL DEFAULT 10 CHECK (commission_pct BETWEEN 0 AND 90),
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE creator_visits (
  creator_id INTEGER NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (creator_id, day)
);

CREATE TABLE shipping_methods (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  carrier TEXT NOT NULL,
  price INTEGER NOT NULL CHECK (price >= 0),
  free_from INTEGER,
  min_days INTEGER NOT NULL,
  max_days INTEGER NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'paid', 'preparing', 'shipped', 'delivered', 'cancelled', 'refunded')),
  email TEXT NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL,
  address2 TEXT NOT NULL DEFAULT '',
  postcode TEXT NOT NULL,
  city TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  shipping_name TEXT NOT NULL,
  carrier TEXT NOT NULL,
  eta_from TEXT NOT NULL,
  eta_to TEXT NOT NULL,
  subtotal INTEGER NOT NULL,
  discount INTEGER NOT NULL DEFAULT 0,
  shipping INTEGER NOT NULL,
  total INTEGER NOT NULL CHECK (total >= 0),
  code TEXT,
  creator_id INTEGER REFERENCES creators(id) ON DELETE SET NULL,
  commission INTEGER NOT NULL DEFAULT 0,
  payment_provider TEXT NOT NULL,
  payment_ref TEXT,
  tracking_number TEXT,
  created_at TEXT NOT NULL,
  paid_at TEXT
);
CREATE INDEX orders_status ON orders(status, created_at);
CREATE INDEX orders_creator ON orders(creator_id);

CREATE TABLE order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  variant_id INTEGER,
  name TEXT NOT NULL,
  label TEXT NOT NULL,
  photo TEXT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price INTEGER NOT NULL
);
CREATE INDEX order_items_order ON order_items(order_id);

CREATE TABLE order_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX order_events_order ON order_events(order_id);

CREATE TABLE withdrawals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'done')),
  created_at TEXT NOT NULL
);

CREATE TABLE subscribers (email TEXT PRIMARY KEY, source TEXT NOT NULL, created_at TEXT NOT NULL);

CREATE TABLE stock_alerts (
  variant_id INTEGER NOT NULL REFERENCES variants(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (variant_id, email)
);

CREATE TABLE notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  url TEXT NOT NULL,
  read_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE emails (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  recipient TEXT NOT NULL,
  subject TEXT NOT NULL,
  html TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('preview', 'sandbox', 'sent', 'failed')),
  error TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE push_subscriptions (
  endpoint TEXT PRIMARY KEY,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  -- NULL : appareil de l'admin. Sinon, client qui suit cette commande.
  order_id INTEGER REFERENCES orders(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL
);

CREATE TABLE sessions (id TEXT PRIMARY KEY, expires_at TEXT NOT NULL);

CREATE TABLE rate_limits (key TEXT PRIMARY KEY, count INTEGER NOT NULL, reset_at INTEGER NOT NULL);
