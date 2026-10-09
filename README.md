> **AutoCars v0.4 (localhost):** lihat [PANDUAN_AUTOCARS_0.4.md](./PANDUAN_AUTOCARS_0.4.md). Halaman baru tersedia pada `/v04`.

# AutoCars 0.3

> **Mulai di sini:** [PANDUAN_AUTOCARS_0.3.md](PANDUAN_AUTOCARS_0.3.md) berisi cara instalasi, mengaktifkan admin, menjalankan migrasi tanpa menghapus data, dan contoh alur transaksi versi 0.3. Bagian di bawah ini mendokumentasikan fitur lama AutoCars 0.2 sebagai referensi historis; login Sites bawaan tidak lagi menjadi metode default.

Project katalog mobil dan pengelolaan minat pembelian/test drive. Versi ini menambahkan alat memilih mobil untuk pelanggan dan fitur operasional showroom, sambil mempertahankan arsitektur React, Vinext/Next.js, Cloudflare D1/R2, serta autentikasi Sites dari project awal.

**Mulai dari `PANDUAN_PEMBARUAN.md` jika sudah memiliki database versi lama.** Daftar perubahan dan hasil pengujian tersedia dalam `FITUR_DAN_PENGUJIAN.md`.

## Fitur pelanggan (inti dari 0.2)

- Katalog dari database, pencarian merek/model/varian/tahun.
- Filter merek, tipe, transmisi, bahan bakar, harga minimum/maksimum, rentang tahun, dan kilometer maksimum.
- Pengurutan harga, tahun, dan kilometer; pagination 12 mobil per halaman dari server.
- Favorit maksimal 100 unit pada browser perangkat ini; filter favorit dan hapus semua favorit.
- Perbandingan maksimal tiga mobil, termasuk harga, tahun, kilometer, bahan bakar, mesin, kursi, dan warna.
- Galeri maksimal enam foto dan tautan langsung detail mobil yang dapat dibagikan.
- Simulasi pembiayaan bunga flat: DP, bunga tahunan, tenor, angsuran, total bunga, dan total pembayaran.
- Form minat pembelian atau pengajuan test drive dengan nama, telepon, persetujuan kontak, dan catatan.
- Pengajuan jadwal WIB, status, pesan pengelola, pembatalan, pagination riwayat, dan cetak ringkasan permintaan.
- Profil showroom, alamat, jam buka, tautan peta, email, tombol WhatsApp, serta FAQ.

## Fitur pengelola (inti dari 0.2)

Buka `/admin` menggunakan akun berperan admin yang telah diaktifkan melalui kode bootstrap versi 0.3. Alamat email saja tidak memberikan hak admin.

- Tambah/edit mobil, unggah banyak foto, pilih foto utama, hapus foto dari galeri, serta status Draf/Ditampilkan/Terjual.
- Hapus draf hanya apabila belum mempunyai riwayat permintaan. Foto yang dilepas dari galeri tidak langsung dihapus dari R2.
- Pencarian, filter status, dan pagination stok maupun permintaan.
- Dashboard jumlah unit ditampilkan, draf, terjual, permintaan baru, kunjungan mendatang, dan nilai stok ditampilkan. **Nilai stok adalah harga penawaran, bukan omzet.**
- Konfirmasi test drive, ubah status, catatan internal, dan pesan yang dapat dibaca pelanggan.
- Profil showroom yang dapat diperbarui sendiri.
- Ekspor CSV stok/permintaan sesuai pencarian dan filter status, meliputi semua halaman yang cocok, maksimal 10.000 baris. CSV menetralkan awalan formula pada data masukan. Saat membuka nomor telepon di Excel, impor kolom telepon sebagai Text agar nol awal tetap ada.

## Menjalankan di komputer sendiri

Gunakan **Node.js 24** dan **pnpm 11.25.0** sesuai `packageManager`. Buka folder `AutoCars` di VS Code, lalu buka terminal pada folder tersebut.

