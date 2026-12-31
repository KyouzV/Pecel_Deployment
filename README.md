# Pecel Deployment

Pecel adalah dashboard untuk menerbitkan website statis ke Cloudflare Pages melalui Cloudflare Workers. Cocok untuk demo tugas, presentasi, dan proyek HTML sederhana. Pengguna tidak perlu login ke akun Cloudflare pemilik dashboard.

## Fitur

- Membuat project Pages baru dari ZIP melalui browser.
- Memperbarui project yang sudah ada dengan Project Key yang sesuai.
- Demo Key untuk membatasi akses ke fitur deploy.
- Validasi nama project, ukuran, jenis file, dan struktur ZIP.
- URL utama project (`https://nama-project.pages.dev`) tetap sama saat update.
- Project Key dapat disalin dari hasil deploy.

## Cara menggunakan

### Membuat project
1. Siapkan ZIP dengan `index.html` di root.
2. Pilih **Buat project baru**, masukkan nama yang belum dipakai.
3. Masukkan Demo Key, pilih ZIP, lalu deploy.
4. Simpan Project Key yang ditampilkan. Buka URL hasil deploy.

### Update project
1. Pilih **Update project** dan masukkan nama project yang sama.
2. Masukkan Project Key yang diperoleh saat membuat project dan Demo Key.
3. Upload ZIP versi baru. Isi ZIP menjadi versi website yang baru, bukan tambahan ke versi lama.
4. Deploy lalu refresh URL utama.

## Aturan penggunaan

- Nama project memakai huruf kecil, angka, dan tanda hubung; panjang maksimal 58 karakter, tidak diawali atau diakhiri tanda hubung.
- Nama yang sudah dipakai tidak bisa dibuat ulang lewat mode create. Gunakan mode update hanya jika memiliki Project Key.
- ZIP maksimal 5 MB, maksimal 200 entri, total ekstraksi maksimal 10 MB, dan tiap file maksimal 5 MB.
- `index.html` wajib berada di root ZIP, bukan di dalam folder pembungkus.
- Format yang diterima: html, css, js, png, jpg, jpeg, gif, svg, webp, ico, woff, woff2, txt, json.
- Tidak mendukung PHP, backend, database, atau konfigurasi Pages dalam ZIP. File JavaScript hanya berjalan sebagai kode sisi klien.
- Website hasil deploy bersifat publik. Jangan sertakan password, token, atau data pribadi di file website.
- Demo Key dan Project Key tidak boleh dibagikan sembarangan. Project Key diperlukan untuk update, bukan untuk mengunjungi website.

Contoh struktur ZIP:

```text
website.zip
├── index.html
├── style.css
└── script.js
```

## Fungsi kunci

| Kunci | Fungsi |
| --- | --- |
| Demo Key | Mengizinkan penggunaan endpoint deploy Pecel. |
| Project Key | Memvalidasi hak update untuk nama project tertentu. |
| Project Signing Key | Secret backend untuk menghasilkan Project Key; jangan dibagikan. |
| Cloudflare API Token | Kredensial backend untuk mengakses Pages. |

Project Key dibuat berdasarkan nama project dan signing key. Jika signing key diganti, Project Key lama tidak berlaku. Belum ada fitur pemulihan key otomatis.

## Kelebihan

- Deploy lewat browser tanpa instalasi lokal bagi peserta.
- URL project tetap saat diperbarui.
- Satu akun Cloudflare dapat dipakai untuk beberapa project demo.
- Tidak perlu memberikan API Token Cloudflare kepada peserta.
- Cocok untuk website statis dan presentasi singkat.

## Kekurangan dan batasan

- Hanya website statis; belum mendukung backend atau upload HTML langsung.
- Demo Key bersama bukan sistem akun pengguna. Peserta yang memiliki key dapat membuat project baru.
- Semua project memakai akun Cloudflare yang sama dan berbagi kuota.
- Belum ada riwayat versi, rollback, editor kode, atau pemulihan Project Key otomatis.
- Jika pembuatan project berhasil tetapi upload gagal, project kosong dapat tertinggal. Periksa dashboard Cloudflare sebelum menghapusnya secara manual.
- Batas dan kuota Cloudflare Workers serta Pages tetap berlaku. Untuk penggunaan publik, tambahkan autentikasi, pembatasan penggunaan, dan pemantauan.

