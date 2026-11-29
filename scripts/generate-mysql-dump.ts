import fs from 'node:fs';
import path from 'node:path';
import {
  INITIAL_ACTIVITY_LOGS,
  INITIAL_SETTINGS,
  INITIAL_USERS,
  generateMockPibalData,
  generateMockRasonData,
} from '@/src/data/mockData';

function sqlStr(val: string | null | undefined): string {
  if (val === null || val === undefined) return 'NULL';
  const escaped = String(val)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n');
  return `'${escaped}'`;
}

function sqlNum(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return 'NULL';
  return String(val);
}

function sqlJson(val: unknown): string {
  if (val === null || val === undefined) return 'NULL';
  return sqlStr(JSON.stringify(val));
}

function toMysqlDatetime(iso: string): string {
  return iso.replace('T', ' ').replace('Z', '');
}

const schemaPath = path.resolve('database/migrations/001_init_aerologi_mysql.sql');
const outPath = path.resolve('database/bmkg_aerologi_minangkabau.sql');

const schemaRaw = fs
  .readFileSync(schemaPath, 'utf8')
  // Hapus seed station_settings bawaan dari 001 agar diganti dengan seed exact INITIAL_SETTINGS
  .split('-- Seed awal pengaturan stasiun (idempoten)')[0]
  .trim();

const rasonRows = generateMockRasonData();
const pibalRows = generateMockPibalData();

