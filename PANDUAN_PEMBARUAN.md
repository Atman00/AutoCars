# Memperbarui AutoCars lama ke versi 0.2

Hasil ini berupa source ZIP yang diperbarui. Situs produksi belum dipublikasikan ulang.

## Jika belum pernah menjalankan project

Ikuti urutan `pnpm install --frozen-lockfile`, salin `.dev.vars.example` menjadi `.dev.vars`, `pnpm build`, `pnpm db:migrate:local`, lalu `pnpm dev` seperti README.

## Jika sudah mempunyai database lokal

1. Hentikan server pengembangan.
2. Buat salinan folder project lama beserta `.wrangler/state` sebagai backup. Backup harus dibuat ketika server sudah berhenti agar konsisten.
3. Ganti berkas source dengan source versi ini. Pertahankan `.dev.vars`, `.env` pribadi, serta `.wrangler/state` milik project lama. File rahasia dan database tidak disertakan di ZIP.
4. Jalankan:

   ```sh
   pnpm install --frozen-lockfile
   pnpm build
   pnpm db:migrate:local
   pnpm test:core
   pnpm dev
   ```

5. Masuk ke `/admin`. Periksa stok dan permintaan lama. Foto utama lama otomatis tetap digunakan; galeri dapat dilengkapi melalui Edit unit. Permintaan lama memperoleh jenis Minat pembelian secara default.
6. Isi Profil showroom. Uji satu pengajuan dan konfirmasi jadwal pada data percobaan sebelum operasional.

Script migrasi mengenali skema awal dan skema 0.2. Jika mendeteksi migrasi yang hanya terpasang sebagian, script berhenti dengan pesan pemeriksaan; script tidak mereset database. Simpan backup dan periksa kolom/tabel yang gagal sebelum melanjutkan.

## Jika sudah dipublikasikan menggunakan Sites

- Pertahankan binding `DB` dan `BUCKET`, serta konfigurasi project dan autentikasi yang sudah digunakan.
- Simpan backup D1 dan catat versi deployment sebelumnya melalui fasilitas hosting Anda.
- Pada database yang sudah memiliki migrasi `0000_living_mister_sinister.sql`, terapkan **hanya migrasi baru** `drizzle/0001_nebulous_marrow.sql` melalui mekanisme migrasi hosting. Jangan menjalankan ulang CREATE TABLE migrasi 0000.
- Terapkan migrasi sebelum menjalankan kode versi 0.2. Migrasi menambahkan kolom/tabel dan tidak menghapus data lama.
- Pada database produksi baru, jalankan 0000 kemudian 0001.
- Tetapkan `AUTO_ADMIN_EMAIL` ke email pengelola sungguhan pada lingkungan server. Jangan menggunakan `seedy@sites.test` untuk produksi.
- Bangun dan publikasikan source lewat alur deployment Sites yang sudah dipakai, lalu uji akun pengelola dan akun pelanggan yang berbeda.
- `pnpm db:migrate:local` hanya untuk lokal; perintah itu tidak memperbarui database produksi.

## Pemeriksaan manual sebelum operasional

- Pengelola dapat membuat draf, menambah enam foto, mengganti foto utama, memublikasikan unit, dan menandai terjual.
- Pengunjung tidak melihat draf; unit terjual tidak dapat menerima permintaan baru.
- Favorit bertahan setelah reload pada perangkat yang sama; perbandingan maksimal tiga mobil.
- Filter, pagination, galeri, simulasi cicilan, tautan detail dan cetak ringkasan berfungsi di Chrome/Edge desktop serta browser ponsel.
- Test drive menampilkan WIB; slot yang sama tidak dapat dikonfirmasi dua kali; pembatalan membebaskan slot.
- Catatan internal hanya terbaca oleh admin; pesan publik terlihat di Permintaan saya.
- Cek alamat, jam buka, WhatsApp, email, serta peta showroom sebelum membagikan situs.
- CSV berisi data sesuai filter seluruh halaman; perlakukan ekspor permintaan sebagai data pelanggan.

## Pengembangan berikutnya yang membutuhkan integrasi lain

Pembayaran dan invoice transaksi memerlukan penyedia pembayaran, webhook terverifikasi, rekonsiliasi, serta alur refund. Notifikasi otomatis membutuhkan layanan email atau WhatsApp Business. Login email/password di luar Sites membutuhkan sistem autentikasi, reset password, dan pengelolaan sesi. Fitur-fitur tersebut belum dihubungkan pada revisi ini; aplikasi tetap berfungsi sebagai katalog, manajemen minat, dan penjadwalan kunjungan.

---
**Pembaruan 0.3:** untuk instalasi dan migrasi tambahan akun mandiri, reservasi, transaksi, dan notifikasi, ikuti **`PANDUAN_AUTOCARS_0.3.md`**. Panduan sebelumnya merujuk fitur dan login AutoCars 0.2; langkah `AUTO_ADMIN_EMAIL` saja tidak lagi cukup untuk menjadikan seseorang admin.
