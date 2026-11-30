-- =============================================================================
-- Skema Database MySQL 8.0+ / MariaDB 10.6+
-- Sistem Informasi Monitoring & Data Mining Pengamatan Aerologi
-- Stasiun Meteorologi Kelas II Minangkabau - Padang Pariaman (BMKG)
-- Semua tanggal & jam pengamatan disimpan murni dalam UTC (tanpa konversi WIB).
-- =============================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- 1. Tabel Akun Pengguna (RBAC: ADMIN / TEKNISI)
CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) NOT NULL,
  username VARCHAR(64) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  nama VARCHAR(150) NOT NULL,
  nip VARCHAR(40) NOT NULL DEFAULT '',
  role ENUM('ADMIN', 'TEKNISI') NOT NULL DEFAULT 'TEKNISI',
  aktif TINYINT(1) NOT NULL DEFAULT 1,
  dibuat_pada DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash CHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (token_hash),
  KEY idx_auth_sessions_user (user_id),
  KEY idx_auth_sessions_expiration (expires_at),
  CONSTRAINT fk_auth_sessions_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Tabel Pengamatan RASON (Radiosonde) — 00 UTC & 12 UTC
CREATE TABLE IF NOT EXISTS rason_observations (
  id VARCHAR(64) NOT NULL,
  tanggal DATE NOT NULL COMMENT 'Tanggal pengamatan UTC (YYYY-MM-DD)',
  jam_utc ENUM('00', '12') NOT NULL COMMENT 'Slot wajib RASON: 00 atau 12 UTC',

  -- Monitoring Harian
  tab_pab VARCHAR(16) NOT NULL DEFAULT '' COMMENT 'Waktu format jj.mm.dd',
  tcd_pcd VARCHAR(16) NOT NULL DEFAULT '' COMMENT 'Waktu format jj.mm.dd',
  b_putih INT UNSIGNED NOT NULL DEFAULT 0,
  trf INT UNSIGNED NOT NULL DEFAULT 0,
  parasut INT UNSIGNED NOT NULL DEFAULT 0,
  ket_harian VARCHAR(255) NOT NULL DEFAULT '',
  pressure DECIMAL(6,1) NULL COMMENT 'TEKANAN hPa (900.0 - 1100.0)',
  bk DECIMAL(5,1) NULL COMMENT 'Suhu Bola Kering (deg C)',
  bb DECIMAL(5,1) NULL COMMENT 'Suhu Bola Basah (deg C)',
  rh DECIMAL(5,1) NULL COMMENT 'Kelembapan Relatif (%) 0 - 100',
  arah_angin SMALLINT UNSIGNED NULL COMMENT 'Arah angin (0 - 360 derajat)',
  kecepatan_angin DECIMAL(6,1) NULL COMMENT 'Kecepatan angin (knot)',
  awan_l VARCHAR(32) NOT NULL DEFAULT '',
  awan_m VARCHAR(32) NOT NULL DEFAULT '',
  awan_h VARCHAR(32) NOT NULL DEFAULT '',
  present_weather VARCHAR(16) NOT NULL DEFAULT '',

  -- Monitoring Balon RASON
  frek DECIMAL(10,5) NULL COMMENT 'Frekuensi MHz (5 desimal, cth: 403.10024)',
  delta_t DECIMAL(6,2) NULL COMMENT 'Delta T (2 desimal, boleh negatif)',
  delta_rh DECIMAL(6,1) NULL COMMENT 'Delta RH (1 desimal)',
  delta_h DECIMAL(8,1) NULL COMMENT 'Delta H (1 desimal, boleh negatif)',
  ops VARCHAR(32) NOT NULL DEFAULT '' COMMENT 'Ketinggian (ft) atau NIL',
  press_akhir DECIMAL(6,1) NULL COMMENT 'Tekanan akhir (hPa), boleh NULL jika OPS=NIL',
  keterangan VARCHAR(64) NOT NULL DEFAULT '' COMMENT 'Kode KET balon (I.P, M.T, N.S, dll.)',
  no_tr VARCHAR(16) NULL DEFAULT NULL COMMENT '7 digit angka unik transmitter (NULL jika belum diisi)',
  foto_no_tr JSON NULL COMMENT 'Metadata + base64/URL lampiran foto NO TR',
  petugas VARCHAR(150) NOT NULL DEFAULT '' COMMENT 'Format Nama1/Nama2',

  -- Status Aplikasi
  status ENUM('Completed', 'Pending', 'Trouble') NOT NULL DEFAULT 'Pending',
  status_data ENUM('Lengkap', 'Belum Lengkap') NOT NULL DEFAULT 'Belum Lengkap',
  is_outlier TINYINT(1) NOT NULL DEFAULT 0,

  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

  PRIMARY KEY (id),
  UNIQUE KEY uq_rason_slot (tanggal, jam_utc),
  UNIQUE KEY uq_rason_no_tr (no_tr),
  KEY idx_rason_tanggal (tanggal),
  KEY idx_rason_status (status),
  KEY idx_rason_petugas (petugas)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Tabel Pengamatan PIBAL (Pilot Balon) — 06 UTC & 18 UTC (tanpa parameter dinamis)
CREATE TABLE IF NOT EXISTS pibal_observations (
  id VARCHAR(64) NOT NULL,
  tanggal DATE NOT NULL COMMENT 'Tanggal pengamatan UTC (YYYY-MM-DD)',
  jam_utc ENUM('06', '18') NOT NULL COMMENT 'Slot wajib PIBAL: 06 atau 18 UTC',

  -- Fasilitas & Hasil Pengamatan PIBAL
  b_merah INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Jumlah balon merah',
  lampion INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Jumlah lampion',
  ops VARCHAR(32) NOT NULL DEFAULT '' COMMENT 'Ketinggian (ft) atau NIL',
  ket_kode VARCHAR(64) NOT NULL DEFAULT '' COMMENT 'Kode KET dropdown (LIC, RA, BB, MLC, LL)',
  bmkg_soft VARCHAR(16) NOT NULL DEFAULT '' COMMENT 'Waktu BMKG Soft format jj.mm.dd',
  petugas VARCHAR(150) NOT NULL DEFAULT '' COMMENT 'Satu nama petugas',
  keterangan VARCHAR(255) NOT NULL DEFAULT '' COMMENT 'Catatan bebas (opsional)',
  dokumen_lampiran JSON NULL COMMENT 'Lampiran dokumen/foto opsional',

  -- Status Aplikasi
  status ENUM('Completed', 'Pending', 'Trouble') NOT NULL DEFAULT 'Pending',
  status_data ENUM('Lengkap', 'Belum Lengkap') NOT NULL DEFAULT 'Belum Lengkap',

  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

  PRIMARY KEY (id),
  UNIQUE KEY uq_pibal_slot (tanggal, jam_utc),
  KEY idx_pibal_tanggal (tanggal),
  KEY idx_pibal_status (status),
  KEY idx_pibal_petugas (petugas)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Tabel Log Aktivitas Sistem
CREATE TABLE IF NOT EXISTS activity_logs (
  id VARCHAR(64) NOT NULL,
  waktu_utc DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  pengguna VARCHAR(150) NOT NULL,
  role ENUM('ADMIN', 'TEKNISI') NOT NULL,
  modul VARCHAR(64) NOT NULL,
  aksi VARCHAR(64) NOT NULL,
  detail TEXT NOT NULL,
  status ENUM('Success', 'Failed', 'Warning') NOT NULL DEFAULT 'Success',
  PRIMARY KEY (id),
  KEY idx_activity_waktu (waktu_utc),
  KEY idx_activity_modul (modul)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Tabel Pengaturan Stasiun, Opsi Dropdown KET, dan Penanda Tangan Laporan
CREATE TABLE IF NOT EXISTS station_settings (
  id TINYINT UNSIGNED NOT NULL DEFAULT 1,
  nama_instansi VARCHAR(200) NOT NULL,
  nama_stasiun VARCHAR(200) NOT NULL,
  kode_wmo VARCHAR(16) NOT NULL,
  lokasi VARCHAR(200) NOT NULL,
  alamat_stasiun VARCHAR(255) NOT NULL,
  telepon_fax VARCHAR(120) NOT NULL,
  email_stasiun VARCHAR(120) NOT NULL,
  elevasi_m DECIMAL(7,2) NOT NULL DEFAULT 5.00,
  ambang_iqr DECIMAL(4,2) NOT NULL DEFAULT 1.50,
  default_k TINYINT UNSIGNED NOT NULL DEFAULT 3,
  petugas_daftar JSON NOT NULL,
  ket_rason_opsi JSON NOT NULL,
  ket_pibal_opsi JSON NOT NULL,
  ttd_rason JSON NOT NULL,
  ttd_pibal JSON NOT NULL,
  ttd_gabungan JSON NOT NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Tabel Cache Workspace Data Mining (K-Means)
CREATE TABLE IF NOT EXISTS mining_workspaces (
  id TINYINT UNSIGNED NOT NULL DEFAULT 1,
  preprocessing JSON NULL,
  feature_engineering JSON NULL,
  feature_selection JSON NULL,
  clustering JSON NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed awal pengaturan stasiun (idempoten)
INSERT INTO station_settings (
  id, nama_instansi, nama_stasiun, kode_wmo, lokasi, alamat_stasiun,
  telepon_fax, email_stasiun, elevasi_m, ambang_iqr, default_k,
  petugas_daftar, ket_rason_opsi, ket_pibal_opsi,
  ttd_rason, ttd_pibal, ttd_gabungan
) VALUES (
  1,
  'BADAN METEOROLOGI, KLIMATOLOGI, DAN GEOFISIKA',
  'STASIUN METEOROLOGI KELAS II MINANGKABAU PADANG PARIAMAN',
  '96163',
  'Ketaping, Kec. Batang Anai, Kab. Padang Pariaman, Sumatera Barat',
  'Bandar Udara Internasional Minangkabau, Ketaping, Padang Pariaman 25586',
  'Telp. (0751) 482924 / Fax. (0751) 482925',
  'stamet.minangkabau@bmkg.go.id',
  5.00,
  1.50,
  3,
  JSON_ARRAY(),
  JSON_ARRAY('I.P', 'M.T', 'N.S'),
  JSON_ARRAY('LIC', 'RA', 'BB', 'MLC', 'LL'),
  JSON_OBJECT(
    'kiri_jabatan', 'Koordinator Unit Aerologi',
    'kiri_nama', '',
    'kiri_nip', '',
    'kanan_jabatan', 'Kepala Stasiun Meteorologi Kelas II Minangkabau',
    'kanan_nama', '',
    'kanan_nip', ''
  ),
  JSON_OBJECT(
    'kiri_jabatan', 'Petugas Pengamat Aerologi',
    'kiri_nama', '',
    'kiri_nip', '',
    'kanan_jabatan', 'Koordinator Unit Aerologi',
    'kanan_nama', '',
    'kanan_nip', ''
  ),
  JSON_OBJECT(
    'kiri_jabatan', 'Koordinator Unit Aerologi',
    'kiri_nama', '',
    'kiri_nip', '',
    'kanan_jabatan', 'Kepala Stasiun Meteorologi Kelas II Minangkabau',
    'kanan_nama', '',
    'kanan_nip', ''
  )
)
ON DUPLICATE KEY UPDATE id = id;

INSERT INTO mining_workspaces (id) VALUES (1)
ON DUPLICATE KEY UPDATE id = id;
