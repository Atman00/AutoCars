# AutoCars 0.3 — Panduan Instalasi dan Penggunaan

## Fitur baru yang benar-benar disertakan

- **Akun mandiri**: registrasi email + kata sandi, login, logout, cookie sesi HttpOnly selama tujuh hari, hash PBKDF2 dengan salt acak, dan kunci sementara setelah lima percobaan salah. Tidak perlu lagi login melalui ChatGPT.
- **Admin pertama**: kode aktivasi rahasia sekali pakai yang disediakan pengelola lewat konfigurasi server, dengan pencocokan alamat `AUTO_ADMIN_EMAIL`; pelanggan lain tidak otomatis memperoleh hak pengelola.
- **Dashboard pelanggan** `/account`: perbarui nama/nomor kontak, pantau permintaan pembelian dan test drive, lihat notifikasi, reservasi dan status transaksi.
- **Reservasi unit** dari permintaan pembelian oleh admin, masa aktif 1–7 hari; stok berstatus `reserved` hilang dari katalog publik, reservasi yang kedaluwarsa dibuka otomatis saat katalog/daftar reservasi diakses bila tidak ada transaksi aktif.
- **Transaksi penjualan** oleh admin: harga final, metode pembayaran, status menunggu/terverifikasi/dibatalkan; admin memverifikasi **secara manual** setelah mengecek dana. Mobil berubah menjadi terjual setelah verifikasi.
- **Ringkasan/invoice cetak** hanya setelah pembayaran diverifikasi, diakses pelanggan terkait atau admin. Ringkasan **bukan** bukti transfer bank.
- **Notifikasi dalam aplikasi**: perubahan status permintaan, reservasi, transaksi, kedaluwarsa dan pembatalan. **Belum** ada email/WhatsApp otomatis (memerlukan kredensial dan integrasi layanan pihak ketiga).
- **Laporan kondisi mobil** (teks) disunting admin, terlihat pelanggan saat detail unit dibuka.
- Perbaikan markup `<option>` filter harga, transmisi, merek dan urutan katalog. Fitur versi 0.2 dipertahankan.

## Menjalankan di Windows / VS Code

**Kebutuhan**: Node.js 24, pnpm 11.25.0, Cloudflare Wrangler yang dipasang oleh pnpm. Project **bukan** PHP/XAMPP, melainkan Next.js/Vinext dan Cloudflare D1 (database) + R2 (foto).

1. Ekstrak ZIP, lalu buka folder `AutoCars` di VS Code.
2. Jalankan di terminal:

   ```powershell
   corepack enable
   pnpm install --frozen-lockfile
   Copy-Item .dev.vars.example .dev.vars
   ```

3. Buka file `.dev.vars`, ganti `AUTO_ADMIN_EMAIL` dengan email admin yang akan Anda pakai saat mendaftar. Ganti `AUTO_ADMIN_BOOTSTRAP_TOKEN` dengan kode acak yang panjang (contoh cara membuatnya jika ada OpenSSL: `openssl rand -hex 32`). Simpan kode ini **hanya** di environment server.
4. Jalankan:

   ```powershell
   pnpm build
   pnpm db:migrate:local
   pnpm dev
   ```

5. Kunjungi alamat yang ditampilkan terminal (umumnya `http://127.0.0.1:5173`). Di menu **Akun saya → Buat akun**, daftarkan email admin; buka bagian *Aktivasi akun pengelola* dan masukkan token dari `.dev.vars`. Setelah berhasil daftar, login lalu buka `/admin`.
6. Pelanggan lain boleh membuat akun biasa lewat `/account` tanpa kode aktivasi.

> Penting: kode aktivasi hanya berlaku ketika **belum ada admin**. Jangan menghapus tabel `users` setelah aplikasi dipakai. Bersihkan secret bootstrap setelah aktivasi admin pertama bila lingkungan operasional memungkinkan. `AUTO_AUTH_MODE=trusted_proxy` disediakan **semata-mata untuk pengujian internal lama**; mengaktifkannya pada server biasa dapat membuat autentikasi bisa dipalsukan lewat header HTTP.

## Jika upgrade dari versi 0.1 / 0.2

