# AutoCars v0.4.3 — Perbaikan Registrasi/Login Cloudflare

## Penyebab

Versi v0.4.2 menggunakan PBKDF2 **210.000 iterasi** di `lib/local-auth.ts`, sedangkan Cloudflare Workers produksi membatasi satu operasi PBKDF2 maksimal **100.000 iterasi**. Akibatnya endpoint registrasi/login dapat membalas 503 `Layanan sedang tidak tersedia` (pesan error sengaja disamarkan oleh API).

Patch ini menggunakan format hash password **berversi**, dengan:
- Salt acak per akun.
- Secret `AUTO_PASSWORD_PEPPER` hanya di server (Cloudflare Worker Secret, *tidak* di GitHub atau database).
- HMAC-SHA256 untuk mencampur password dengan pepper, diikuti PBKDF2-SHA256 12.000 iterasi agar bekerja pada Workers Free.
- Hash PBKDF2 210.000 iterasi lama tetap dapat diverifikasi di localhost; format hash baru dipakai ketika secret ada.

**Batasan keamanan:** Jumlah iterasi 12.000 lebih rendah daripada rekomendasi PBKDF2 untuk sistem tanpa pepper. Kerahasiaan pepper sangat penting, terutama untuk demonstrasi paket gratis. Untuk sistem penjualan yang memproses data pelanggan sungguhan, lakukan audit keamanan sebelum digunakan secara komersial. Kehilangan pepper dapat menyebabkan akun online tidak bisa login; simpan salinannya di tempat aman. Jangan mengganti nilai pepper setelah akun dibuat tanpa rencana migrasi.

## 1. Pasang patch

Tutup terminal yang menjalankan `pnpm start`, jika ada. Salin dengan lokasi persis:

- `lib/local-auth.ts` -> `AutoCars/lib/local-auth.ts` (timpa file lama)
- `lib/v03-api.ts` -> `AutoCars/lib/v03-api.ts` (timpa file lama)
- `scripts/test-cloudflare-auth.cjs` -> `AutoCars/scripts/test-cloudflare-auth.cjs`

Jangan menghapus `.wrangler`, `drizzle`, database D1, atau `.dev.vars`. Buat cadangan dua file `.ts` lama jika diperlukan.

## 2. Jalankan pengujian dan build

Jalankan pada terminal VS Code di folder utama AutoCars:

```powershell
node scripts/test-cloudflare-auth.cjs
pnpm test:v03
pnpm build:cloudflare
```

Jika build gagal `EPERM` pada `dist`, hentikan `pnpm start`/proses Wrangler yang masih aktif. Jangan menghapus `.wrangler` karena di dalamnya ada data localhost.

## 3. Tambahkan satu secret baru di Cloudflare

Buat kunci acak 32 byte (64 karakter heksadesimal):

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Simpan hasilnya di tempat rahasia; **jangan** unggah ke GitHub atau kirim ke chat. Jalankan:

```powershell
pnpm exec wrangler secret put AUTO_PASSWORD_PEPPER --name autocars-web
```

Tempel nilai acak tadi saat diminta; lalu cek nama secret (bukan nilainya):

```powershell
pnpm exec wrangler secret list --name autocars-web
```

Pastikan `AUTO_PASSWORD_PEPPER`, `AUTO_ADMIN_EMAIL`, dan `AUTO_ADMIN_BOOTSTRAP_TOKEN` tercantum. Jika belum ada secret Admin, buat sesuai petunjuk versi sebelumnya. Gunakan email Admin yang sama dengan nilai `AUTO_ADMIN_EMAIL`.

## 4. Deploy source yang sudah diperbaiki

```powershell
pnpm run deploy:cloudflare
```

Setelah muncul pesan sukses, buka **jendela Incognito**:

`https://autocars-web.atman00-autocars.workers.dev/account`

Pilih `Buat akun`, isi nama dan email Admin yang disiapkan, kata sandi minimal 10 karakter berisi huruf dan angka, lalu buka `Aktivasi akun pengelola` untuk memasukkan kode aktivasi Admin (bukan nilai pepper!). Setelah registrasi berhasil, login dan buka `/admin`.

**Data akun localhost tidak otomatis berada dalam D1 online**, tetapi struktur 18 tabel yang sudah dimigrasikan tidak perlu diulang.

## 5. Setelah berhasil, push perubahan kode ke GitHub

Periksa file sebelum commit dan jangan unggah secret:

```powershell
git status --short
git add lib/local-auth.ts lib/v03-api.ts scripts/test-cloudflare-auth.cjs
git commit -m "Fix Cloudflare password hashing for AutoCars v0.4.3"
git push origin main
```

Sistem GitHub auto-deploy baru akan bekerja ketika pengaturan integrasi Cloudflare telah diaktifkan.

## Jika masih muncul error

Jalankan log live di terminal:

```powershell
pnpm exec wrangler tail autocars-web --format pretty
```

Biarkan terminal terbuka, lalu **ulangi sekali** proses registrasi di browser dan perhatikan pesan `AutoCars API unavailable`, `NotSupportedError`, `D1_ERROR`, atau `exceeded CPU time`. Kirim potongan pesan error (hapus informasi pribadi dan token). Jangan mengirim kata sandi atau secret.

*Patch ini diuji secara otomatis secara lokal, belum diverifikasi pada deployment Cloudflare milik pengguna.*
