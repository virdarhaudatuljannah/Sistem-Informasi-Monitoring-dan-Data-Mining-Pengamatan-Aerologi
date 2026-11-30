# Panduan Deployment Lokal (VS Code + Node.js) & Produksi dengan MySQL

Panduan ini disiapkan khusus untuk menjalankan aplikasi **Sistem Informasi Monitoring dan Data Mining Pengamatan Aerologi (BMKG Stasiun Meteorologi Kelas II Minangkabau)** di laptop/PC menggunakan **VS Code + Node.js** serta menghubungkannya ke database **MySQL 8.0+ / MariaDB 10.6+** untuk lingkungan produksi.

---

## 1. File Pendukung yang Sudah Disiapkan

- `.env.example` — templat variabel lingkungan untuk server aplikasi dan MySQL.
- `database/migrations/001_init_aerologi_mysql.sql` — skema MySQL lengkap, termasuk akun `users` dan sesi `auth_sessions`.
- `scripts/migrate-mysql.mjs` — skrip Node.js otomatis untuk membuat database dan menjalankan migrasi tabel MySQL.
- `scripts/server-mysql.mjs` — API **Express + MySQL** dan server produksi untuk hasil build frontend.
- `scripts/dev.mjs` — menjalankan frontend Vite dan API MySQL bersamaan dalam mode pengembangan.

---

## 2. Prasyarat di Laptop / Server

1. **Node.js v20 LTS atau v22 LTS** (cek dengan `node -v` dan `npm -v`).
2. **MySQL 8.0+** (atau MariaDB 10.6+ via XAMPP / Laragon / MySQL Installer / Docker).
3. **Visual Studio Code** (ekstensi disarankan: *ESLint*, *Tailwind CSS IntelliSense*, *MySQL* oleh Weijan Chen atau *Database Client*).

---

## 3. Persiapan Proyek di VS Code

1. Unduh/ekstrak proyek ke folder lokal lalu buka folder tersebut di **VS Code** (`File -> Open Folder...`).
2. Buka Terminal VS Code (`Ctrl + ~`), lalu pasang semua paket:
   ```bash
   npm install
   ```

---

## 4. Konfigurasi Variabel Lingkungan (`.env`)

Salin `.env.example` menjadi `.env`:

- **Linux / macOS / Git Bash:**
  ```bash
  cp .env.example .env
  ```
- **Windows PowerShell:**
  ```powershell
  Copy-Item .env.example .env
  ```

Edit file `.env` sesuai konfigurasi MySQL lokal atau server produksi Anda:

```env
NODE_ENV="production"
PORT=3000
MYSQL_HOST="127.0.0.1"
MYSQL_PORT=3306
MYSQL_DATABASE="bmkg_aerologi_minangkabau"
MYSQL_USER="aerologi_app"
MYSQL_PASSWORD="PasswordKuatAnda!"
MYSQL_CONNECTION_LIMIT=10
MYSQL_SSL="false"
```

Untuk XAMPP lokal, `.env.example` dapat digunakan sebagai awal; sesuaikan `MYSQL_USER` dan `MYSQL_PASSWORD` dengan MySQL di komputer Anda. Jangan pernah mengunggah `.env`.

### Membuat User Khusus MySQL (Direkomendasikan untuk Produksi)

Masuk ke MySQL sebagai `root` lewat Terminal atau MySQL Workbench, lalu jalankan:

```sql
CREATE DATABASE IF NOT EXISTS bmkg_aerologi_minangkabau
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'aerologi_app'@'localhost'
  IDENTIFIED BY 'PasswordKuatAnda!';

GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX
  ON bmkg_aerologi_minangkabau.*
  TO 'aerologi_app'@'localhost';

FLUSH PRIVILEGES;
```

*(Jika sementara memakai akun `root` di laptop, cukup isi `MYSQL_USER="root"` dan `MYSQL_PASSWORD` sesuai MySQL lokal Anda.)*

---

## 5. Migrasi Skema Database MySQL

### Opsi A — Otomatis dengan Skrip Node.js (Disarankan)

```bash
node scripts/migrate-mysql.mjs
```

