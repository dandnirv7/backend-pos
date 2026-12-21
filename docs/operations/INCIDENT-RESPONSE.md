# Respons insiden backend

Bedakan API mati dari DB gagal (`/health` hanya liveness). Jika SSE terlambat, cek koneksi, dispatcher, dan baris `outbox_events` tanpa `dispatched_at`; polling cadangan otomatis. Jangan hapus outbox atau mengganti UUID untuk retry.
