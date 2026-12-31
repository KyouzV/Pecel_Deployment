# PECEL Deployment

PECEL adalah dashboard untuk menerbitkan website statis ke **Cloudflare Pages** melalui Cloudflare Worker. PECEL juga menyediakan database JSON bersama per project dan Browser SDK agar website yang sudah di-deploy dapat membaca, menyimpan, serta menyinkronkan data.

> **Catatan penting:** PECEL meng-host website statis. Kode HTML, CSS, dan JavaScript berjalan di browser pengunjung. Untuk data privat, login pengguna, dan hak akses yang terkontrol, aplikasi tetap membutuhkan backend dengan autentikasi sendiri.

## Daftar isi

- [Fitur utama](#fitur-utama)
- [Deploy website](#deploy-website)
- [Database PECEL](#database-pecel)
- [Integrasi Browser SDK](#integrasi-browser-sdk)
- [API database langsung](#api-database-langsung)
- [Keamanan dan batasan](#keamanan-dan-batasan)
- [Setup pengelola PECEL](#setup-pengelola-pecel)
- [Troubleshooting](#troubleshooting)

## Fitur utama

- Membuat project Cloudflare Pages baru dengan mengunggah ZIP.
- Memperbarui website yang sudah ada menggunakan Project Key.
- Menggunakan Demo Key untuk membatasi akses ke fitur deploy.
- Menyediakan satu dokumen JSON persisten untuk setiap project.
- Menyediakan API dan Browser SDK untuk integrasi database.
- Menyinkronkan perubahan data melalui polling berkala.

## Deploy website

### Membuat project baru

1. Siapkan file ZIP website. Pastikan `index.html` berada langsung di root ZIP.
2. Buka dashboard PECEL dan pilih **Buat project baru**.
3. Masukkan nama project, Demo Key, lalu pilih ZIP.
4. Jalankan deploy.
5. Simpan **Project Key** yang ditampilkan dan buka URL website.

Contoh struktur ZIP:

```text
website.zip
├── index.html
├── style.css
└── script.js
```

### Memperbarui website

1. Pilih **Update project**.
2. Masukkan nama project yang sama dan Project Key milik project tersebut.
3. Masukkan Demo Key dan unggah ZIP versi terbaru.
4. Jalankan deploy, lalu buka kembali URL website.

ZIP baru menggantikan isi website sebelumnya; file di dalamnya bukan tambahan otomatis ke versi lama. URL project tetap sama.

### Aturan ZIP dan nama project

- Nama project menggunakan huruf kecil, angka, dan tanda hubung; maksimal 58 karakter.
- Nama project tidak boleh diawali atau diakhiri tanda hubung.
- ZIP maksimal 5 MB, maksimal 200 entri, total hasil ekstraksi maksimal 10 MB, dan setiap file maksimal 5 MB.
- `index.html` wajib berada di root ZIP.
- Format file yang diterima: html, css, js, png, jpg, jpeg, gif, svg, webp, ico, woff, woff2, txt, dan json.
- PHP, backend, database, dan konfigurasi Pages di dalam ZIP tidak dijalankan.
- Website hasil deploy bersifat publik. Jangan memasukkan password, token, atau data rahasia ke dalam file website.

## Database PECEL

Database PECEL adalah **satu dokumen JSON bersama untuk setiap project**. Semua pengunjung yang menggunakan integrasi project yang sama membaca dokumen yang sama.

Database harus diaktifkan oleh pemilik project terlebih dahulu:

1. Buka **Projects → menu roda gigi → Database / API**.
2. Masukkan Demo Key dan Project Key jika diminta.
3. Pilih **Enable / Get API**.
4. Simpan URL API dan Database Admin Key yang ditampilkan.

Pengaktifan database tidak otomatis mengubah website. Kode website harus diintegrasikan menggunakan Browser SDK atau API.

### Cara kerja data

- GET mengambil dokumen dan nomor versinya.
- PUT menyimpan dokumen JSON baru dengan menyertakan nomor versi terakhir.
- Jika versi sudah berubah sejak data dibaca, API mengembalikan HTTP `409`. Aplikasi perlu mengambil data terbaru dan menyelesaikan konflik sebelum mencoba menyimpan lagi.
- Sinkronisasi SDK dilakukan dengan polling. Interval default adalah 15 detik; ini bukan koneksi WebSocket.

Contoh respons awal:

```json
{
  "data": {},
  "version": 0
}
```

## Integrasi Browser SDK

Browser SDK memungkinkan developer memasang integrasi PECEL ke website tanpa menyalin source code SDK ke project mereka dan tanpa mengisi URL API atau Public API Key secara manual pada penggunaan standar.

**URL SDK resmi:**

```text
https://apps.pecel.workers.dev/pecel.js
```

### 1. Tambahkan SDK

Letakkan tag script berikut pada HTML website, biasanya sebelum script aplikasi:

```html
<script src="https://apps.pecel.workers.dev/pecel.js"></script>
```

Pengunjung website akan memuat SDK langsung dari Worker PECEL. Developer tidak perlu mengunduh atau menyalin file `pecel.js` ke repository aplikasinya.

### 2. Inisialisasi dan baca data

Untuk website yang memakai domain bawaan Cloudflare Pages, panggil `Pecel.init()` tanpa argumen:

```html
<script src="https://apps.pecel.workers.dev/pecel.js"></script>
<script>
  const db = Pecel.init();

  async function loadData() {
    try {
      await db.ready();
      const result = await db.get();

      console.log("Data:", result.data);
      console.log("Versi:", result.version);
    } catch (error) {
      console.error("Gagal menghubungkan PECEL:", error);
    }
  }

  loadData();
</script>
```

### 3. Simpan data

Panggil `get()` untuk memperoleh versi terbaru, lalu kirim dokumen dan versi tersebut ke `save()`:

```js
async function saveData(nextData) {
  try {
    const latest = await db.get();
    const result = await db.save(nextData, latest.version);
    console.log("Data tersimpan. Versi baru:", result.version);
    return result;
  } catch (error) {
    if (error.status === 409) {
      console.error("Data berubah. Ambil data terbaru sebelum menyimpan ulang.");
    }
    throw error;
  }
}

// Contoh:
saveData({
  announcements: [],
  tasks: []
});
```

Selalu gunakan versi terbaru. Jangan menyimpan dengan versi lama setelah menerima HTTP 409 karena perubahan pengguna lain mungkin akan tertimpa.

### 4. Dengarkan perubahan data

`watch()` langsung melakukan pembacaan pertama, lalu memeriksa perubahan secara berkala. Fungsi ini mengembalikan fungsi untuk menghentikan polling:

```js
const stopWatching = db.watch((result, error) => {
  if (error) {
    console.error("Gagal mengambil data PECEL:", error);
    return;
  }

  console.log("Data terbaru:", result.data);
});

// Saat tidak diperlukan lagi:
stopWatching();
```

### Referensi Browser SDK

| Method | Kegunaan |
| --- | --- |
| `Pecel.init()` | Membuat koneksi SDK dan memulai auto-discovery. |
| `Pecel.init({ url, apiKey })` | Mengatur endpoint data dan Public API Key secara manual. |
| `db.ready()` | Menunggu konfigurasi siap; resolve menjadi `true`. |
| `db.get()` | Mengambil data dan versinya. |
| `db.save(data, version)` | Menyimpan objek JSON dengan versi terakhir. |
| `db.watch(callback, interval?)` | Memantau data dengan polling; mengembalikan fungsi stop. |

Interval polling default adalah 15.000 ms. Interval minimum yang diterima SDK adalah 5.000 ms. Callback `watch` menerima `(result, error)); saat berhasil, `error` kosong, dan saat gagal, `result` bernilai `null`.

### Cara auto-discovery bekerja

1. SDK membaca hostname website yang sedang dibuka.
2. SDK mengambil nama project dari domain `NAMA-PROJECT.pages.dev`.
3. SDK meminta konfigurasi ke Worker PECEL di `https://apps.pecel.workers.dev`.
4. Worker mengembalikan endpoint database dan Public API Key untuk project tersebut.
5. SDK menggunakan konfigurasi itu untuk membaca dan menyimpan data.

Developer tidak perlu memasukkan Project ID, URL API, atau Public API Key ketika auto-discovery berjalan normal.

**Batasan domain:** auto-discovery saat ini mendukung domain bawaan Cloudflare Pages (`*.pages.dev`). Custom domain belum dapat dipetakan otomatis. Untuk custom domain, gunakan konfigurasi manual:

```js
const db = Pecel.init({
  url: "https://apps.pecel.workers.dev/api/database/NAMA_PROJECT/data",
  apiKey: "PUBLIC_API_KEY_PROJECT"
});
```

Ganti nilai contoh dengan URL data dan Public API Key yang ditampilkan dashboard PECEL. Public API Key boleh digunakan di browser, tetapi siapa pun yang mendapatkannya dapat menulis ulang seluruh dokumen JSON project.

## API database langsung

Aplikasi juga dapat berkomunikasi dengan endpoint database tanpa Browser SDK.

Endpoint data berbentuk:

```text
https://apps.pecel.workers.dev/api/database/NAMA_PROJECT/data
```

### Membaca data

Kirim GET ke endpoint data. Respons berisi `data` dan `version`.

### Menyimpan data

Kirim PUT ke endpoint yang sama dengan header berikut:

```http
Content-Type: application/json
X-Pecel-Key: PUBLIC_API_KEY
```

Atau, dari backend tepercaya saja, gunakan:

```http
Content-Type: application/json
Authorization: Bearer DATABASE_ADMIN_KEY
```

Body request:

```json
{
  "data": {
    "announcements": []
  },
  "version": 0
}
```

Gunakan versi dari GET terbaru. Jika API mengembalikan HTTP 409, ambil data terbaru, gabungkan perubahan yang diperlukan, lalu kirim ulang dengan versi terbaru. Batas ukuran request body adalah 64 KiB.

### Mengintegrasikan aplikasi yang sudah ada dengan AI coding

Developer dapat memberikan source code aplikasi dan instruksi berikut ke AI coding. Jangan menempelkan Admin Key asli ke layanan AI publik atau repository.

```text
Integrasikan aplikasi web saya dengan PECEL Database API.

API URL: [URL_ENDPOINT_DATA_LENGKAP]
Project name: [NAMA_PROJECT]

Gunakan API untuk memuat data bersama saat aplikasi dibuka dan
menyimpan operasi tambah, ubah, serta hapus. Gunakan GET untuk
membaca { "data": {}, "version": 0 } dan PUT untuk menyimpan
{ "data": <objek JSON>, "version": <versi terbaru> }.

Untuk penulisan dari browser, gunakan Public API Key melalui header
X-Pecel-Key. Sadari bahwa key tersebut bersifat publik dan memberi
akses untuk mengganti seluruh dokumen project. Jangan menaruh
Database Admin Key di frontend.

Poll GET setiap 15 detik dan perbarui UI tanpa reload halaman.
Jangan menimpa data lama dengan nilai default. Tangani HTTP 409
dengan mengambil data terbaru dan menyelesaikan konflik sebelum
mencoba menyimpan lagi.

Pertahankan UI dan fitur aplikasi yang sudah ada. Jangan mengarang
endpoint. Jika aplikasi membutuhkan data privat, akun pengguna,
atau hak akses berbeda, jelaskan kebutuhan backend terautentikasi
terpisah. Berikan instruksi pemasangan dan pengujian di dua perangkat.
```

## Keamanan dan batasan

- GET database bersifat publik.
- Public API Key memang dirancang untuk dipakai oleh SDK di browser. Namun, siapa pun yang memilikinya dapat mengganti seluruh dokumen JSON project.
- Database Admin Key adalah rahasia pengelola. Jangan pernah menaruhnya di HTML, JavaScript publik, localStorage, atau repository.
- Untuk data privat, login pengguna, izin per pengguna/kelas, atau penulisan yang terkontrol, gunakan backend terautentikasi terpisah.
- Database menyimpan satu dokumen JSON per project, bukan database SQL bebas.
- Ukuran request body maksimal 64 KiB.
- Sinkronisasi SDK menggunakan polling, bukan WebSocket.
- Menghapus project melalui PECEL juga menghapus dokumen database project tersebut.
- Uji integrasi menggunakan setidaknya dua browser atau perangkat sebelum digunakan.

## Setup pengelola PECEL

Bagian ini ditujukan untuk pemilik/developer yang mengelola Worker PECEL, bukan pengguna yang hanya ingin memasang SDK.

### Kebutuhan

- Node.js 22 atau lebih baru.
- Akun Cloudflare dengan akses ke Workers dan Pages.
- Cloudflare API Token dengan izin yang diperlukan.

### Deploy Worker

```bash
npm install
npx wrangler login
npm run deploy
```

Alternatifnya, hubungkan repository ke Workers Builds. Gunakan perintah build `npm install` dan deploy `npx wrangler deploy`.

### Environment variables dan secrets

Atur melalui **Workers & Pages → Worker → Settings → Variables and Secrets**:

| Nama | Jenis | Keterangan |
| --- | --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | Variable | ID akun Cloudflare. |
| `CLOUDFLARE_API_TOKEN` | Secret | Token dengan izin Account → Cloudflare Pages → Edit. |
| `PECEL_DEMO_KEY` | Secret | Key yang diberikan kepada pengguna dashboard. |
| `PROJECT_SIGNING_KEY` | Secret | Kunci rahasia untuk menghasilkan Project Key. |

Jangan commit secret ke GitHub. Untuk pengembangan lokal, buat file `.dev.vars` yang diabaikan Git dan isi variable di atas, lalu jalankan:

```bash
npm run dev
```

### Mengaktifkan D1 untuk database

1. Di Cloudflare, buka **Storage & Databases → D1 SQL Database**.
2. Buat database, misalnya `pecel-db`.
3. Jalankan isi file `schema.sql` di console D1.
4. Tambahkan binding D1 bernama `DB` ke Worker PECEL. Masukkan konfigurasi berikut ke root `wrangler.jsonc`, gunakan ID database sebenarnya, dan pastikan koma JSONC benar:

```jsonc
"d1_databases": [
  {
    "binding": "DB",
    "database_name": "pecel-db",
    "database_id": "ID_DATABASE_ANDA"
  }
]
```

5. Deploy ulang Worker dan pastikan secret yang sudah ada tetap tersimpan.

## Troubleshooting

| Masalah | Yang perlu diperiksa |
| --- | --- |
| SDK tidak bisa menemukan project | Pastikan website menggunakan domain `*.pages.dev` dan nama project valid. |
| Database belum aktif | Aktifkan database melalui **Projects → Database / API** di dashboard PECEL. |
| Auto-discovery gagal di custom domain | Gunakan `Pecel.init({ url, apiKey })` dengan endpoint dan Public API Key yang benar. |
| HTTP 409 saat menyimpan | Ambil data dan versi terbaru, gabungkan perubahan, lalu coba lagi. |
| Data tidak langsung berubah di perangkat lain | Pastikan `watch()` berjalan atau aplikasi melakukan GET berkala. Polling default SDK adalah 15 detik. |
| Website tidak memuat SDK | Pastikan Worker PECEL sudah di-deploy dan URL script benar. |

## Kunci dan tanggung jawab

| Kunci | Fungsi |
| --- | --- |
| Demo Key | Mengizinkan penggunaan fitur deploy PECEL. |
| Project Key | Membuktikan hak untuk memperbarui project tertentu. |
| Project Signing Key | Secret backend untuk menghasilkan Project Key. |
| Public API Key | Mengizinkan akses tulis publik ke dokumen JSON project melalui API/SDK. |
| Database Admin Key | Kunci rahasia untuk akses admin ke database. |
| Cloudflare API Token | Kredensial backend untuk mengelola Cloudflare Pages. |

Project Key dibuat berdasarkan nama project dan Project Signing Key. Jika signing key diganti, Project Key lama tidak berlaku. Belum ada fitur pemulihan Project Key otomatis.

## Status dan batasan produk

PECEL cocok untuk website statis, demo, tugas, dan aplikasi sederhana yang menggunakan data bersama dan tidak sensitif. Semua project menggunakan akun Cloudflare pengelola dan berbagi kuota sesuai batas layanan Cloudflare.

Belum tersedia akun pengguna bawaan, izin data per pengguna/kelas, WebSocket realtime, riwayat versi, rollback, editor kode, dan pemulihan Project Key otomatis. Jika pembuatan project berhasil tetapi upload gagal, project kosong mungkin tertinggal; periksa dashboard Cloudflare sebelum menghapusnya secara manual.
