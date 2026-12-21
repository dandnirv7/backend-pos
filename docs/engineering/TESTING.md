# Pengujian backend

Jalankan `pnpm typecheck`, `pnpm lint`, `pnpm test` dan `pnpm contract:check`. Siapkan `TEST_DATABASE_URL` terpisah yang sudah dimigrasikan; tanpa env itu suite integrasi dilewati. Jangan pakai database dev aktif atau produksi.