```sh
pnpm install --frozen-lockfile
```

Salin `.dev.vars.example` menjadi `.dev.vars`. Pada PowerShell Windows:

```powershell
Copy-Item .dev.vars.example .dev.vars
```

Pada macOS/Linux:

```sh
cp .dev.vars.example .dev.vars
```

Lanjutkan:

```sh
pnpm build
pnpm db:migrate:local
pnpm dev
```

Buka **http://127.0.0.1:5173**. Untuk masuk sebagai pengelola lokal, buka **http://127.0.0.1:5173/admin**. Mulai versi 0.3, buat akun admin lewat `/account` dan masukkan `AUTO_ADMIN_BOOTSTRAP_TOKEN` yang dikonfigurasi pada server. Jangan gunakan akun contoh Sites sebagai login lokal.

`db:migrate:local` memeriksa skema sebelum menerapkan migrasi. Perintah ini hanya menyentuh database lokal di `.wrangler/state`, dapat dijalankan kembali, dan tidak menghapus data. Build perlu dijalankan terlebih dahulu untuk membuat konfigurasi binding D1/R2.

Jangan membuka `app/page.tsx` dengan klik ganda dan jangan menjalankannya melalui XAMPP: project ini merupakan aplikasi Node/Workers, bukan PHP atau HTML statis.

## Alur pengoperasian

1. Isi **Profil showroom** dengan kontak, alamat, jam buka, dan tautan peta bisnis yang benar.
2. Tambah mobil dan unggah foto unit asli (JPG/PNG/WebP, maksimal 5 MB per foto dan enam foto per unit).
3. Simpan sebagai Draf. Setelah memeriksa data, pilih Ditampilkan dan centang verifikasi.
4. Pelanggan memilih mobil, menyimpan favorit, membandingkan, atau mengirim permintaan.
5. Untuk test drive, pelanggan mengusulkan slot 30 menit pukul **09.00–16.30 WIB**, maksimal **90 hari** ke depan.
6. Pengelola menghubungi pelanggan, lalu mengonfirmasi waktu melalui status **Kunjungan dikonfirmasi**. Satu slot showroom hanya dapat menampung satu permintaan aktif. Jam operasional tertulis tidak otomatis mengubah slot; pengelola memeriksa hari libur dan jam buka sebelum mengonfirmasi.
7. Pelanggan melihat jadwal dan pesan pada **Permintaan saya**. Pembatalan membebaskan slot. Jadwal yang sudah selesai tetap tercatat pada ringkasan.
8. Tandai unit Terjual setelah transaksi sungguhan selesai. Status permintaan Selesai tidak otomatis menandai unit Terjual; pengelola memperbarui stok secara terpisah. Periksa pula permintaan/kunjungan lain untuk unit yang sama.

## Arti simulasi cicilan

Perhitungan menggunakan asumsi yang diisi pengguna:

- DP = harga × persentase DP.
- Pokok pembiayaan = harga − DP.
- Total bunga flat = pokok × bunga tahunan × tenor bulan / 12.
- Angsuran bulanan = (pokok + total bunga) / tenor bulan.
- Total pembayaran = harga + total bunga.

Contoh angka bawaan bukan suku bunga penawaran AutoCars. Belum termasuk administrasi, asuransi, provisi, dan biaya lain. Simulasi bukan persetujuan kredit.

## Data contoh

Tidak ada stok nyata yang diisi otomatis. Jika belum ada mobil Ditampilkan, pengelola dapat melihat enam mobil contoh untuk mencoba tampilan katalog; pelanggan tidak melihat stok contoh. Data contoh tidak menerima permintaan. Foto hero dan foto contoh tetap merupakan ilustrasi model.

## Keamanan dan batas sistem

