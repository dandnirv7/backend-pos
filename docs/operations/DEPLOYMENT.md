# Deployment backend

Compose dalam repo menyediakan PostgreSQL lokal, bukan deploy API produksi. Untuk target host/VPS: backup DB, build dengan `pnpm build`, migrasikan dengan `pnpm db:migrate`, mulai satu proses API dengan `pnpm start` di belakang HTTPS. Jangan jalankan seed demo. Konfigurasi host/proxy belum dipilih atau diuji.
