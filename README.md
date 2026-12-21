# POS Backend

Lihat [arsitektur lokal](ARCHITECTURE.md) dan [peta konteks agent](docs/agents/CONTEXT-MAP.md). Dokumen lintas repo seperti PRD, TASKLIST dan Decision Log dimiliki workspace; tautannya bekerja saat checkout berdampingan, bukan pada halaman GitHub repo ini.

Boilerplate backend mandiri untuk POS Android Tahap 1. Backend adalah modular monolith dengan TypeScript, Hono dan Drizzle ORM di atas PostgreSQL 17. Aplikasi Flutter tetap di repositori terpisah; kontraknya tersedia sebagai OpenAPI JSON di `/doc` dan Scalar API Reference di `/reference`.

Lihat [workspace POS](../README.md) untuk PRD, ADR, dan roadmap; [API-CONTRACT](API-CONTRACT.md), [DATABASE](DATABASE.md), serta [RUNBOOK](RUNBOOK.md) untuk workflow backend.

```text
Flutter HUB -> Hono route -> service -> repository -> PostgreSQL
                                         perubahan + outbox satu transaksi
                           SSE <- dispatcher LISTEN/NOTIFY + polling
```

## Jalankan lokal

Gunakan Node.js 24.21.0, pnpm 12.8.1, dan Docker Compose v2 atau PostgreSQL 17 lokal (diverifikasi dengan 17.12). Ikuti [checkout tiga repo](../README.md#checkout-dan-prasyarat) agar Flutter dapat menyalin kontrak.

```sh
pnpm install --frozen-lockfile
cp .env.example .env
docker compose up -d --wait db
# Isi STAFF_JWT_SECRET, SEED_DEVICE_TOKEN, dan PIN di .env sebelum melanjutkan.
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Buat nilai berbeda untuk secret JWT dan token perangkat (contoh pembuat nilai: `openssl rand -hex 32`). PIN demo berupa 4–8 digit dan harus berbeda. Seed hanya untuk database development lokal; seed berulang tidak menimpa data atau mengganti PIN/token yang sudah tersimpan. Seed mencetak ID perangkat, staf, dan produk untuk dicoba di `http://localhost:3000/reference`. Bila memakai Postgres tanpa Compose, ubah `DATABASE_URL` dulu.

## Perintah

| Perintah | Fungsi |
|---|---|
| `pnpm dev` | Jalankan API dengan watch |
| `pnpm build`, `pnpm start` | Kompilasi dan jalankan hasil build; migrasikan secara terpisah sebelum deploy |
| `pnpm typecheck`, `pnpm lint`, `pnpm test` | Tipe, Biome, pricing dan tes integrasi |
| `pnpm db:generate`, `pnpm db:migrate`, `pnpm db:seed`, `pnpm db:studio` | Generate, terapkan migrasi, isi data dev, inspeksi skema |
| `pnpm contract:export`, `pnpm contract:check` | Terbitkan OpenAPI yang dikomit dan deteksi drift tanpa server |

Tes integrasi hanya berjalan jika `TEST_DATABASE_URL` menunjuk ke database uji PostgreSQL yang sudah dimigrasikan. Jangan gunakan database produksi atau database yang sedang dipakai server dev (dispatcher akan berebut event).

Saat mengubah rute/skema kontrak, export dan check, lalu sertakan SHA backend dan fixture yang berubah saat handoff ke Flutter. Perubahan breaking masuk `/v2`; lihat [kontrak lintas repo](../API-CONTRACT.md).

## Struktur dan cara menambah modul

| Lokasi | Tanggung jawab |
| --- | --- |
| `src/app.ts`, `src/server.ts` | Rakit aplikasi dan kontrak terpisah dari lifecycle HTTP/worker |
| `src/config/env.ts` | Validasi konfigurasi branding, tarif default, port, dan secret |
| `src/db/` | Koneksi, skema Drizzle, migrasi yang dikomit, seed development |
| `src/shared/` | Respons/error API, middleware autentikasi/peran, validasi idempotensi |
| `src/lib/pricing.ts`, `fixtures/pricing/` | Perhitungan tagihan tunggal dan fixture lintas Flutter/TS |
| `src/modules/` | `auth`, `catalog`, `orders`, `payments`, `tables`, `sync`, `reports`, `realtime` |

Buat domain di `src/modules/<nama>/`. Letakkan DTO Zod di `*.schemas.ts`; definisikan endpoint dengan `createRoute` di `*.routes.ts`. Route meneruskan input tervalidasi ke service, service mengatur transaksi/aturan bisnis, dan repository menjalankan query. Untuk pembacaan sederhana, service dapat langsung meneruskan hasil repository. Daftarkan router di `src/app.ts`, uji kontrak di `/doc`, dan letakkan tes di dekat modul.

Untuk kontribusi, claim satu kartu di [TASKLIST](../TASKLIST.md) dan ikuti [AGENTS](AGENTS.md) ([CLAUDE](CLAUDE.md) merujuk ke sana). Jika tim memasang Everything Claude Code, gunakan `planner` untuk desain lintas modul, `tdd-guide` untuk kasus pricing/sync, dan `code-reviewer` sebelum merge. Plugin, hook, dan MCP eksternal bukan dependensi proyek.

### Rebrand dan uang

Ubah `APP_NAME`, `PB1_RATE_BP`, `SERVICE_RATE_BP`, `SERVICE_ON_TAKEAWAY`, dan `CASH_ROUNDING_UNIT` di environment; tidak perlu mengubah kode. Outlet yang sudah ada mengatur nama datanya sendiri; nama env dipakai di judul API dan seed baru. Kolom tarif `outlet_settings` yang non-null menimpa default env untuk order baru. Order menyimpan snapshot tarif. Basis point: 1000 = 10%; service hanya dine-in secara default. Urutan: diskon item, diskon bill, service, lalu PB1 atas net + service, dengan pembulatan half-up ke rupiah. Hanya sisa tagihan CASH dibulatkan ke bawah (default Rp100). Nilai uang dikirim sebagai string desimal, tidak sebagai float atau JSON BigInt; PostgreSQL menggunakan bigint signed 64-bit.

## Alur referensi

1. **Auth.** Kirim `Authorization: Bearer <device-token>` (token berentropi tinggi, disimpan sebagai hash). `POST /v1/auth/login` menerima `userId` dan `pin`, lalu mengembalikan JWT staf yang terikat ke device. Kirim JWT di `x-staff-token` pada endpoint staf. PIN disimpan sebagai Argon2id dan percobaan dibatasi di PostgreSQL. Gunakan HTTPS di luar localhost; jangan log header token atau PIN.
2. **Catalog.** Perangkat dapat membaca kategori dan produk. Owner/supervisor dapat membuat kategori/produk, mengubah produk, termasuk `isSoldOut` dan menonaktifkan produk (`active: false`).
3. **Push offline.** POS/HUB memanggil `POST /v1/sync/push` dengan `x-idempotency-key` UUIDv7 dan body `{ deviceId, mutations }`. Kirim maksimal 100 mutasi berurutan; setiap mutasi mempunyai `mutationId` UUIDv7, `createdAt`, `type: "order.upsert"`, dan `payload: { order, items }`. Anggap perangkat HUB tepercaya untuk snapshot harga lokal; server menghitung ulang total dengan tarif snapshot. Nomor order dibuat perangkat, sesuai pola `A-261221-0042`. Hanya versi yang lebih tinggi dapat diterapkan dan snapshot tidak dapat membatalkan item terkirim. Retry batch dengan key/payload sama mengembalikan hasil tersimpan, termasuk `APPLIED`; ID mutasi yang sama di batch berbeda dilaporkan `DUPLICATE` tanpa menulis ulang. Reuse key batch dengan payload berbeda ditolak `409`. Setiap batch diproses dalam satu transaksi; savepoint per mutasi mengisolasi `REJECTED` sehingga mutasi berikutnya tetap diproses.
4. **Void.** `POST /v1/orders/:id/items/:itemId/void` mensyaratkan sesi staf berperan kasir/supervisor/owner, `x-supervisor-id`, `x-supervisor-pin`, serta body `{ reason, stockAction }` (`RESTOCK` atau `WASTE`). Hanya item `SENT` pada order `OPEN` yang belum dibayar dapat di-void. Total diperbarui dan approval dicatat di audit log. Tidak mengubah stok fisik.
5. **Realtime.** `GET /v1/realtime/stream` (Bearer perangkat) menerima event untuk outlet perangkat. Perubahan bisnis, change log, outbox dan `pg_notify` ada dalam satu transaksi; worker `LISTEN` membaca row yang sudah commit dengan `FOR UPDATE SKIP LOCKED` dan fallback polling. Jalankan **satu proses aplikasi** selama memakai SSE hub in-memory ini. SSE adalah notifikasi live, bukan mekanisme replay: klien harus menyegarkan data setelah reconnect dan dapat mengabaikan event duplikat berdasarkan ID. Worker dapat mengulang event bila penandaan dispatch gagal setelah publish.

Endpoint `/v1/tables` memberi daftar meja aktif; `/v1/payments/orders/:orderId` dan `/v1/reports/daily-sales` adalah contoh pembacaan. Boilerplate ini belum mengimplementasikan pembayaran POS, shift, semua laporan Tahap 1, merge sesi meja, sinkronisasi pull/bootstrap, QRIS dinamis/webhook, LAN/Flutter/KDS, atau stok/BOM. Contoh snapshot mencakup order dan item serta diskon, dengan harga unit hasil snapshot dari HUB; varian/modifier belum dikirim sebagai entitas terpisah. Snapshot ini belum memvalidasi batas diskon atau PIN diskon; contoh persetujuan supervisor hanya berlaku untuk void. Saat menambah penerimaan pembayaran, teruskan `CASH_ROUNDING_UNIT` (atau override outlet) ke `calculateBill` dan simpan selisih pembulatan dalam pembayaran.

## Troubleshooting

- `/health` hanya liveness. Bila migrasi/koneksi gagal, periksa port lokal, status PostgreSQL dan nilai `DATABASE_URL`.
- Bila seed diulang, token/PIN tersimpan tidak berubah; gunakan database dev terpisah jika perlu seed baru.
- Jika `contract:check` melaporkan drift, jalankan export dan review diff sebelum sync Flutter. Jika SSE tertunda, ikuti [runbook backend](RUNBOOK.md), bukan membuat UUID retry baru.
- Riwayat perubahan ada di [CHANGELOG](CHANGELOG.md); scope dan penerimaan di [PRD workspace](../PRD.md).