- Autentikasi produksi tetap mengandalkan header identitas yang diverifikasi **dispatcher Sites**. Jangan mengekspos Worker langsung di hosting lain yang menerima header identitas dari pengunjung. Hosting lain perlu adapter autentikasi yang benar.
- Seluruh API admin memeriksa `AUTO_ADMIN_EMAIL`. Pelanggan hanya melihat permintaan miliknya; catatan internal tidak diberikan melalui API pelanggan.
- Validasi input di server, pemeriksaan Origin, prepared SQL, harga dari database, idempotensi, batas lima permintaan per pengguna per jam, dan pemeriksaan status unit.
- Timestamp versi mencegah penimpaan perubahan. Versi baru selalu meningkat meskipun perubahan terjadi dalam milidetik yang sama.
- Index unik database mencegah dua konfirmasi pada slot test drive yang sama. Waktu disimpan dengan offset WIB yang konsisten.
- D1 menyimpan mobil, permintaan, dan profil. R2 menyimpan foto. Foto yang hanya dipakai draf tidak disajikan kepada pelanggan.
- Favorit/perbandingan disimpan dalam localStorage dan tidak tersinkron antarperangkat. Setelah unit tidak tersedia, favorit tersebut tidak tampil; Hapus semua favorit dapat membersihkan pilihan lama.
- Upload yang dibatalkan atau foto yang dilepas dari galeri bisa meninggalkan objek R2 tanpa referensi. Pembersihan objek belum otomatis.
- Tidak ada pembayaran online, invoice transaksi, reservasi stok, persetujuan leasing, email otomatis, atau WhatsApp otomatis. Tombol WhatsApp membuka percakapan; pelanggan/pengelola sendiri yang mengirim pesan.
- Ringkasan cetak bukan faktur dan bukan bukti pembayaran.

## Pemeriksaan

```sh
pnpm test:core
pnpm test:catalog
pnpm exec tsc --noEmit
pnpm build
# Atau semuanya sekaligus:
pnpm check
```

Pengujian inti memakai SQLite in-memory dan R2 mock. Hasil pemeriksaan runtime serta keterbatasan pengujian visual dicatat pada `FITUR_DAN_PENGUJIAN.md`.

## Struktur utama

| File/folder | Fungsi |
|---|---|
| `app/catalog-html.ts` | Struktur halaman pelanggan dan dialog |
| `public/catalog.js` | Filter, pagination, favorit, perbandingan, galeri, simulasi dan permintaan |
| `app/admin/panel.tsx` | Dashboard, inventaris, tindak lanjut dan profil showroom |
| `lib/autocars-api.ts` | API, validasi, autentikasi, otorisasi, jadwal dan ekspor |
| `db/schema.ts` | Skema Drizzle |
| `drizzle/0000_*.sql` | Migrasi awal; dipertahankan tanpa perubahan |
| `drizzle/0001_nebulous_marrow.sql` | Penambahan galeri, jadwal, pesan dan profil |
| `scripts/migrate-local.mjs` | Migrasi lokal tanpa reset data |
| `scripts/test-core.cjs` | Tes regresi logika dan keamanan API |
| `scripts/test-catalog.cjs` | Tes rumus cicilan dan penyimpanan pilihan |
| `app/globals.css` | Tampilan pelanggan/admin, responsif dan cetak |

## Kredit foto ilustrasi

- Toyota Fortuner — Autosdeprimera, CC BY 3.0: https://commons.wikimedia.org/wiki/File:2021_Toyota_Fortuner_4.0_SRV_4x4_(Colombia)_front_view.png
- Honda Civic — EurovisionNim, CC BY-SA 4.0: https://commons.wikimedia.org/wiki/File:2017_Honda_Civic_VTi-S_sedan_(2018-10-29)_01.jpg
- Suzuki Jimny — Vauxford, CC BY-SA 4.0: https://commons.wikimedia.org/wiki/File:2019_Suzuki_Jimny_SZ5_4X4_Automatic_1.5.jpg

Foto diperkecil dan dipotong secara visual. Kredit juga tersedia di footer. Lisensi foto asal tetap berlaku.
