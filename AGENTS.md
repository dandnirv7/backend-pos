# Panduan kontribusi pos-backend

Dalam workspace, ikuti [aturan agent lintas repo](../AGENTS.md), termasuk handoff ke Flutter setelah [ekspor kontrak](API-CONTRACT.md).

Claim dan perbarui pekerjaan di [TASKLIST.md workspace](../TASKLIST.md), bukan di daftar tugas lokal.

Untuk orientasi, buka [peta konteks](docs/agents/CONTEXT-MAP.md). Tautan workspace hanya berfungsi dari checkout berdampingan; di GitHub, cari nama dokumen tersebut di repo workspace.

- Pertahankan modular monolith dan PostgreSQL saja. Jangan tambah Redis, broker, SDK Flutter, atau abstraksi lintas modul tanpa kebutuhan konkret.
- Modul ada di `src/modules/<domain>`: `*.routes.ts` untuk kontrak dan adapter HTTP, `*.schemas.ts` untuk Zod/OpenAPI, `*.service.ts` untuk aturan bisnis, `*.repository.ts` untuk query. Route memanggil service, bukan repository langsung.
- Turunkan DTO CRUD dari skema Drizzle dengan `drizzle-zod`. Jangan langsung mengekspos row yang memiliki hash, token, atau kolom internal. Perubahan DTO harus terlihat di `/doc`.
- Semua uang adalah rupiah bulat, `bigint` di Dart/TS logic dan PostgreSQL, string desimal di JSON. Gunakan `src/lib/pricing.ts`; ubah fixture bersama jika rumus berubah.
- Scope setiap query berdasarkan outlet dari perangkat terautentikasi. Untuk aksi sensitif, cek peran staf serta approval supervisor; jangan catat PIN atau token.
- Perubahan bisnis yang perlu notifikasi harus menulis outbox dan `pg_notify` dalam transaksi yang sama. SSE hanya dari outbox yang sudah bisa dibaca setelah commit.
- Mutasi offline memakai UUIDv7 dan idempotensi per perangkat; simpan hasil dengan perubahan bisnis. Jangan gunakan pola SELECT lalu INSERT tanpa constraint unik atau lock.
- Tambah tes untuk pricing, transisi status, dan perubahan sync; gunakan PostgreSQL sungguhan untuk efek transaksi. Jalankan `pnpm typecheck`, `pnpm lint`, dan `pnpm test` sebelum commit.
