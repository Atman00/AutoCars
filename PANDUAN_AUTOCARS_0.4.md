# AutoCars v0.4 — Panduan localhost (tanpa hosting)

## Persyaratan
- Node.js >=22.13, pnpm 11.x, internet **hanya ketika pertama mengunduh dependensi** (aplikasi tidak memanggil layanan API pihak ketiga).
- Tidak memakai PHP/XAMPP. Project aslinya **Next.js/Vinext + Cloudflare Wrangler D1/R2 emulator lokal**, bukan project PHP.
- Jalankan dari folder `AutoCars` di VS Code atau terminal.

## Instalasi pertama
1. Ekstrak ZIP; masuk ke direktori `AutoCars`.
2. `corepack enable` (bila tersedia), lalu `corepack pnpm install`.
3. Salin `.dev.vars.example` menjadi `.dev.vars`. Ubah `AUTO_ADMIN_EMAIL` dan kode acak `AUTO_ADMIN_BOOTSTRAP_TOKEN` (32+ karakter).
4. Jalankan `corepack pnpm build`.
5. Jalankan `corepack pnpm db:migrate:local` untuk membuat atau memperbarui database D1 lokal, tanpa menghapus data v0.3.
6. Jalankan `corepack pnpm start`, buka alamat localhost yang dicetak di terminal (umumnya `http://127.0.0.1:8787`).
7. Daftarkan akun owner/admin via `/account` menggunakan email dan kode bootstrap, kemudian login. Untuk fitur baru buka `/v04`, fitur lama di `/admin`.

Catatan: untuk mode pengembangan, `corepack pnpm dev` dapat digunakan sesuai konfigurasi framework. **Jangan jalankan `pnpm start` sebelum build/migrasi.**

## Fitur di `/v04`
- Analitik: status stok, progres CRM, transaksi terverifikasi dan omzet bulanan.
- CRM: prospek, penugasan ID sales, tahap negosiasi, catatan dan follow-up.
- Role owner/admin/sales/customer: tersedia API `/api/v04/staff/role`; panel staf menampilkan akun staf dan pelanggan. *Hak akses panel admin legacy masih terbatas admin.*
- Promo: simpan diskon nominal dan masa berlaku. Belum otomatis mengubah harga transaksi.
- Trade-in: customer mengajukan mobil lama, petugas menentukan penawaran dan status.
- Pengajuan kredit: hanya pencatatan dan pemeriksaan manual, **bukan persetujuan leasing nyata**.
- Test drive: pengelolaan slot dan sales di modul baru. Slot masih terpisah dari validasi jadwal enquiry v0.3 dan belum otomatis menyinkronkan kapasitas.
- Rating: review pending, dapat disetujui atau ditolak admin.
- Bukti pembayaran: upload JPG/PNG/WebP/PDF maksimal 3 MB, verifikasi bukti di dashboard; penyelesaian transaksi tetap di panel admin v0.3.
- Audit log: mencatat perubahan modul baru. Belum mencakup seluruh aksi legacy.
- Laporan: ekspor **CSV kompatibel Excel** untuk 5 dataset. Klik Cetak / PDF di dashboard analitik dan pilih printer `Save as PDF`.
- Backup: tombol JSON untuk snapshot tabel; **untuk pemulihan lengkap** gunakan CLI backup storage lokal di bawah, karena JSON tidak mencakup gambar.

## Backup dan restore lokal lengkap
Tutup server AutoCars sebelum mencadangkan atau memulihkan data agar file SQLite konsisten.

**Backup:**
`node scripts/local-snapshot.mjs backup ../Cadangan-AutoCars-2026`

**Restore:**
1. Tutup server.
2. Pindahkan `.wrangler/state` saat ini ke lokasi aman (mis. `.wrangler/state-sebelum-restore`).
3. Jalankan `node scripts/local-snapshot.mjs restore ../Cadangan-AutoCars-2026`.
4. Jalankan server lagi. Berkas R2 lokal dan D1 disalin sekaligus.

Folder cadangan memuat akun dan informasi pelanggan yang sensitif, jangan dibagikan sembarangan.

## Pengujian
`node scripts/test-core.cjs`
`node scripts/test-catalog.cjs`
`node scripts/test-v03.cjs`
`node scripts/test-v04.cjs`

## Hal yang belum lengkap / batasan
- Belum diverifikasi build produksi dan tampilan browser pada mesin pengguna; pengujian API/integrasi memakai SQLite in-memory.
- PDF dihasilkan dari fitur print browser, bukan generator PDF otomatis.
- Ekspor Excel berupa CSV (dibuka Excel), **bukan file .xlsx native**.
- Restore JSON melalui dashboard tidak tersedia; pakai CLI restore snapshot lokal.
- Pengelolaan multi-role sudah ada di API, tetapi UI pengubahan role masih sederhana.
- Reservasi, pembayaran dan jadwal tetap perlu pengujian end-to-end sebelum menggunakan data pelanggan sungguhan.
- Tidak ada gateway pembayaran, notifikasi WhatsApp atau email eksternal, ataupun hosting online.
