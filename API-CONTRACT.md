# Kontrak backend

Ikuti [kontrak workspace](../API-CONTRACT.md). Zod + route OpenAPI adalah sumber runtime; Scalar ada di `/reference` dan JSON di `/doc`. Untuk CRUD, turunkan DTO via drizzle-zod dan jangan mengekspos kolom kredensial.

- `pnpm contract:export` menulis `openapi.json` dari router yang sama, tanpa proses server atau koneksi DB. Export menggunakan nama aplikasi default agar hasil deterministik.
- `pnpm contract:check` gagal dengan exit code non-zero bila artefak berbeda. Commit OpenAPI dan perubahan fixture `fixtures/pricing/bills.json` di backend, lalu handoff ke Flutter.
- Tinjau shape `success/data/error`, middleware, dan contoh string rupiah sebelum publish.
