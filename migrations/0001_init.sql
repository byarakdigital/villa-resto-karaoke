-- ============================================================
-- Villa Resto Karaoke — initial schema
-- Semua waktu disimpan sebagai epoch milidetik (UTC).
-- ============================================================

PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'front_desk', 'karaoke', 'cafe')),
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_sessions_token ON sessions(token_hash);
CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE TABLE app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE units (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('villa', 'karaoke_room')),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  capacity INTEGER NOT NULL DEFAULT 1,
  rental_mode TEXT NOT NULL DEFAULT 'nightly' CHECK (rental_mode IN ('nightly', 'hourly', 'mixed')),
  access_mode TEXT NOT NULL DEFAULT 'public' CHECK (access_mode IN ('public', 'villa_private')),
  parent_unit_id TEXT REFERENCES units(id),
  check_in_time TEXT NOT NULL DEFAULT '14:00',
  check_out_time TEXT NOT NULL DEFAULT '12:00',
  open_time TEXT NOT NULL DEFAULT '00:00',
  close_time TEXT NOT NULL DEFAULT '23:59',
  buffer_minutes INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_units_kind ON units(kind, is_active);

CREATE TABLE rate_plans (
  id TEXT PRIMARY KEY,
  unit_id TEXT NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('nightly', 'hourly', 'package', 'half_day')),
  duration_minutes INTEGER,
  price INTEGER NOT NULL DEFAULT 0,
  min_duration_minutes INTEGER NOT NULL DEFAULT 0,
  extra_hour_price INTEGER,
  days_of_week TEXT,
  valid_from TEXT,
  valid_to TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_rate_plans_unit ON rate_plans(unit_id, is_active);

CREATE TABLE guests (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  id_number TEXT,
  address TEXT,
  notes TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_guests_name ON guests(name);
CREATE INDEX idx_guests_phone ON guests(phone);

CREATE TABLE folios (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  guest_id TEXT REFERENCES guests(id),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'void')),
  opened_at INTEGER NOT NULL,
  closed_at INTEGER,
  notes TEXT
);
CREATE INDEX idx_folios_status ON folios(status);

