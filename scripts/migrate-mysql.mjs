/**
 * Script Migrasi Database MySQL untuk Node.js (VS Code / Produksi)
 * Jalankan:
 *   npm install mysql2
 *   node scripts/migrate-mysql.mjs
 */

import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const MIGRATION_FILE = path.join(ROOT_DIR, 'database', 'migrations', '001_init_aerologi_mysql.sql');

function validateDbIdentifier(name) {
  if (!name || !/^[a-zA-Z0-9_]+$/.test(name)) {
    throw new Error(
      `Nama database MYSQL_DATABASE tidak valid ("${name}"). Gunakan hanya huruf, angka, dan garis bawah.`
    );
  }
  return name;
}

function splitSqlStatements(sql) {
  const withoutLineComments = sql
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');

  return withoutLineComments
    .split(/;\s*(?:\r?\n|$)/)
    .map((stmt) => stmt.trim())
    .filter(Boolean);
}

async function runMigration() {
  const mysqlPkg = 'mysql2/promise';
  let mysql;
  try {
    mysql = await import(mysqlPkg);
  } catch {
    console.error('[ERROR] Paket "mysql2" belum terpasang.');
    console.error('Jalankan terlebih dahulu: npm install mysql2');
    process.exit(1);
  }

  const host = process.env.MYSQL_HOST || '127.0.0.1';
  const port = Number(process.env.MYSQL_PORT || 3306);
  const user = process.env.MYSQL_USER || 'root';
  const password = process.env.MYSQL_PASSWORD || '';
  const database = validateDbIdentifier(
    process.env.MYSQL_DATABASE || 'bmkg_aerologi_minangkabau'
  );
  const useSsl = String(process.env.MYSQL_SSL || 'false').toLowerCase() === 'true';

  console.log(`[MIGRATE] Menghubungkan ke MySQL ${host}:${port} sebagai "${user}"...`);

  const connection = await mysql.createConnection({
    host,
    port,
    user,
    password,
    timezone: 'Z',
    ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  });

  try {
    await connection.query(
      `CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await connection.query(`USE \`${database}\``);
    console.log(`[MIGRATE] Database "${database}" siap.`);

    const sqlRaw = await fs.readFile(MIGRATION_FILE, 'utf8');
    const statements = splitSqlStatements(sqlRaw);

    for (let i = 0; i < statements.length; i += 1) {
      await connection.query(statements[i]);
    }

    const [tables] = await connection.query('SHOW TABLES');
    console.log(`[MIGRATE] Berhasil menjalankan ${statements.length} perintah SQL.`);
    console.log(
      '[MIGRATE] Daftar tabel aktif:',
      tables.map((row) => Object.values(row)[0]).join(', ')
    );
  } finally {
    await connection.end();
  }
}

runMigration().catch((err) => {
  console.error('[MIGRATE FAILED]', err.message);
  process.exit(1);
});
