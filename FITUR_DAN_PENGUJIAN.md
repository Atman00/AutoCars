# Audit dan penambahan AutoCars 0.2

## Ringkasan audit project awal

Project awal sudah mempunyai katalog, pencarian, filter dasar, detail satu foto, permintaan pembelian, pembatalan, autentikasi ChatGPT/Sites, pengelolaan mobil, dan tindak lanjut permintaan. Kode server sudah memeriksa peran pengelola, kepemilikan permintaan, origin, harga, dan idempotensi.

Bagian yang kurang terutama alat membandingkan pilihan pelanggan, jadwal kunjungan yang terstruktur, identitas showroom, pelaporan admin, galeri foto, serta pagination. Batas daftar awal (500 mobil/permintaan admin dan 100 riwayat pelanggan) berpotensi menyembunyikan data lama.

## Fitur yang ditambahkan

| Area | Kekurangan awal | Hasil revisi |
|---|---|---|
| Favorit | Tidak dapat menyimpan pilihan | Favorit localStorage, jumlah pilihan, filter favorit, hapus pilihan/hapus semua |
| Perbandingan | Harus membuka detail satu per satu | Tabel perbandingan maksimal 3 unit dengan 9 atribut |
| Simulasi cicilan | Tidak tersedia | DP, bunga flat, tenor, angsuran, total bunga dan total pembayaran |
| Filter | Hanya merek/tipe/transmisi/harga maksimum | Ditambah bahan bakar, harga minimum, tahun awal/akhir, kilometer maksimum dan urut kilometer |
| Pagination | Daftar memiliki batas tetap | Pagination server katalog, admin, dan riwayat pelanggan; total dihitung database |
| Detail | Hanya satu foto | Galeri hingga 6 foto, thumbnail, foto utama dan tautan detail yang bisa dibagikan |
| Test drive | Jadwal hanya ditulis sebagai catatan | Jenis permintaan, slot WIB, waktu pengajuan, waktu konfirmasi, bentrok slot ditolak dan pembatalan membebaskan slot |
| Komunikasi | Hanya catatan internal admin | Pesan untuk pelanggan terpisah dari catatan internal |
| Ringkasan | Tidak ada dokumen permintaan | Cetak ringkasan dengan status dan jadwal; ditandai bukan bukti pembayaran |
| Showroom | Kontak/lokasi belum tersedia | Pengaturan nama, telepon, email, alamat, jam operasional, peta dan tombol WhatsApp |
| Dashboard | Statistik dari daftar yang dimuat | Statistik seluruh database: stok, draf, unit terjual, permintaan baru, jadwal dan nilai penawaran stok |
| Admin | Daftar tanpa pencarian/filter halaman | Pencarian stok/pelanggan/telepon, filter status dan pagination |
| Laporan | Tidak ada ekspor | CSV sesuai pencarian/status seluruh halaman, maksimal 10.000 baris dan perlindungan formula |
| Penghapusan | Draf salah tidak dapat dibuang | Hapus draf tanpa riwayat permintaan dengan versi dan konfirmasi |
| Penggunaan | Pengaturan/migrasi manual kurang jelas | Contoh konfigurasi lokal, script migrasi berulang, README dan panduan upgrade |

## Perbaikan teknis

- Header API mendukung PUT dan DELETE, selain GET/POST/PATCH awal.
- Foto tambahan mengikuti aturan akses yang sama dengan foto utama.
- Seluruh isian baru divalidasi di server; jadwal menggunakan WIB dengan interval 30 menit.
- Timestamp versi meningkat minimal 1 ms untuk menolak pembaruan lama secara konsisten.
- Hasil filter memakai parameter SQL dan pilihan urutan yang dibatasi server.
- JSON request dibaca dengan batas 16 KB, termasuk request tanpa Content-Length.
- Pemrosesan jawaban pencarian yang terlambat tidak menimpa hasil permintaan yang lebih baru.
- Pembacaan localStorage tahan terhadap data rusak, tipe yang salah, duplikasi dan penolakan akses.
- Batas minimum datetime pengajuan dibulatkan ke slot 30 menit agar validasi browser sesuai dengan validasi server.
- Migrasi SQL awal dipertahankan; migrasi baru bersifat tambahan.

## Hasil verifikasi pada revisi ini

| Pemeriksaan | Hasil | Cakupan |
|---|---|---|
| `pnpm test:core` | Lulus, 103 pemeriksaan respons API beserta assertion data | SQLite in-memory, otorisasi, kepemilikan, origin, foto, galeri, harga, idempotensi, rate limit, status, versi, filter, pagination, profil, CSV dan test drive |
| `pnpm test:catalog` | Lulus, 11 pemeriksaan | Rumus cicilan, bunga 0%, DP 100%, masukan tidak valid, localStorage rusak/ditolak, deduplikasi dan batas pilihan |
| `pnpm exec tsc --noEmit` | Lulus | Pemeriksaan tipe TypeScript |
| `pnpm build` | Lulus | Build produksi Vinext/Vite, route katalog, admin dan API |
| Runtime HTTP lokal | Lulus, 20 pemeriksaan | Server dev nyata dengan Cloudflare D1/R2 lokal, sign-in lokal, render HTML katalog/admin, upload, galeri, permintaan, jadwal, pembatalan, CSV, profil, hapus draf dan penolakan akses anonim |
| Script migrasi lokal | Lulus | Migrasi awal dan tambahan berhasil diterapkan lokal; script mengenali skema baru tanpa menerapkan ulang |
| Sintaks JavaScript | Lulus | `node --check public/catalog.js` |
| Visual/interaksi browser desktop dan ponsel | Belum diverifikasi | Instalasi browser otomatis gagal di lingkungan pengerjaan; pemeriksaan layout, klik end-to-end, clipboard, fokus dialog dan dialog cetak tetap perlu dilakukan di browser pengguna |

Tes runtime menggunakan data sintetis lokal. Data uji, database lokal, foto unggahan uji, `.dev.vars`, `node_modules`, dan hasil build tidak dikemas dalam ZIP. Project tetap dimulai tanpa inventaris sungguhan.

Tidak ada deployment ke situs produksi atau pengiriman pesan kepada pelanggan dalam pengerjaan ini. Status test drive hanya diperbarui dalam aplikasi; tidak ada notifikasi otomatis.

## Batasan yang masih ada

- Autentikasi produksi tetap memerlukan Sites; belum ditambahkan akun email/password mandiri.
- Favorit dan perbandingan belum tersinkron antarperangkat.
- Slot showroom masih tetap 09.00–16.30 WIB dan satu kunjungan per slot; belum ada kalender libur atau pengaturan beberapa sales yang paralel.
- Status permintaan Selesai dan status mobil Terjual diperbarui terpisah oleh pengelola; aplikasi belum menjadi sistem akuntansi transaksi.
- Pembayaran online, invoice resmi, leasing, notifikasi otomatis, serta pembersihan foto tanpa referensi belum terintegrasi.

Gunakan daftar uji manual di `PANDUAN_PEMBARUAN.md` sebelum memakai data pelanggan sebenarnya.

---
## Tambahan AutoCars 0.3

Lihat `PANDUAN_AUTOCARS_0.3.md` untuk daftar fitur baru, langkah konfigurasi admin dan keterbatasan deployment. Test regresi versi 0.2 tetap tersedia melalui `pnpm test:core` dan `pnpm test:catalog`. Test khusus versi 0.3 tersedia melalui `pnpm test:v03`. Pembayaran masih dicatat/verifikasi manual, dan notifikasi hanya di aplikasi.