const lines: string[] = [];
lines.push('-- =============================================================================');
lines.push('-- FILE DUMP DATABASE SIAP IMPOR (phpMyAdmin / MySQL Workbench / CLI)');
lines.push('-- Sistem Informasi Monitoring & Data Mining Pengamatan Aerologi');
lines.push('-- Stasiun Meteorologi Kelas II Minangkabau - Padang Pariaman (BMKG)');
lines.push('-- Periode Data Demo: 01 September 2026 s/d 30 November 2026 (UTC)');
lines.push('-- =============================================================================');
lines.push('');
lines.push('CREATE DATABASE IF NOT EXISTS `bmkg_aerologi_minangkabau`');
lines.push('  DEFAULT CHARACTER SET utf8mb4');
lines.push('  COLLATE utf8mb4_unicode_ci;');
lines.push('USE `bmkg_aerologi_minangkabau`;');
lines.push('');
lines.push(schemaRaw);
lines.push('');
lines.push('-- =============================================================================');
lines.push('-- DATA DEMO: AKUN PENGGUNA');
lines.push('-- Catatan: Password pada dump demo masih berupa placeholder pengujian lokal.');
lines.push('-- =============================================================================');
lines.push(
  'INSERT INTO `users` (`id`, `username`, `password_hash`, `nama`, `nip`, `role`, `aktif`, `dibuat_pada`) VALUES'
);
lines.push(
  INITIAL_USERS.map(
    (u) =>
      `(${sqlStr(u.id)}, ${sqlStr(u.username)}, ${sqlStr(u.password ?? '')}, ${sqlStr(u.nama)}, ${sqlStr(u.nip)}, ${sqlStr(u.role)}, ${u.aktif ? 1 : 0}, ${sqlStr(toMysqlDatetime(u.dibuat_pada))})`
  ).join(',\n') +
    '\nON DUPLICATE KEY UPDATE `nama` = VALUES(`nama`), `role` = VALUES(`role`), `aktif` = VALUES(`aktif`);'
);
lines.push('');
lines.push('-- =============================================================================');
lines.push('-- DATA DEMO: PENGATURAN STASIUN & PENANDA TANGAN');
lines.push('-- =============================================================================');
lines.push(
  'INSERT INTO `station_settings` (`id`, `nama_instansi`, `nama_stasiun`, `kode_wmo`, `lokasi`, `alamat_stasiun`, `telepon_fax`, `email_stasiun`, `elevasi_m`, `ambang_iqr`, `default_k`, `petugas_daftar`, `ket_rason_opsi`, `ket_pibal_opsi`, `ttd_rason`, `ttd_pibal`, `ttd_gabungan`) VALUES'
);
lines.push(
  `(1, ${sqlStr(INITIAL_SETTINGS.nama_instansi)}, ${sqlStr(INITIAL_SETTINGS.nama_stasiun)}, ${sqlStr(INITIAL_SETTINGS.kode_wmo)}, ${sqlStr(INITIAL_SETTINGS.lokasi)}, ${sqlStr(INITIAL_SETTINGS.alamat_stasiun)}, ${sqlStr(INITIAL_SETTINGS.telepon_fax)}, ${sqlStr(INITIAL_SETTINGS.email_stasiun)}, ${sqlNum(INITIAL_SETTINGS.elevasi_m)}, ${sqlNum(INITIAL_SETTINGS.ambang_iqr)}, ${sqlNum(INITIAL_SETTINGS.default_k)}, ${sqlJson(INITIAL_SETTINGS.petugas_daftar)}, ${sqlJson(INITIAL_SETTINGS.ket_rason_opsi)}, ${sqlJson(INITIAL_SETTINGS.ket_pibal_opsi)}, ${sqlJson(INITIAL_SETTINGS.ttd_rason)}, ${sqlJson(INITIAL_SETTINGS.ttd_pibal)}, ${sqlJson(INITIAL_SETTINGS.ttd_gabungan)})`
);
lines.push('ON DUPLICATE KEY UPDATE `nama_stasiun` = VALUES(`nama_stasiun`), `ket_rason_opsi` = VALUES(`ket_rason_opsi`), `ket_pibal_opsi` = VALUES(`ket_pibal_opsi`);');
lines.push('');
lines.push('INSERT INTO `mining_workspaces` (`id`) VALUES (1) ON DUPLICATE KEY UPDATE `id` = `id`;');
lines.push('');
lines.push(`-- =============================================================================`);
lines.push(`-- DATA DEMO: PENGAMATAN RASON (${rasonRows.length} baris, 00 & 12 UTC)`);
lines.push(`-- =============================================================================`);
lines.push(
  'INSERT INTO `rason_observations` (`id`, `tanggal`, `jam_utc`, `tab_pab`, `tcd_pcd`, `b_putih`, `trf`, `parasut`, `ket_harian`, `pressure`, `bk`, `bb`, `rh`, `arah_angin`, `kecepatan_angin`, `awan_l`, `awan_m`, `awan_h`, `present_weather`, `frek`, `delta_t`, `delta_rh`, `delta_h`, `ops`, `press_akhir`, `keterangan`, `no_tr`, `foto_no_tr`, `petugas`, `status`, `status_data`, `is_outlier`) VALUES'
);
lines.push(
  rasonRows
    .map(
      (r) =>
        `(${sqlStr(r.id)}, ${sqlStr(r.tanggal)}, ${sqlStr(r.jam_utc)}, ${sqlStr(r.tab_pab)}, ${sqlStr(r.tcd_pcd)}, ${sqlNum(r.b_putih)}, ${sqlNum(r.trf)}, ${sqlNum(r.parasut)}, ${sqlStr(r.ket_harian)}, ${sqlNum(r.pressure)}, ${sqlNum(r.bk)}, ${sqlNum(r.bb)}, ${sqlNum(r.rh)}, ${sqlNum(r.arah_angin)}, ${sqlNum(r.kecepatan_angin)}, ${sqlStr(r.awan_l)}, ${sqlStr(r.awan_m)}, ${sqlStr(r.awan_h)}, ${sqlStr(r.present_weather)}, ${sqlNum(r.frek)}, ${sqlNum(r.delta_t)}, ${sqlNum(r.delta_rh)}, ${sqlNum(r.delta_h)}, ${sqlStr(r.ops)}, ${sqlNum(r.press_akhir)}, ${sqlStr(r.keterangan)}, ${sqlStr(r.no_tr ? r.no_tr : null)}, ${sqlJson(r.foto_no_tr)}, ${sqlStr(r.petugas)}, ${sqlStr(r.status)}, ${sqlStr(r.status_data)}, ${r.is_outlier ? 1 : 0})`
    )
    .join(',\n') + ';'
);
lines.push('');
lines.push(`-- =============================================================================`);
lines.push(`-- DATA DEMO: PENGAMATAN PIBAL (${pibalRows.length} baris, 06 & 18 UTC)`);
lines.push(`-- =============================================================================`);
lines.push(
  'INSERT INTO `pibal_observations` (`id`, `tanggal`, `jam_utc`, `b_merah`, `lampion`, `ops`, `ket_kode`, `bmkg_soft`, `petugas`, `keterangan`, `dokumen_lampiran`, `status`, `status_data`) VALUES'
);
lines.push(
  pibalRows
    .map(
      (p) =>
        `(${sqlStr(p.id)}, ${sqlStr(p.tanggal)}, ${sqlStr(p.jam_utc)}, ${sqlNum(p.b_merah)}, ${sqlNum(p.lampion)}, ${sqlStr(p.ops)}, ${sqlStr(p.ket_kode)}, ${sqlStr(p.bmkg_soft)}, ${sqlStr(p.petugas)}, ${sqlStr(p.keterangan)}, ${sqlJson(p.dokumen_lampiran)}, ${sqlStr(p.status)}, ${sqlStr(p.status_data)})`
    )
    .join(',\n') + ';'
);
lines.push('');
lines.push('-- =============================================================================');
lines.push('-- DATA DEMO: LOG AKTIVITAS');
lines.push('-- =============================================================================');
lines.push(
  'INSERT INTO `activity_logs` (`id`, `waktu_utc`, `pengguna`, `role`, `modul`, `aksi`, `detail`, `status`) VALUES'
);
lines.push(
  INITIAL_ACTIVITY_LOGS.map(
    (l) =>
      `(${sqlStr(l.id)}, ${sqlStr(toMysqlDatetime(l.waktu_utc))}, ${sqlStr(l.pengguna)}, ${sqlStr(l.role)}, ${sqlStr(l.modul)}, ${sqlStr(l.aksi)}, ${sqlStr(l.detail)}, ${sqlStr(l.status)})`
  ).join(',\n') + ';'
);
lines.push('');

fs.writeFileSync(outPath, lines.join('\n'), 'utf8');
console.log(
  `Generated ${outPath}: ${rasonRows.length} RASON rows, ${pibalRows.length} PIBAL rows, ${INITIAL_USERS.length} users.`
);
