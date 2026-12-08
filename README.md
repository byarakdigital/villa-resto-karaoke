# Villa Resto Karaoke

Aplikasi manajemen **villa, karaoke, dan cafe** dalam satu sistem:

- Booking villa **harian** dan **per jam** dengan **anti double-booking**.
- Paket karaoke: room **publik** (walk-in) dan room **privat villa**.
- Pesanan cafe dengan **stok otomatis**, room charge ke folio, dan void yang mengembalikan stok.
- Satu **folio/tagihan** per tamu: villa + karaoke + cafe + pembayaran manual.
- Kalender timeline, papan karaoke, dashboard, laporan bulanan, invoice cetak.
- Kelola villa, room karaoke, dan paket tarif lewat menu **Unit & Tarif**.
- Pajak & service charge dengan persentase custom (on/off).
- Role pengguna: owner, admin, front desk, karaoke, cafe.

## Stack

- **Next.js 15** (App Router, TypeScript)
- **Cloudflare Workers** via [`@opennextjs/cloudflare`](https://opennext.js.org/cloudflare)
- **Cloudflare D1** (SQLite) + **Drizzle ORM**
- Tailwind CSS v4
- Auth session cookie + PBKDF2 (WebCrypto), tanpa layanan eksternal

> Catatan: Cloudflare Pages bukan target utama untuk Next.js full-stack lagi.
> Proyek ini dideploy sebagai **Worker + Static Assets** lewat OpenNext.

## Menjalankan lokal

Prasyarat: Node.js 20+ dan akun Cloudflare (gratis) untuk deploy.

```bash
npm install

# Terapkan skema + data contoh ke D1 lokal
npm run db:migrate:local
npm run db:seed:local

# Jalankan Next.js (binding D1 lokal aktif lewat OpenNext)
npm run dev
```

Buka `http://localhost:3000`.

### Akun demo

| Role | Email | Password |
| --- | --- | --- |
| Owner | `owner@villa.local` | `owner123` |
| Front Desk | `fo@villa.local` | `fo123` |
| Cafe | `cafe@villa.local` | `cafe123` |

> Ganti password/hapus akun demo sebelum produksi.

### Reset database lokal

```bash
npm run db:reset:local
```

## Deploy ke Cloudflare

1. Login ke Cloudflare:

   ```bash
   npx wrangler login
   ```

2. Buat database D1:

   ```bash
   npx wrangler d1 create villa-db
   ```

3. Salin `database_id` dari output ke `wrangler.jsonc` (ganti
   `00000000-0000-0000-0000-000000000000`).

4. Terapkan skema + seed ke database remote:

   ```bash
   npm run db:migrate:remote
   npm run db:seed:remote
   ```

5. Build & deploy:

   ```bash
   npm run deploy
   ```

6. (Opsional) Pasang domain kustom di dashboard Cloudflare pada Worker
   `villa-resto-karaoke`.

### Catatan free tier D1

Free tier D1: **5 juta baris dibaca/hari**, **100 ribu baris ditulis/hari**,
**5 GB** penyimpanan. Sejak September 2026 limit ini **hard fail** — jika
terlampaui, query berhenti sampai reset harian. Untuk operasional nyata,
aktifkan **Workers Paid ($5/bulan)** sebelum go-live.

## Struktur proyek

```
migrations/
  0001_init.sql        # skema + trigger anti-bentrok + trigger stok
  0002_seed.sql        # data contoh (unit, tarif, menu, user)
src/
  actions/             # server actions (auth, booking, cafe, settings)
  app/
    (app)/             # halaman setelah login
      dashboard/ calendar/ bookings/ karaoke/
      cafe/pos/ cafe/orders/ cafe/menu/
      units/ payments/ reports/ settings/
    login/
  components/          # UI + app shell
  db/                  # schema Drizzle + koneksi D1
  lib/                 # auth, waktu WIB, harga, pajak, query
```

## Anti double-booking

Semua resource berwaktu (villa harian, villa per jam, room karaoke) disimpan
sebagai interval `[start_at, block_end_at)`.

- **Trigger SQLite** menolak `INSERT/UPDATE` yang beririsan pada unit yang sama
  dengan status aktif (`hold`, `confirmed`, `checked_in`).
- **Atomic batch** D1 memastikan booking + folio + karaoke + pembayaran
  tersimpan semua atau tidak sama sekali.
- **Hold** kedaluwarsa otomatis diabaikan saat pengecekan.
- **Buffer bersih-bersih** per unit ikut dihitung.

## Stok cafe

- Stok dipotong saat item masuk pesanan (trigger `AFTER INSERT`).
- Stok tidak boleh minus (trigger `BEFORE INSERT` → `OUT_OF_STOCK`).
- Void pesanan mengembalikan stok (trigger `AFTER UPDATE`).
- Semua pergerakan tercatat di `stock_movements`.

## Perintah berguna

```bash
npm run typecheck        # cek TypeScript
npm run build            # build Next.js
npm run preview          # build + preview Worker lokal
npm run deploy           # build + deploy ke Cloudflare
npm run cf-typegen       # generate tipe binding Cloudflare
```
