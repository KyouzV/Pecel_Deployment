# Pecel Deployment v0.2

Dashboard dan API berjalan di Cloudflare Workers; setiap website menjadi project Cloudflare Pages Direct Upload di akun yang sama. File ZIP hanya untuk website statis, bukan PHP atau backend.

## Alur
1. Masukkan Demo Key, nama project baru yang tersedia, dan ZIP.
2. Worker mengekstrak dan memvalidasi ZIP, lalu mengunggah aset melalui Pages API.
3. Simpan Project Key dari hasil. Untuk update, pilih Update project, masukkan nama dan Project Key, Demo Key, lalu upload ZIP baru. URL production tetap sama. Key bukan password pengunjung website. Belum ada editor kode di browser.
4. Website hasil deploy bersifat publik. Satu akun Cloudflare cukup untuk demo.

## Setup
Node.js 22+ untuk pengembangan. Jalankan `npm install`, `npx wrangler login`, lalu `npm run deploy`. Dashboard dan API tersedia pada URL workers.dev yang ditampilkan. Atau hubungkan repo ke Workers Builds dengan build `npm install` dan deploy `npx wrangler deploy`. Konfigurasi Wrangler di root.

Di Workers & Pages > Worker > Settings > Variables and Secrets, tambahkan secret:
- CLOUDFLARE_ACCOUNT_ID: ID akun Cloudflare
- CLOUDFLARE_API_TOKEN: token dengan Account > Cloudflare Pages > Edit untuk akun tersebut
- PECEL_DEMO_KEY: kunci acak untuk peserta demo
- PROJECT_SIGNING_KEY: secret acak panjang dan berbeda dari Demo Key; dipakai untuk membuat Project Key. Jika diganti, key lama tidak berlaku lagi.

Jangan commit secret ke GitHub. Untuk lokal, buat .dev.vars (diabaikan Git), isi variabel di atas, lalu `npm run dev`. Gunakan HTTPS untuk demo online.

## Batasan
ZIP maksimal 5 MB, 200 entri, total hasil ekstraksi 10 MB, tiap file 5 MB. index.html wajib di root. Format: html, css, js, png, jpg, jpeg, gif, svg, webp, ico, woff, woff2, txt, json. Tidak mendukung file konfigurasi Pages atau kode server. Project baru dibuat otomatis; nama yang sudah ada tidak bisa diambil alih lewat mode create. Jika pembuatan project berhasil tetapi upload gagal, project mungkin tertinggal di dashboard Cloudflare; hapus project kosong tersebut secara manual sebelum mencoba lagi. Jangan hapus project yang sudah dipakai.

Kuota dan batas Pages/Workers tetap berlaku. Untuk penggunaan publik, tambahkan autentikasi pengguna, pembatasan penggunaan, dan penyimpanan riwayat. Project Key harus disimpan pemilik; belum ada pemulihan otomatis. Belum diuji live tanpa secret dan akun Cloudflare.