CREATE TABLE bookings (
  id TEXT PRIMARY KEY,
  folio_id TEXT NOT NULL REFERENCES folios(id) ON DELETE CASCADE,
  unit_id TEXT NOT NULL REFERENCES units(id),
  rate_plan_id TEXT REFERENCES rate_plans(id),
  parent_booking_id TEXT REFERENCES bookings(id),
  start_at INTEGER NOT NULL,
  end_at INTEGER NOT NULL,
  block_end_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'hold' CHECK (status IN ('hold', 'confirmed', 'checked_in', 'completed', 'cancelled', 'expired', 'no_show')),
  hold_expires_at INTEGER,
  price INTEGER NOT NULL DEFAULT 0,
  adults INTEGER NOT NULL DEFAULT 1,
  children INTEGER NOT NULL DEFAULT 0,
  nights INTEGER,
  source TEXT NOT NULL DEFAULT 'walk_in' CHECK (source IN ('walk_in', 'phone', 'whatsapp', 'online', 'repeat')),
  notes TEXT,
  created_by TEXT REFERENCES users(id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  cancelled_at INTEGER,
  cancel_reason TEXT,
  CHECK (end_at > start_at),
  CHECK (block_end_at >= end_at)
);
CREATE INDEX idx_bookings_unit_time ON bookings(unit_id, start_at, block_end_at);
CREATE INDEX idx_bookings_status ON bookings(status, hold_expires_at);
CREATE INDEX idx_bookings_folio ON bookings(folio_id);
CREATE INDEX idx_bookings_start ON bookings(start_at);
CREATE INDEX idx_bookings_parent ON bookings(parent_booking_id);

CREATE TABLE cafe_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE cafe_items (
  id TEXT PRIMARY KEY,
  category_id TEXT REFERENCES cafe_categories(id),
  name TEXT NOT NULL,
  price INTEGER NOT NULL,
  is_available INTEGER NOT NULL DEFAULT 1,
  track_stock INTEGER NOT NULL DEFAULT 0,
  stock_qty INTEGER NOT NULL DEFAULT 0,
  min_stock INTEGER NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT 'porsi',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_cafe_items_category ON cafe_items(category_id);

CREATE TABLE orders (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  folio_id TEXT NOT NULL REFERENCES folios(id) ON DELETE CASCADE,
  booking_id TEXT REFERENCES bookings(id),
  type TEXT NOT NULL CHECK (type IN ('dine_in', 'takeaway', 'room_charge')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'preparing', 'served', 'paid', 'void')),
  subtotal INTEGER NOT NULL DEFAULT 0,
  discount INTEGER NOT NULL DEFAULT 0,
  tax_bp INTEGER NOT NULL DEFAULT 0,
  service_bp INTEGER NOT NULL DEFAULT 0,
  tax_amount INTEGER NOT NULL DEFAULT 0,
  service_amount INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_by TEXT REFERENCES users(id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  voided_at INTEGER,
  void_reason TEXT
);
CREATE INDEX idx_orders_folio ON orders(folio_id);
CREATE INDEX idx_orders_status ON orders(status, created_at);

CREATE TABLE order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES cafe_items(id),
  name_snapshot TEXT NOT NULL,
  price_snapshot INTEGER NOT NULL,
  qty INTEGER NOT NULL CHECK (qty > 0),
  notes TEXT,
  stock_deducted INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX idx_order_items_order ON order_items(order_id);

CREATE TABLE stock_movements (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES cafe_items(id) ON DELETE CASCADE,
  qty_delta INTEGER NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('sale', 'stock_in', 'adjustment', 'void')),
  ref_id TEXT,
  note TEXT,
  created_by TEXT REFERENCES users(id),
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_stock_movements_item ON stock_movements(item_id, created_at);

CREATE TABLE payment_methods (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('cash', 'bank_transfer', 'qris', 'card', 'other')),
  account_info TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE payments (
  id TEXT PRIMARY KEY,
  folio_id TEXT NOT NULL REFERENCES folios(id) ON DELETE CASCADE,
  booking_id TEXT REFERENCES bookings(id),
  order_id TEXT REFERENCES orders(id),
  method_id TEXT NOT NULL REFERENCES payment_methods(id),
  amount INTEGER NOT NULL,
  reference_no TEXT,
  proof_key TEXT,
  status TEXT NOT NULL DEFAULT 'verified' CHECK (status IN ('pending', 'verified', 'void')),
  paid_at INTEGER NOT NULL,
  verified_by TEXT REFERENCES users(id),
  notes TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_payments_folio ON payments(folio_id);
CREATE INDEX idx_payments_paid_at ON payments(paid_at);

CREATE TABLE audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT REFERENCES users(id),
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id TEXT,
  before_json TEXT,
  after_json TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_audit_entity ON audit_logs(entity, entity_id, created_at);

-- ============================================================
-- ANTI DOUBLE-BOOKING
-- Satu unit tidak boleh punya dua interval aktif yang beririsan.
-- Status yang mengunci slot: hold (belum kedaluwarsa), confirmed, checked_in.
-- ============================================================

CREATE TRIGGER trg_booking_overlap_insert
BEFORE INSERT ON bookings
WHEN NEW.status IN ('hold', 'confirmed', 'checked_in')
BEGIN
  SELECT RAISE(ABORT, 'SLOT_CONFLICT')
  WHERE EXISTS (
    SELECT 1
    FROM bookings b
    WHERE b.unit_id = NEW.unit_id
      AND b.status IN ('hold', 'confirmed', 'checked_in')
      AND (b.status <> 'hold' OR b.hold_expires_at > CAST(unixepoch('now') AS INTEGER) * 1000)
      AND b.start_at < NEW.block_end_at
      AND b.block_end_at > NEW.start_at
  );
END;

CREATE TRIGGER trg_booking_overlap_update
BEFORE UPDATE OF unit_id, start_at, end_at, block_end_at, status ON bookings
WHEN NEW.status IN ('hold', 'confirmed', 'checked_in')
BEGIN
  SELECT RAISE(ABORT, 'SLOT_CONFLICT')
  WHERE EXISTS (
    SELECT 1
    FROM bookings b
    WHERE b.id <> NEW.id
      AND b.unit_id = NEW.unit_id
      AND b.status IN ('hold', 'confirmed', 'checked_in')
      AND (b.status <> 'hold' OR b.hold_expires_at > CAST(unixepoch('now') AS INTEGER) * 1000)
      AND b.start_at < NEW.block_end_at
      AND b.block_end_at > NEW.start_at
  );
END;

-- ============================================================
-- STOK CAFE
-- Stok dipotong saat item masuk order. Order void mengembalikan stok.
-- ============================================================

CREATE TRIGGER trg_order_item_stock_guard
BEFORE INSERT ON order_items
WHEN (SELECT track_stock FROM cafe_items WHERE id = NEW.item_id) = 1
BEGIN
  SELECT RAISE(ABORT, 'OUT_OF_STOCK')
  WHERE NEW.qty > (SELECT stock_qty FROM cafe_items WHERE id = NEW.item_id);
END;

CREATE TRIGGER trg_order_item_stock_deduct
AFTER INSERT ON order_items
WHEN (SELECT track_stock FROM cafe_items WHERE id = NEW.item_id) = 1
BEGIN
  UPDATE cafe_items
  SET stock_qty = stock_qty - NEW.qty,
      updated_at = CAST(unixepoch('now') AS INTEGER) * 1000
  WHERE id = NEW.item_id;
END;

CREATE TRIGGER trg_order_void_restore
AFTER UPDATE OF status ON orders
WHEN NEW.status = 'void' AND OLD.status <> 'void'
BEGIN
  UPDATE cafe_items
  SET stock_qty = stock_qty + COALESCE((
        SELECT SUM(oi.qty)
        FROM order_items oi
        WHERE oi.order_id = NEW.id AND oi.item_id = cafe_items.id
      ), 0),
      updated_at = CAST(unixepoch('now') AS INTEGER) * 1000
  WHERE track_stock = 1
    AND id IN (SELECT item_id FROM order_items WHERE order_id = NEW.id);
END;