## Setup pengelola

Node.js 22+ untuk pengembangan. Jalankan `npm install`, `npx wrangler login`, lalu `npm run deploy`. Alternatif: hubungkan repo ke Workers Builds dengan build `npm install` dan deploy `npx wrangler deploy`.

Di **Workers & Pages → Worker → Settings → Variables and Secrets**:

- `CLOUDFLARE_ACCOUNT_ID`: ID akun Cloudflare, variabel biasa; juga tercantum di `wrangler.jsonc`.
- `CLOUDFLARE_API_TOKEN`: secret token dengan izin Account → Cloudflare Pages → Edit untuk akun terkait.
- `PECEL_DEMO_KEY`: secret acak untuk peserta demo.
- `PROJECT_SIGNING_KEY`: secret acak panjang dan berbeda dari Demo Key.

Jangan commit secret ke GitHub. Untuk pengembangan lokal, buat `.dev.vars` yang diabaikan Git, isi variabel di atas, lalu jalankan `npm run dev`. Gunakan HTTPS untuk demo online.

## Status

Versi 0.2. Pengujian manual telah berhasil untuk upload ZIP, update dengan key benar, dan penolakan key yang salah.

## Database bersama (opsional)

Fitur ini menyediakan satu dokumen JSON per project, bukan database SQL bebas. GET publik, PUT dapat menggunakan Public API Key (untuk aplikasi/demo data bersama) atau Database Admin Key (rahasia pengelola). Batas body 64 KiB. Siapa pun yang memiliki Public API Key dapat mengganti seluruh dokumen project; jangan gunakan untuk data pribadi, nilai, password, atau data kelas privat. Belum ada akun siswa, izin per kelas, atau realtime WebSocket. SDK mendukung polling setiap 15 detik.

### Setup sekali oleh pemilik PECEL
1. Di Cloudflare, buka **Storage & Databases → D1 SQL Database**, buat database (misalnya `pecel-db`).
2. Jalankan isi `schema.sql` di console database D1.
3. Tambahkan binding D1 bernama `DB` ke Worker PECEL. Jika deploy lewat Workers Builds/Wrangler, tambahkan ke `wrangler.jsonc` agar binding tidak hilang saat deploy berikutnya (gunakan ID database yang sebenarnya):
```json
"d1_databases": [
  { "binding": "DB", "database_name": "pecel-db", "database_id": "ID_DATABASE_ANDA" }
]
```
Letakkan properti ini di root konfigurasi JSONC, dengan koma yang benar. Deploy ulang Worker. Jangan memasukkan secret ke repo. Pastikan secret lama tetap tersedia.

### Mengaktifkan project
Di Projects → menu roda gigi → Database / API, masukkan Demo Key dan Project Key, lalu Enable / Get API. Simpan URL dan Database Admin Key. Project lama juga bisa diaktifkan jika key masih dimiliki. Pengaktifan ulang tidak menghapus data. Menghapus project melalui PECEL juga menghapus dokumen database.

### Integrasi Classroom
URL yang ditampilkan adalah endpoint data, misalnya `https://<worker>/api/database/classroom-pecel/data`.
- GET mengembalikan `{"data":{},"version":0}` pada awalnya.
- PUT JSON `{"data":{"classes":[]},"version":0}` dengan header `X-Pecel-Key: <Public API Key>` atau `Authorization: Bearer <Database Admin Key>`, serta `Content-Type: application/json`.
- Gunakan version dari GET terbaru. Jika 409, data sudah berubah; ambil ulang dan gabungkan perubahan sebelum menyimpan.
- Poll GET setiap 15 detik untuk memperbarui tampilan. Simpan struktur kelas/matkul di dalam data.
- Public API Key memang dapat dipasang di browser, tetapi siapa pun yang melihatnya dapat menulis ulang seluruh dokumen JSON project. Admin Key hanya untuk admin tepercaya; jangan tanam di HTML/JS publik atau bagikan ke semua siswa. Untuk aplikasi dengan akun dan izin per kelas, perlu backend autentikasi tambahan. API ini adalah demo data publik, bukan sistem Classroom privat siap pakai.
- Setelah mengubah kode Classroom, ZIP ulang dan gunakan Update website. Perubahan data berikutnya tidak memerlukan deploy ulang.

