# AutoCars v0.4.4 — Professional Dashboard

Patch antarmuka yang dibuat di atas AutoCars v0.4.3 Cloudflare, tanpa migrasi database dan tanpa perubahan endpoint autentikasi.

## Perubahan

- Dashboard `/v04` baru dengan navigasi sidebar, tampilan ponsel, dan akses ke `/admin`.
- Kartu stok mobil, prospek CRM, transaksi yang pembayarannya terverifikasi, dan omzet terverifikasi.
- Grafik bulanan hanya menggunakan nominal pembayaran **verified**; tidak menyamakan stok dengan pendapatan.
- Pipeline tahapan CRM, pintasan operasional, tabel yang bisa dicari dengan pagination.
- Form CRM, promo, slot test drive, trade-in, pengajuan kredit, dan ulasan tetap tersedia.
- Edit status pada tabel, pemeriksaan bukti pembayaran, pengaturan role khusus Owner/Admin, unduhan CSV, dan cetak ke PDF.
- Tombol "Dashboard Profesional" di halaman `/admin` klasik; fitur mobil dan transaksi Admin klasik tidak dihapus.

## Cara memasang patch di project VS Code

1. Buat backup atau commit project saat ini terlebih dahulu.
2. Ekstrak `AutoCars-v0.4.4-Dashboard-Patch.zip`.
3. Salin folder `app` dan `lib` di dalam patch ke root project dengan **merge folder**, bukan menghapus folder lama. Timpa file yang namanya sama.
4. Salin `scripts/test-v044.cjs` ke folder `scripts`.
5. Jalankan `node scripts/test-v044.cjs` lalu tes lama: `pnpm test:core`, `pnpm test:catalog`, `pnpm test:v03`, `pnpm test:v04`.
6. Matikan `pnpm start` sebelum build (folder `dist` sering terkunci di Windows).
7. Jalankan `pnpm build:cloudflare` di PC (atau biarkan Cloudflare build dari GitHub setelah push) dan periksa bahwa konfigurasi produksi masih menunjuk D1 `autocars-db`, R2 `autocars-images`, Worker `autocars-web`.
8. Uji lokal apabila perlu: `pnpm build`, `pnpm start` (dengan `.dev.vars` lokal, jangan disalin ke Git).
9. Jika Cloudflare Auto Deploy telah tersambung dan diuji, lakukan `git add app/v04 app/admin/panel.tsx lib/v044-dashboard-data.ts scripts/test-v044.cjs PANDUAN_AUTOCARS_0.4.4.md`, `git commit -m "AutoCars v0.4.4 professional dashboard"`, lalu `git push origin main`.
10. Pantau status build di Cloudflare. Setelah sukses, buka URL online di `/v04` dan `/admin`, lalu uji login, diagram, CRUD CRM, laporan.

## File yang berubah

- `app/v04/dashboard.tsx`
- `app/v04/dashboard.css` (baru)
- `app/v04/page.tsx`
- `app/admin/panel.tsx` (satu tautan navigasi)
- `lib/v044-dashboard-data.ts` (baru)
- `scripts/test-v044.cjs` (baru)

Tidak ada migrasi `drizzle/*.sql`, tidak ada file `.dev.vars` dan tidak perlu mengubah nilai pepper/token rahasia Cloudflare.

## Batasan dan pemeriksaan lanjutan

- Data penjualan bulanan diambil dari API `/api/v04/analytics` yang sudah ada. Jika belum ada transaksi terverifikasi, grafik sengaja menampilkan pesan kosong.
- PDF dibuat lewat fitur print browser; laporan Excel berupa CSV.
- Tabel menampilkan maksimal 200 baris sesuai API v0.4, dengan pagination 10 baris pada halaman.
- Form status memakai API lama; tindakan perubahan masih memerlukan konfirmasi.
- Hasil pengujian otomatis tidak membuktikan tampilan browser/produksi sudah lulus. Verifikasi `pnpm build:cloudflare` dan halaman online setelah patch.
- Karena `main` terhubung Auto Deploy, setiap `git push origin main` berpotensi langsung memperbarui website online. Uji lokal dahulu jika tidak ingin perubahan terlihat langsung oleh publik.
- Simpan file backup pengguna di lokasi privat dan jangan unggah ke GitHub.
