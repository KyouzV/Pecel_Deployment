# Pecel Deployment v0.1

Prototype PaaS website statis. Dashboard dan API Node.js berjalan bersama. Deploy memakai Cloudflare Pages melalui Wrangler. Bukan untuk layanan publik tanpa autentikasi dan pembatasan tambahan.

## Lokal
Node.js 22+, npm install, npm start, buka http://localhost:3000.

## Cloudflare
Buat project Pages **Direct Upload** terlebih dahulu, dengan nama yang sama dengan input dashboard dan production branch `main`. Gunakan nama unik yang tersedia. Buat API token dengan izin Account > Cloudflare Pages > Edit untuk akun terkait. Atur environment variables di Render (atau terminal lokal):
- CLOUDFLARE_ACCOUNT_ID
- CLOUDFLARE_API_TOKEN
- PECEL_DEMO_KEY (kunci acak untuk demo, jangan commit)

Jangan taruh token di frontend atau GitHub. Dashboard meminta kunci demo; bagikan hanya kepada penguji. Gunakan HTTPS untuk demo online. Kunci ini bukan sistem autentikasi produksi.

## Render
Hubungkan repository, pilih Web Service, Node, build `npm install`, start `npm start`, instance Free. Masukkan environment variables di atas. Render mengatur PORT otomatis.

## Penggunaan
ZIP maksimal 5 MB, index.html di root, file statis saja, maksimal 200 entri dan total ekstraksi 10 MB. Masukkan nama project Pages yang sudah dibuat dan kunci demo, lalu Deploy. URL dihasilkan Cloudflare. Deployment berikutnya dengan nama sama memperbarui project tersebut. Tidak ada database atau riwayat permanen. Project Pages dibuat manual pada versi ini. Gunakan project demo khusus, bukan project produksi.
