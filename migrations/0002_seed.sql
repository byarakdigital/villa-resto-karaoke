-- ============================================================
-- Seed data contoh
-- Login: owner@villa.local / owner123
--        fo@villa.local    / fo123
--        cafe@villa.local  / cafe123
-- ============================================================

INSERT OR IGNORE INTO users (id, name, email, password_hash, role, is_active, created_at) VALUES
('u-owner', 'Pemilik', 'owner@villa.local', 'pbkdf2$150000$i3WswDRtvHC0n6u48UGSCA==$LEsfVS6F4x6dYBvqmL0Q8qBmRhsPlc7UtoPBt8XlFJA=', 'owner', 1, CAST(unixepoch('now') AS INTEGER) * 1000),
('u-fo', 'Front Desk', 'fo@villa.local', 'pbkdf2$150000$Kde2Tv23TlETrbRtBUixuA==$rSnmtPmCCFEewmQl9NVdeZkoWZpuWWhbg4hDKGDOc6Q=', 'front_desk', 1, CAST(unixepoch('now') AS INTEGER) * 1000),
('u-cafe', 'Staf Cafe', 'cafe@villa.local', 'pbkdf2$150000$RGmBSM2dsKPHe7ou6ZD8ow==$kBRrZNoVoX7K67osEr/AOUIzeXCVSzud0ZJt4IcjVUU=', 'cafe', 1, CAST(unixepoch('now') AS INTEGER) * 1000);

INSERT OR IGNORE INTO app_settings (key, value) VALUES
('business_name', 'Villa Resto Karaoke'),
('business_tagline', 'Villa • Karaoke • Cafe'),
('business_address', 'Jl. Contoh No. 1, Indonesia'),
('business_phone', '0812-0000-0000'),
('currency', 'IDR'),
('invoice_prefix', 'INV'),
('booking_hold_minutes', '15'),
('tax_enabled', '0'),
('tax_percent_bp', '1100'),
('tax_inclusive', '0'),
('service_enabled', '0'),
('service_percent_bp', '500');

INSERT OR IGNORE INTO units
(id, kind, code, name, description, capacity, rental_mode, access_mode, parent_unit_id, check_in_time, check_out_time, open_time, close_time, buffer_minutes, is_active, sort_order, created_at)
VALUES
('villa-a', 'villa', 'VA', 'Villa A', 'Villa 2 kamar dengan kolam pribadi', 8, 'nightly', 'public', NULL, '14:00', '12:00', '00:00', '23:59', 60, 1, 1, CAST(unixepoch('now') AS INTEGER) * 1000),
('villa-b', 'villa', 'VB', 'Villa B', 'Villa 1 kamar, cocok untuk pasangan', 4, 'nightly', 'public', NULL, '14:00', '12:00', '00:00', '23:59', 60, 1, 2, CAST(unixepoch('now') AS INTEGER) * 1000),
('villa-c', 'villa', 'VC', 'Villa C', 'Villa sewa per jam', 6, 'hourly', 'public', NULL, '14:00', '12:00', '08:00', '23:00', 15, 1, 3, CAST(unixepoch('now') AS INTEGER) * 1000),
('karaoke-1', 'karaoke_room', 'KR1', 'Room Karaoke 1', 'Room karaoke umum', 10, 'hourly', 'public', NULL, '14:00', '12:00', '10:00', '02:00', 0, 1, 1, CAST(unixepoch('now') AS INTEGER) * 1000),
('karaoke-va', 'karaoke_room', 'KVA', 'Karaoke Villa A', 'Room karaoke privat untuk tamu Villa A (include)', 8, 'hourly', 'villa_private', 'villa-a', '14:00', '12:00', '10:00', '02:00', 0, 1, 2, CAST(unixepoch('now') AS INTEGER) * 1000);