Fitur membutuhkan D1 yang sudah dikonfigurasi. Kuota dan biaya mengikuti paket Cloudflare. Uji dengan dua browser sebelum dipakai.


---

## Universal integration guide / Panduan integrasi universal

[English](#english) | [Bahasa Indonesia](#bahasa-indonesia)

### English

PECEL provides a shared persistent JSON database per project. All visitors to the same integrated website can read the same data. Synchronization is near real-time through polling (recommended: every 15 seconds), not WebSockets. Deploying a ZIP alone does not connect its code to the database.

1. Create a project in PECEL and save its Project Key.
2. Open **Projects → Database / API**, enter the required keys, and enable the database.
3. Copy the full API URL and Database Admin Key. Keep the key private.
4. Give the following prompt and your source code to your coding assistant. Replace the placeholders locally; do not commit the admin key or put it in public frontend code.
5. Deploy the integrated ZIP. Configure the server-side write service separately if needed; PECEL ZIP hosting is static only. Test in two browsers or devices.

#### Universal AI prompt (English)

```text
Integrate my existing web application with PECEL Database API.
API URL: [FULL_DATA_ENDPOINT]
Project name: [PROJECT_NAME]
Database Admin Key: [ADMIN_KEY_CONFIGURED_AS_SERVER_SECRET]

GET the full API URL to receive {"data": {}, "version": 0}.
PUT to the same URL with Content-Type: application/json and
Authorization: Bearer <Database Admin Key>.
Send {"data": <JSON object>, "version": <latest version>}.
A successful PUT returns {"ok": true, "version": <new version>}.
The maximum request body is 64 KiB.

Load shared data on startup; save create, update and delete operations to
PECEL instead of localStorage. Poll GET every 15 seconds and update the UI
without a full page reload. Do not overwrite existing data with defaults.
Handle network errors and HTTP 409 by fetching the latest data and
resolving conflicts before retrying; never silently overwrite changes.
Preserve the existing UI and functionality. Do not invent endpoints.

Keep the admin key in a server-side environment secret, never in public
HTML/JS, browser storage or a public repository. Use a trusted backend
or serverless write service with authentication and authorization for
writes. If the hosting is static only, explain the required separate
backend and deployment steps; do not pretend frontend secrets are private.
Do not require visitors to enter the API URL or admin key. Provide setup
and deployment instructions and a two-device test.
```

**Important:** GET is public. Do not store private or sensitive information. The admin key permits writes to the whole project document; it is not a user login. A separate authenticated backend is required for controlled multi-user editing. Never paste a real secret into a public AI prompt or repository. A successful write in D1 does not automatically update the UI on other devices unless their app fetches the API.

### Bahasa Indonesia

PECEL menyediakan satu database JSON persisten bersama untuk setiap project. Semua pengunjung website yang sudah terintegrasi dapat membaca data yang sama. Sinkronisasi mendekati real-time melalui polling (disarankan setiap 15 detik), bukan WebSocket. Upload ZIP saja tidak otomatis menghubungkan kode aplikasi ke database.

1. Buat project di PECEL dan simpan Project Key.
2. Buka **Projects → Database / API**, masukkan key yang diminta, lalu aktifkan database.
3. Salin URL API lengkap dan Database Admin Key. Rahasiakan key.
4. Berikan prompt berikut beserta source code ke AI coding. Ganti placeholder secara lokal; jangan commit admin key atau menaruhnya di frontend publik.
5. Deploy ZIP yang sudah terintegrasi. Konfigurasikan layanan backend penulisan secara terpisah bila diperlukan; hosting ZIP PECEL hanya statis. Uji dengan dua browser atau perangkat.

#### Prompt universal AI (Bahasa Indonesia)

```text
Hubungkan aplikasi web saya yang sudah ada ke PECEL Database API.
API URL: [URL_ENDPOINT_DATA_LENGKAP]
Project name: [NAMA_PROJECT]
Database Admin Key: [ADMIN_KEY_DI_SECRET_SERVER]

GET URL API lengkap untuk menerima {"data": {}, "version": 0}.
PUT ke URL yang sama dengan Content-Type: application/json dan
Authorization: Bearer <Database Admin Key>.
Kirim {"data": <objek JSON>, "version": <versi terbaru>}.
PUT berhasil mengembalikan {"ok": true, "version": <versi baru>}.
Ukuran maksimal request body adalah 64 KiB.

Muat data bersama saat aplikasi dibuka. Simpan operasi tambah, ubah,
dan hapus ke PECEL, bukan localStorage. Poll GET setiap 15 detik dan
perbarui tampilan tanpa reload halaman. Jangan timpa data lama dengan
nilai default. Tangani kegagalan jaringan dan HTTP 409 dengan mengambil
data terbaru dan menyelesaikan konflik sebelum mencoba lagi; jangan
menimpa perubahan pengguna lain secara diam-diam. Pertahankan UI dan
fitur yang ada. Jangan mengarang endpoint.

Simpan admin key sebagai secret environment di server, bukan di HTML/JS
publik, penyimpanan browser, atau repository publik. Gunakan backend
atau layanan serverless tepercaya dengan autentikasi dan otorisasi untuk
penulisan. Jika hosting hanya statis, jelaskan kebutuhan backend terpisah
dan langkah deploy; jangan menganggap secret frontend itu rahasia.
Pengunjung tidak perlu memasukkan URL API atau admin key. Berikan
panduan setup, deploy, dan pengujian dengan dua perangkat.
```

**Penting:** GET bersifat publik. Jangan simpan data pribadi atau sensitif. Admin key memberi akses tulis ke seluruh dokumen project, bukan akun login pengguna. Untuk pengeditan banyak pengguna dengan izin terkontrol, diperlukan backend terautentikasi terpisah. Jangan masukkan secret asli ke prompt AI publik atau repository. Data yang berhasil masuk D1 tidak otomatis tampil di perangkat lain jika aplikasi tidak mengambil API.


## PECEL Browser SDK (automatic injection)

PECEL automatically inserts the SDK script into every HTML file in a website ZIP during create and update deployments. Website owners do not need to copy a script URL, add a script tag, or manually configure an API URL, Public API Key, or Project ID.

The injected script is served from the PECEL Worker at `https://apps.pecel.workers.dev/pecel.js`. When the SDK is used, it detects the project name from the deployed `*.pages.dev` hostname and fetches the API URL and Public API Key from PECEL's public configuration endpoint. The database must first be enabled in **Projects → Database / API**.

The SDK API is available as `window.Pecel` after the injected script loads:

```javascript
const db = Pecel.init();
await db.ready();

const current = await db.get();
console.log(current.data, current.version);

const stop = db.watch((result, error) => {
  if (error) return console.error("PECEL sync error:", error);
  console.log("Data terbaru:", result.data);
});

async function saveData(nextData) {
  const latest = await db.get();
  return db.save(nextData, latest.version);
}
```

Available methods: `Pecel.init()`, `db.ready()`, `db.get()`, `db.save(data, version)`, and `db.watch(callback, interval?)`. Polling defaults to 15 seconds. HTTP 409 means the data version changed; fetch the latest data, merge changes, and retry. The SDK does not silently overwrite conflicts.

**Important limitation:** automatic script injection removes the need to edit HTML just to load the SDK. It cannot infer an application's data model or automatically replace its existing `localStorage`, form handlers, or business logic. The application still needs to call the SDK methods where shared data should be read or saved. Arbitrary static websites cannot be made database-backed without integrating those data operations.

**Auto-discovery scope:** currently supports the default Cloudflare Pages hostname (`*.pages.dev`). Custom domains are not mapped automatically. If a project was deployed before automatic injection was added, upload and deploy its ZIP again to receive the injected script.

**Security:** the config endpoint returns only the API URL and Public API Key, never the Admin Key. The Public API Key is a public write capability: anyone who obtains it can replace the entire project JSON document (maximum 64 KiB). Do not use this for private data, passwords, grades, or sensitive information. Use a separate authenticated backend for per-user or per-class permissions. The Admin Key is for trusted administrators only and must never be sent to a public browser.