Skrip ini otomatis:
1. Membaca kredensial `MYSQL_*` dari `.env`.
2. Membuat database `bmkg_aerologi_minangkabau` jika belum ada (`utf8mb4_unicode_ci`).
3. Menjalankan seluruh perintah DDL & seed pengaturan awal dari `database/migrations/001_init_aerologi_mysql.sql`.
4. Menampilkan tabel yang berhasil dibuat, termasuk `users` dan `auth_sessions`.

### Opsi B — Manual via MySQL CLI / MySQL Workbench / phpMyAdmin

```bash
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS bmkg_aerologi_minangkabau CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
mysql -u root -p bmkg_aerologi_minangkabau < database/migrations/001_init_aerologi_mysql.sql
```

Atau buka `database/migrations/001_init_aerologi_mysql.sql` di **MySQL Workbench** / tab **SQL phpMyAdmin**, pilih database `bmkg_aerologi_minangkabau`, lalu klik **Execute**.

---

## 6. Menjalankan Mode Pengembangan vs Produksi

### Mode Pengembangan (VS Code)
Pastikan MySQL aktif, lalu jalankan migrasi satu kali:
```bash
npm run migrate:mysql
```
Setelah itu jalankan API MySQL dan Vite bersama-sama:
```bash
npm run dev
```
Akses aplikasi di `http://localhost:3000`. Jika koneksi MySQL gagal, server API menampilkan error dan proses pengembangan berhenti agar aplikasi tidak diam-diam kembali memakai penyimpanan akun lokal.

### Mode Produksi (Build + Node.js Express + MySQL)
1. Uji TypeScript & build aset statis ke folder `dist/`:
   ```bash
   npm run lint
   npm run build
   ```
2. Jalankan server produksi Node.js + MySQL:
   ```bash
   npm start
   ```
3. Uji koneksi API & database melalui browser atau `curl`:
   ```bash
   curl http://localhost:3000/api/health
   ```
   Respons sukses:
   ```json
   {"status":"ok","database":"connected","timezone":"UTC"}
   ```

### Menjalankan Non-Stop di Server Produksi dengan PM2 (Opsional)
```bash
npm install -g pm2
pm2 start scripts/server-mysql.mjs --name bmkg-aerologi --time
pm2 save
pm2 startup
```

---

## 7. Akun dan Data yang Tersimpan

Akun pengguna sekarang disimpan di MySQL:

- `users` menyimpan identitas, peran, status, dan hash password (`scrypt`); password asli tidak dikirim kembali ke frontend.
- `auth_sessions` menyimpan hash token sesi. Browser menerima token melalui cookie `HttpOnly`, sehingga token tidak disimpan di `localStorage`.
- Endpoint akun: `GET /api/auth/bootstrap-status`, `POST /api/auth/bootstrap`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/session`, `POST /api/auth/change-password`, dan `/api/users` untuk pengelolaan akun oleh Admin.
- Pembuatan Administrator pertama hanya dapat dilakukan dari komputer server dan hanya ketika database belum memiliki akun. Jalankan aplikasi lokal, buka `http://localhost:3000`, lalu buat Admin sekali; akun berikutnya dibuat melalui menu Manajemen Pengguna.

Integrasi permintaan ini memindahkan **akun dan autentikasi** ke MySQL. Data pengamatan, pengaturan stasiun, dan log aplikasi pada modul frontend lainnya masih menggunakan `localStorage`; endpoint MySQL yang tersedia untuk RASON/PIBAL belum menggantikan penyimpanan frontend tersebut.

---

## 8. Backup & Keamanan Produksi

- **Backup harian MySQL:**
  ```bash
  mysqldump -u aerologi_app -p --single-transaction --routines --triggers bmkg_aerologi_minangkabau > backup_aerologi_$(date +%F).sql
  ```
- **Reverse Proxy (Nginx / HTTPS):** Pasang Nginx di depan `127.0.0.1:3000` dengan sertifikat SSL/TLS (`certbot`) dan atur `MYSQL_SSL="true"` bila database MySQL berada di host terpisah.
- **Jangan pernah** mengunggah `.env` atau dump database ke Git publik.
