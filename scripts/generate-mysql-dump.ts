import fs from 'node:fs';
import path from 'node:path';
import { INITIAL_SETTINGS } from '@/src/data/initialData';

function sqlStr(value: string | null | undefined): string {
  if (value === null || value === undefined) return 'NULL';
  return `'${String(value)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')}'`;
}

function sqlNum(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return 'NULL';
  return String(value);
}

function sqlJson(value: unknown): string {
  return value === null || value === undefined
    ? 'NULL'
    : sqlStr(JSON.stringify(value));
}

const schemaPath = path.resolve('database/migrations/001_init_aerologi_mysql.sql');
const outPath = path.resolve('database/bmkg_aerologi_minangkabau.sql');
const schemaRaw = fs
  .readFileSync(schemaPath, 'utf8')
  .split('-- Seed awal pengaturan stasiun (idempoten)')[0]
  .trim();

const lines = [
  '-- =============================================================================',
  '-- Skema database sistem monitoring dan data mining pengamatan aerologi.',
  '-- Akun dan data pengamatan dibuat melalui aplikasi setelah instalasi.',
  '-- =============================================================================',
  '',
  'CREATE DATABASE IF NOT EXISTS `bmkg_aerologi_minangkabau`',
  '  DEFAULT CHARACTER SET utf8mb4',
  '  COLLATE utf8mb4_unicode_ci;',
  'USE `bmkg_aerologi_minangkabau`;',
  '',
  schemaRaw,
  '',
  '-- Pengaturan awal stasiun.',
  'INSERT INTO `station_settings` (`id`, `nama_instansi`, `nama_stasiun`, `kode_wmo`, `lokasi`, `alamat_stasiun`, `telepon_fax`, `email_stasiun`, `elevasi_m`, `ambang_iqr`, `default_k`, `petugas_daftar`, `ket_rason_opsi`, `ket_pibal_opsi`, `ttd_rason`, `ttd_pibal`, `ttd_gabungan`) VALUES',
  `(1, ${sqlStr(INITIAL_SETTINGS.nama_instansi)}, ${sqlStr(INITIAL_SETTINGS.nama_stasiun)}, ${sqlStr(INITIAL_SETTINGS.kode_wmo)}, ${sqlStr(INITIAL_SETTINGS.lokasi)}, ${sqlStr(INITIAL_SETTINGS.alamat_stasiun)}, ${sqlStr(INITIAL_SETTINGS.telepon_fax)}, ${sqlStr(INITIAL_SETTINGS.email_stasiun)}, ${sqlNum(INITIAL_SETTINGS.elevasi_m)}, ${sqlNum(INITIAL_SETTINGS.ambang_iqr)}, ${sqlNum(INITIAL_SETTINGS.default_k)}, ${sqlJson(INITIAL_SETTINGS.petugas_daftar)}, ${sqlJson(INITIAL_SETTINGS.ket_rason_opsi)}, ${sqlJson(INITIAL_SETTINGS.ket_pibal_opsi)}, ${sqlJson(INITIAL_SETTINGS.ttd_rason)}, ${sqlJson(INITIAL_SETTINGS.ttd_pibal)}, ${sqlJson(INITIAL_SETTINGS.ttd_gabungan)})`,
  'ON DUPLICATE KEY UPDATE `nama_stasiun` = VALUES(`nama_stasiun`), `ket_rason_opsi` = VALUES(`ket_rason_opsi`), `ket_pibal_opsi` = VALUES(`ket_pibal_opsi`);',
  '',
  'INSERT INTO `mining_workspaces` (`id`) VALUES (1) ON DUPLICATE KEY UPDATE `id` = `id`;',
  '',
];

fs.writeFileSync(outPath, lines.join('\n'), 'utf8');
console.log(`Generated ${outPath} with schema and station settings only.`);