- **Backup dulu** database D1 dan bucket R2. Jangan menghapus data atau memakai migrasi reset.
- Salin source baru sambil mempertahankan konfigurasi lokal dan `.wrangler/state` dari project lama di folder aslinya.
- `pnpm build`, kemudian `pnpm db:migrate:local`. Skrip mendeteksi skema 0.1/0.2 dan menerapkan SQL `drizzle/0002_autocars_v03.sql` secara idempoten. Laporan, unit, dan permintaan lama tetap berada pada database yang sama.
- Akun pelanggan versi Sites **tidak otomatis dimigrasikan** ke akun email/kata sandi lokal. Data permintaan lama masih berelasi ke ID Sites lama; untuk mengaitkannya ke akun baru perlu proses migrasi identitas khusus dan verifikasi kepemilikan. Jangan menyatukan data berdasarkan email saja.
- Untuk Cloudflare produksi, jalankan SQL migrasi **ke database produksi yang benar** dengan Wrangler D1 setelah backup, dan atur `AUTO_ADMIN_EMAIL`, `AUTO_ADMIN_BOOTSTRAP_TOKEN` sebagai environment variables/secrets. `db:migrate:local` hanya untuk database **lokal**.
- `drizzle/0002_autocars_v03.sql` adalah migrasi manual yang diterapkan lewat skrip di atas. Jangan membuat migrasi baru dengan `drizzle-kit generate` tanpa lebih dulu menyinkronkan snapshot Drizzle ke skema terbaru.

## Alur penjualan

1. Admin mengisi profil showroom, upload foto, lalu terbitkan mobil dengan laporan kondisi unit yang benar.
2. Pelanggan registrasi/login dan mengajukan **Minat pembelian** pada detail mobil (pengajuan saja **belum** mengunci stok).
3. Admin memeriksa permintaan pada tab **Permintaan masuk**; pada tab **Reservasi & transaksi**, pilih permintaan tersebut dan tetapkan masa reservasi 1–7 hari.
4. Stok hilang dari katalog saat reservasi aktif. Pelanggan dapat melihatnya di `/account`.
5. Setelah harga disepakati, admin membuat transaksi dari reservasi aktif. **Tidak** ada pemrosesan dana otomatis atau gateway pembayaran.
6. Setelah memeriksa penerimaan uang/bukti transfer secara terpisah, admin memasukkan nomor referensi dan melakukan **Verifikasi manual**. Unit otomatis menjadi `sold` dan pelanggan dapat mencetak ringkasan transaksi.
7. Jika belum ada pembayaran, admin dapat membatalkan transaksi lalu mengembalikan stok ke katalog. Reservasi tanpa transaksi dapat dilepas langsung.

## Keamanan, operasi, dan keterbatasan

- Gunakan **HTTPS**, secret server yang aman, backup D1/R2, pemantauan kesalahan, dan kebijakan penyimpanan/penghapusan data pelanggan sebelum peluncuran publik.
- Otentikasi email **belum** memiliki verifikasi email, reset kata sandi mandiri, MFA, CAPTCHA/anti-bot eksternal, atau multi-staf/sales. Penambahan fitur ini direkomendasikan untuk operasi publik.
- **Belum ada integrasi payment gateway, bank, leasing, email dan WhatsApp**. Jangan mengirim foto KTP, nomor kartu, atau kata sandi melalui catatan pelanggan.
- Laporan kondisi berasal dari admin; sistem tidak dapat menjamin keaslian dokumen/riwayat servis. Lakukan verifikasi fisik/unit dan dokumen.
- Sebelum dipakai sungguhan, lakukan tinjauan keamanan, uji browser end-to-end, serta uji deploy dengan environment Cloudflare. Pengujian otomatis lokal di repo **bukan** sertifikasi keamanan produksi.

## Pengujian

```powershell
pnpm test:core
pnpm test:catalog
pnpm test:v03
pnpm exec tsc --noEmit
pnpm build
```

`pnpm check` menjalankan seluruh pemeriksaan ini (setelah dependensi diinstal). File `scripts/test-v03.cjs` menggunakan SQLite in-memory untuk menguji API akun, otorisasi, reservasi, transaksi, invoice, notifikasi, pembatalan, dan kedaluwarsa. Tidak mengubah database produksi.
