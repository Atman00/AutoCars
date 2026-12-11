# AutoCars v0.4.9 — Panduan Pembaruan Lengkap (v0.4.5 – v0.4.9)

Dokumen ini merangkum seluruh fitur baru yang ditambahkan di atas AutoCars v0.4.4.

## Ringkasan Pembaruan

1. **Promo & Ulasan di Katalog Publik**:
   - `GET /api/cars` dan `GET /api/cars/:id` menyertakan promo aktif (`promotions`) dan ringkasan rating/ulasan terverifikasi (`car_reviews`).
   - Kartu mobil menampilkan badge promo, harga coret, harga diskon, dan rata-rata bintang; kalkulator cicilan otomatis memakai harga promo.
2. **Tautan Portal Pelanggan `/v04` dari `/account` & Katalog**:
   - Pelanggan dapat langsung menuju `/v04` untuk tukar tambah, pengajuan kredit, penulisan ulasan, dan unggah bukti pembayaran.
3. **Lupa / Reset Kata Sandi (`drizzle/0004_password_resets.sql`)**:
   - Endpoint `POST /api/auth/forgot-password` dan `POST /api/auth/reset-password` dengan token SHA-256 berlaku 30 menit serta penghapusan sesi lama otomatis.
   - Mode localhost mengembalikan `resetToken` langsung di respons untuk pengujian tanpa server SMTP.
4. **Sinkronisasi Slot Test Drive v0.3 & v0.4**:
   - `POST /api/enquiries`, `PATCH /api/admin/enquiries/:id`, dan `GET /api/testdrive-availability` memeriksa tabel `testdrive_slots` (blokir slot dan kapasitas paralel).
5. **Hak Akses Role `sales` di `/admin`**:
   - Staf ber-role `sales` dapat mengakses `/admin` untuk melihat stok, menindaklanjuti permintaan, mengelola reservasi, dan mencatat transaksi (verifikasi/pembatalan transaksi dan pengaturan showroom tetap khusus `admin`/`owner`).
6. **Pembersihan Foto R2 Otomatis (*Orphan Cleanup*)**:
   - Foto yang dilepas saat edit mobil otomatis dihapus dari R2 jika tidak dipakai unit lain; tersedia juga tombol **Bersihkan foto R2** (`POST /api/admin/cleanup-images`) di `/admin`.
7. **Sinkronisasi Favorit Antarperangkat (`drizzle/0005_favorites.sql`)**:
   - Endpoint `/api/favorites` dan `/api/favorites/sync` menyinkronkan pilihan `localStorage` dengan database saat pelanggan masuk.
8. **Kerangka Integrasi Eksternal (Opsional via `.dev.vars`)**:
   - **Cloudflare Turnstile**: `TURNSTILE_SITE_KEY` dan `TURNSTILE_SECRET_KEY` (otomatis nonaktif jika dikosongkan).
   - **Webhook Notifikasi**: `AUTO_NOTIFY_WEBHOOK_URL` dan `AUTO_NOTIFY_WEBHOOK_SECRET` (untuk meneruskan notifikasi ke WhatsApp/Email gateway).
   - **Webhook Pembayaran**: `POST /api/webhooks/payment` dengan validasi `AUTO_PAYMENT_WEBHOOK_SECRET` untuk verifikasi transaksi otomatis dari Midtrans/Xendit.

## Langkah Uji Lokal

```sh
pnpm install
pnpm build
pnpm db:migrate:local
pnpm check
```