INSERT OR IGNORE INTO rate_plans
(id, unit_id, name, mode, duration_minutes, price, min_duration_minutes, extra_hour_price, days_of_week, valid_from, valid_to, is_active, sort_order)
VALUES
('rp-villa-a', 'villa-a', 'Harian', 'nightly', NULL, 1200000, 0, NULL, NULL, NULL, NULL, 1, 1),
('rp-villa-b', 'villa-b', 'Harian', 'nightly', NULL, 850000, 0, NULL, NULL, NULL, NULL, 1, 1),
('rp-villa-c', 'villa-c', 'Per Jam', 'hourly', 60, 250000, 180, 250000, NULL, NULL, NULL, 1, 1),
('rp-karaoke-1-hour', 'karaoke-1', 'Per Jam', 'hourly', 60, 150000, 60, 150000, NULL, NULL, NULL, 1, 1),
('rp-karaoke-1-pkg', 'karaoke-1', 'Paket 3 Jam', 'package', 180, 350000, 180, 150000, NULL, NULL, NULL, 1, 2),
('rp-karaoke-va', 'karaoke-va', 'Include Villa A', 'hourly', 60, 0, 60, 0, NULL, NULL, NULL, 1, 1);

INSERT OR IGNORE INTO cafe_categories (id, name, sort_order) VALUES
('cat-food', 'Makanan', 1),
('cat-drink', 'Minuman', 2),
('cat-snack', 'Snack', 3);

INSERT OR IGNORE INTO cafe_items
(id, category_id, name, price, is_available, track_stock, stock_qty, min_stock, unit, created_at, updated_at)
VALUES
('item-nasgor', 'cat-food', 'Nasi Goreng', 35000, 1, 1, 20, 5, 'porsi', CAST(unixepoch('now') AS INTEGER) * 1000, CAST(unixepoch('now') AS INTEGER) * 1000),
('item-miegor', 'cat-food', 'Mie Goreng', 30000, 1, 1, 20, 5, 'porsi', CAST(unixepoch('now') AS INTEGER) * 1000, CAST(unixepoch('now') AS INTEGER) * 1000),
('item-ayam', 'cat-food', 'Ayam Bakar', 45000, 1, 1, 15, 5, 'porsi', CAST(unixepoch('now') AS INTEGER) * 1000, CAST(unixepoch('now') AS INTEGER) * 1000),
('item-kentang', 'cat-snack', 'Kentang Goreng', 25000, 1, 1, 30, 8, 'porsi', CAST(unixepoch('now') AS INTEGER) * 1000, CAST(unixepoch('now') AS INTEGER) * 1000),
('item-esteh', 'cat-drink', 'Es Teh', 10000, 1, 1, 50, 10, 'gelas', CAST(unixepoch('now') AS INTEGER) * 1000, CAST(unixepoch('now') AS INTEGER) * 1000),
('item-kopi', 'cat-drink', 'Kopi', 18000, 1, 1, 40, 10, 'gelas', CAST(unixepoch('now') AS INTEGER) * 1000, CAST(unixepoch('now') AS INTEGER) * 1000),
('item-air', 'cat-drink', 'Air Mineral', 8000, 1, 1, 100, 20, 'botol', CAST(unixepoch('now') AS INTEGER) * 1000, CAST(unixepoch('now') AS INTEGER) * 1000),
('item-jus', 'cat-drink', 'Jus Alpukat', 25000, 1, 1, 25, 5, 'gelas', CAST(unixepoch('now') AS INTEGER) * 1000, CAST(unixepoch('now') AS INTEGER) * 1000);

INSERT OR IGNORE INTO payment_methods (id, name, kind, account_info, is_active, sort_order) VALUES
('pm-cash', 'Tunai', 'cash', NULL, 1, 1),
('pm-bca', 'Transfer BCA', 'bank_transfer', 'BCA 1234567890 a/n Villa Resto Karaoke', 1, 2),
('pm-mandiri', 'Transfer Mandiri', 'bank_transfer', 'Mandiri 0987654321 a/n Villa Resto Karaoke', 1, 3),
('pm-qris', 'QRIS', 'qris', 'Scan QRIS di meja resepsionis', 1, 4),
('pm-card', 'Kartu Debit/Kredit', 'card', NULL, 1, 5);
