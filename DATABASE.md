# Database backend

Lihat [peta workspace](../DATABASE.md). Skema PostgreSQL ada di `src/db/schema.ts`; migrasi SQL dan metadata ada di `src/db/migrations/`.

1. Ubah skema dan repository. Jalankan `pnpm db:generate` dan review SQL serta metadata.
2. Set `DATABASE_URL` ke DB development atau test, lalu `pnpm db:migrate`. Jangan edit migrasi yang sudah dipakai; tulis migrasi maju, dan review backfill serta lock sebelum deploy.
3. `pnpm db:seed` hanya untuk development. `TEST_DATABASE_URL=... pnpm test` memakai DB terpisah yang sudah dimigrasikan; jangan jalankan dispatcher dev pada DB test.
4. Sebelum migrasi produksi, verifikasi backup dan jalur restore. Rollback aplikasi tidak otomatis me-rollback skema.
