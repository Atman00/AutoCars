# AutoCars v0.4.2 — Patch Deploy Cloudflare (Workers + D1 + R2)

Patch ini dipasang pada folder AutoCars yang **sudah berhasil dijalankan di localhost**. Patch hanya mengganti `vite.config.ts`, `package.json`, dan menambah `scripts/build-cloudflare.mjs`. **Tidak** mengganti database, foto lokal, atau `.dev.vars`.

## Resource Cloudflare yang digunakan

- Worker: `autocars-web`
- D1 binding `DB`: `autocars-db`, ID `d1ab4dfb-2c33-4b38-a9af-17276c14407c`
- R2 binding `BUCKET`: `autocars-images` (bucket private)
- GitHub: `Atman00/AutoCars` (branch `main`)

> ID database bukan password, tetapi jangan sebarkan secrets maupun kredensial. Pastikan resource berada dalam akun Cloudflare yang sama dengan login Wrangler.

## Tahap A — Pasang patch (VS Code/PowerShell)

1. **Backup** ketiga file yang akan diganti jika sudah ada perubahan pribadi, terutama `vite.config.ts` dan `package.json`.
2. Salin tiga file dari ZIP ini ke folder AutoCars sesuai path aslinya. Pilih **Replace** untuk `vite.config.ts` dan `package.json`.
3. Pastikan `.dev.vars` tetap diabaikan Git; jangan upload ke GitHub.
4. Jalankan:

```powershell
pnpm install --frozen-lockfile
pnpm test:core
pnpm test:catalog
pnpm test:v03
pnpm test:v04
pnpm build:cloudflare
```

5. Periksa konfigurasi hasil build sebelum upload:

```powershell
node -e "const fs=require('fs');let j=JSON.parse(fs.readFileSync('dist/server/wrangler.json'));console.log(JSON.stringify({name:j.name,d1:j.d1_databases,r2:j.r2_buckets},null,2))"
```

Harus muncul `name: autocars-web`, D1 `autocars-db`, `DB`, ID yang benar, dan R2 `autocars-images`, `BUCKET`. **Jika tidak cocok, jangan deploy**.

## Tahap B — Deployment pertama (manual)

```powershell
pnpm exec wrangler whoami
pnpm run deploy:cloudflare
```

Lihat URL workers.dev yang diberikan Cloudflare. Deployment pertama adalah verifikasi teknis dan **belum berarti aplikasi aman untuk pelanggan sungguhan**.

## Tahap C — Variabel/secret admin di Worker

Jika Worker sudah dibuat, buka Cloudflare Dashboard > Workers & Pages > `autocars-web` > Settings > Variables and Secrets.

- `AUTO_ADMIN_EMAIL`: email yang ingin dipakai untuk **mendaftar Admin baru di database online**; isi sebagai variable atau secret.
- `AUTO_ADMIN_BOOTSTRAP_TOKEN`: kode panjang acak, minimal 32 karakter; simpan sebagai **Secret**, bukan kode di GitHub.
- Jangan membuat `AUTO_AUTH_MODE=trusted_proxy` di produksi.

Contoh membuat token **di laptop sendiri**, lalu paste secara pribadi ke Cloudflare:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Pengaturan Cloudflare setelah deployment dapat memicu publikasi versi Worker yang baru. Jangan kirim token di chat/screenshot.

## Tahap D — Buat admin baru online

Akun lokal di `127.0.0.1:8787` **tidak otomatis ikut ke D1 online**. Buka URL `https://...workers.dev/account`, buat Admin pertama dengan email dan kode bootstrap yang baru. Gunakan **data uji**, jangan informasi pembayaran asli sampai peninjauan keamanan selesai.

## Tahap E — Sambungkan GitHub auto-deploy

1. Commit patch setelah pemeriksaan keamanan file: `git status --short`.
2. Jalankan `git add vite.config.ts package.json scripts/build-cloudflare.mjs` kemudian `git commit -m "Configure Cloudflare production bindings"` dan `git push`.
3. Cloudflare Dashboard > Workers & Pages > `autocars-web` > Settings > Builds > Connect.
4. Pilih GitHub `Atman00/AutoCars`, branch `main`.
5. **Build command**: `pnpm run build:cloudflare`.
6. **Deploy command**: `pnpm run deploy:cloudflare`.
7. **Build environment variable** `PNPM_VERSION=11.25.0` jika builder memakai pnpm yang lebih lama; Node.js >=22.13.
8. Deployment otomatis berjalan pada push berikutnya.

## Penting

- Worker's Free plan membatasi CPU setiap request. AutoCars menggunakan hashing PBKDF2 210.000 iterasi; registrasi/login **mungkin melampaui batas 10ms CPU Free**, dan harus diuji dulu. Jangan mengurangi iterasi hashing hanya untuk mengatasi batas ini.
- Saat membangun production, default build localhost tidak berubah. `pnpm build` + `pnpm start` tetap untuk lokal. Jika `pnpm start` dijalankan sesudah `build:cloudflare` **tanpa build lokal ulang**, ia akan memakai output production dalam emulator, jadi jalankan `pnpm build` dulu sebelum beralih kembali ke mode localhost.
- Jangan jalankan ulang migrasi SQL yang sudah berhasil ke D1 remote. Database D1 kamu terverifikasi memiliki 18 tabel.
- Foto dan akun di localhost tidak disalin otomatis ke server.
- Periksa kebutuhan privasi, kontrol akses, pembatasan permintaan, backup, dan keamanan file sebelum situs dipakai secara publik.
