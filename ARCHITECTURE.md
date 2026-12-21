# Arsitektur backend

`src/app.ts` merakit Hono dan router. Modul di `src/modules/` memakai schema Zod dan route HTTP → service → repository Drizzle. `src/lib/pricing.ts` memusatkan rumus. PostgreSQL menyimpan transaksi, audit dan outbox; dispatcher memberi sinyal SSE per outlet setelah commit. Hub SSE in-memory membutuhkan satu proses. LAN bukan tanggung jawab API.

Lihat [API](API-CONTRACT.md), [database](DATABASE.md) dan ARCHITECTURE.md workspace.
