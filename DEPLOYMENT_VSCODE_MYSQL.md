# Panduan Deployment Lokal (VS Code + Node.js) & Produksi dengan MySQL

Panduan ini disiapkan khusus untuk menjalankan aplikasi **Sistem Informasi Monitoring dan Data Mining Pengamatan Aerologi (BMKG Stasiun Meteorologi Kelas II Minangkabau)** di laptop/PC menggunakan **VS Code + Node.js** serta menghubungkannya ke database **MySQL 8.0+ / MariaDB 10.6+** untuk lingkungan produksi.

---

## 1. File Pendukung yang Sudah Disiapkan

- `.env.example` — templat variabel lingkungan (`PORT`, `TZ=UTC`, `MYSQL_*`, `CORS_ORIGIN`, `SESSION_SECRET`).
- `database/migrations/001_init_aerologi_mysql.sql` — skema MySQL lengkap (`users`, `rason_observations`, `pibal_observations`, `activity_logs`, `station_settings`, `mining_workspaces`).
- `scripts/migrate-mysql.mjs` — skrip Node.js otomatis untuk membuat database dan menjalankan migrasi tabel MySQL.
- `scripts/server-mysql.mjs` — server produksi **Express + MySQL** untuk melayani API (`/api/*`) sekaligus hasil build frontend (`dist/`).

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
   npm install mysql2
   ```
   > `mysql2` dipasang untuk skrip migrasi dan server MySQL lokal/produksi.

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
TZ="UTC"
CORS_ORIGIN="http://localhost:3000"
SESSION_SECRET="isi_dengan_64_karakter_acak_hasil_crypto_randomBytes"

MYSQL_HOST="127.0.0.1"
MYSQL_PORT=3306
MYSQL_DATABASE="bmkg_aerologi_minangkabau"
MYSQL_USER="aerologi_app"
MYSQL_PASSWORD="PasswordKuatAnda!"
MYSQL_CONNECTION_LIMIT=10
MYSQL_SSL="false"
```

> **Penting tentang UTC:** Nilai `TZ="UTC"` dan opsi `timezone: 'Z'` serta `dateStrings: true` pada driver MySQL wajib dipertahankan agar `tanggal` (`YYYY-MM-DD`) dan `jam_utc` (`00`/`12` RASON, `06`/`18` PIBAL) tidak bergeser ke zona waktu lokal (WIB).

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
4. Menampilkan daftar 6 tabel yang berhasil dibuat: `activity_logs`, `mining_workspaces`, `pibal_observations`, `rason_observations`, `station_settings`, `users`.

### Opsi B — Manual via MySQL CLI / MySQL Workbench / phpMyAdmin

```bash
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS bmkg_aerologi_minangkabau CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
mysql -u root -p bmkg_aerologi_minangkabau < database/migrations/001_init_aerologi_mysql.sql
```

Atau buka `database/migrations/001_init_aerologi_mysql.sql` di **MySQL Workbench** / tab **SQL phpMyAdmin**, pilih database `bmkg_aerologi_minangkabau`, lalu klik **Execute**.

---

## 6. Menjalankan Mode Pengembangan vs Produksi

### Mode Pengembangan Frontend (VS Code)
```bash
npm run dev
```
Akses aplikasi di `http://localhost:3000`.

### Mode Produksi (Build + Node.js Express + MySQL)
1. Uji TypeScript & build aset statis ke folder `dist/`:
   ```bash
   npm run lint
   npm run build
   ```
2. Jalankan server produksi Node.js + MySQL:
   ```bash
   node scripts/server-mysql.mjs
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

## 7. Daftar Endpoint & Integrasi Frontend ke MySQL

Pada versi pratinjau browser saat ini, modul `src/services/*` menyimpan data di `localStorage` (`bmkg_aerologi_*`) agar dapat berjalan tanpa server database. Saat memindahkan penuh ke backend MySQL:

1. Gunakan endpoint yang sudah tersedia di `scripts/server-mysql.mjs`:
   - `GET /api/health`
   - `GET /api/rason?month=9&year=2026`, `POST /api/rason`, `DELETE /api/rason/:id` (menjaga keunikan `no_tr` dan pesan `"NO TRANSMITER SUDAH ADA, CEK LAGI."`)
   - `GET /api/pibal?month=9&year=2026`, `POST /api/pibal`, `DELETE /api/pibal/:id`
   - `GET /api/settings`, `GET /api/activity`
2. Arahkan fungsi `list`, `create`, `update`, `remove` di `src/services/rasonService.ts`, `pibalService.ts`, `settingsService.ts`, dan `activityService.ts` untuk memanggil endpoint `/api/*` via `fetch()`.
3. Untuk akun pengguna produksi (`users`), tambahkan autentikasi JWT/session berbasis HTTP-only cookie dan hash password menggunakan `bcrypt` atau `argon2` sebelum menyimpan ke kolom `password_hash`.

---

## 8. Backup & Keamanan Produksi

- **Backup harian MySQL:**
  ```bash
  mysqldump -u aerologi_app -p --single-transaction --routines --triggers bmkg_aerologi_minangkabau > backup_aerologi_$(date +%F).sql
  ```
- **Reverse Proxy (Nginx / HTTPS):** Pasang Nginx di depan `127.0.0.1:3000` dengan sertifikat SSL/TLS (`certbot`) dan atur `MYSQL_SSL="true"` bila database MySQL berada di host terpisah.
- **Jangan pernah** mengunggah `.env` atau dump database ke Git publik.
