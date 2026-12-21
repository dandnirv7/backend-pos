# Runbook backend

Ikuti [runbook workspace](../RUNBOOK.md). Untuk setup Node/pnpm, PostgreSQL lokal, `.env`, migrasi dan seed, lihat [README](README.md).

- Jalankan `pnpm dev` lalu periksa `/health`, `/doc` dan `/reference`. `/health` adalah liveness, bukan pemeriksaan DB.
- Deploy: build, backup DB, jalankan migrasi, lalu mulai satu proses API. Gunakan HTTPS dan env secret; jangan pakai seed demo.
- Bila event terlambat, cek koneksi Postgres dan umur baris `outbox_events` tanpa `dispatched_at`. Polling cadangan berjalan otomatis. Jangan menghapus baris atau mengulang mutasi dengan UUID baru.
- Ekspor kontrak sesuai [API-CONTRACT](API-CONTRACT.md).
