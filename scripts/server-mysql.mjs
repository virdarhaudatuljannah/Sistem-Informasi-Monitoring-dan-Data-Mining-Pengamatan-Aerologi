/**
 * Server Produksi Node.js + Express + MySQL
 * Menjalankan backend API (/api/*) sekaligus menyajikan hasil build frontend (dist/).
 *
 * Langkah penggunaan di VS Code / Server Produksi:
 *   1. npm install
 *   2. npm install mysql2
 *   3. node scripts/migrate-mysql.mjs
 *   4. npm run build
 *   5. node scripts/server-mysql.mjs
 */

import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

async function createPool() {
  const mysqlPkg = 'mysql2/promise';
  let mysql;
  try {
    mysql = await import(mysqlPkg);
  } catch {
    console.error('[ERROR] Paket "mysql2" belum terpasang. Jalankan: npm install mysql2');
    process.exit(1);
  }

  const useSsl = String(process.env.MYSQL_SSL || 'false').toLowerCase() === 'true';

  return mysql.createPool({
    host: process.env.MYSQL_HOST || '127.0.0.1',
    port: Number(process.env.MYSQL_PORT || 3306),
    database: process.env.MYSQL_DATABASE || 'bmkg_aerologi_minangkabau',
    user: process.env.MYSQL_USER || 'root',
    password: process.env.MYSQL_PASSWORD || '',
    waitForConnections: true,
    connectionLimit: Number(process.env.MYSQL_CONNECTION_LIMIT || 10),
    timezone: 'Z',
    dateStrings: true,
    ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  });
}

async function startServer() {
  const pool = await createPool();
  const app = express();
  const port = Number(process.env.PORT || 3000);
  const allowedOrigin = process.env.CORS_ORIGIN || '';

  app.use(express.json({ limit: '15mb' }));

  if (allowedOrigin) {
    app.use((req, res, next) => {
      res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
      next();
    });
  }

  // Healthcheck MySQL & server
  app.get('/api/health', async (_req, res) => {
    try {
      await pool.query('SELECT 1 AS ok');
      res.json({ status: 'ok', database: 'connected', timezone: 'UTC' });
    } catch (err) {
      res.status(500).json({ status: 'error', message: err.message });
    }
  });

  // ---------------------------------------------------------------------------
  // RASON API (00 & 12 UTC)
  // ---------------------------------------------------------------------------
  app.get('/api/rason', async (req, res) => {
    try {
      const { month, year } = req.query;
      let sql = 'SELECT * FROM rason_observations';
      const params = [];

      if (month && year) {
        sql += ' WHERE MONTH(tanggal) = ? AND YEAR(tanggal) = ?';
        params.push(Number(month), Number(year));
      }
      sql += ' ORDER BY tanggal ASC, jam_utc ASC';

      const [rows] = await pool.query(sql, params);
      res.json(rows);
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post('/api/rason', async (req, res) => {
    const body = req.body || {};
    if (!['00', '12'].includes(body.jam_utc)) {
      res.status(400).json({ message: 'Jam UTC RASON wajib 00 atau 12.' });
      return;
    }
    if (!body.tanggal || !/^\d{4}-\d{2}-\d{2}$/.test(String(body.tanggal))) {
      res.status(400).json({ message: 'Format tanggal wajib YYYY-MM-DD (UTC).' });
      return;
    }

    try {
      const id = body.id || `rason-${body.tanggal}-${body.jam_utc}`;
      await pool.query(
        `INSERT INTO rason_observations (
          id, tanggal, jam_utc, tab_pab, tcd_pcd, b_putih, trf, parasut, ket_harian,
          pressure, bk, bb, rh, arah_angin, kecepatan_angin, awan_l, awan_m, awan_h,
          present_weather, frek, delta_t, delta_rh, delta_h, ops, press_akhir,
          keterangan, no_tr, foto_no_tr, petugas, status, status_data, is_outlier
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          tab_pab = VALUES(tab_pab), tcd_pcd = VALUES(tcd_pcd),
          b_putih = VALUES(b_putih), trf = VALUES(trf), parasut = VALUES(parasut),
          ket_harian = VALUES(ket_harian), pressure = VALUES(pressure),
          bk = VALUES(bk), bb = VALUES(bb), rh = VALUES(rh),
          arah_angin = VALUES(arah_angin), kecepatan_angin = VALUES(kecepatan_angin),
          awan_l = VALUES(awan_l), awan_m = VALUES(awan_m), awan_h = VALUES(awan_h),
          present_weather = VALUES(present_weather), frek = VALUES(frek),
          delta_t = VALUES(delta_t), delta_rh = VALUES(delta_rh), delta_h = VALUES(delta_h),
          ops = VALUES(ops), press_akhir = VALUES(press_akhir),
          keterangan = VALUES(keterangan), no_tr = VALUES(no_tr),
          foto_no_tr = VALUES(foto_no_tr), petugas = VALUES(petugas),
          status = VALUES(status), status_data = VALUES(status_data),
          is_outlier = VALUES(is_outlier)`,
        [
          id,
          body.tanggal,
          body.jam_utc,
          body.tab_pab ?? '',
          body.tcd_pcd ?? '',
          Number(body.b_putih ?? 0),
          Number(body.trf ?? 0),
          Number(body.parasut ?? 0),
          body.ket_harian ?? '',
          body.pressure ?? null,
          body.bk ?? null,
          body.bb ?? null,
          body.rh ?? null,
          body.arah_angin ?? null,
          body.kecepatan_angin ?? null,
          body.awan_l ?? '',
          body.awan_m ?? '',
          body.awan_h ?? '',
          body.present_weather ?? '',
          body.frek ?? null,
          body.delta_t ?? null,
          body.delta_rh ?? null,
          body.delta_h ?? null,
          body.ops ?? '',
          body.press_akhir ?? null,
          body.keterangan ?? '',
          body.no_tr ? String(body.no_tr).trim() : null,
          body.foto_no_tr ? JSON.stringify(body.foto_no_tr) : null,
          body.petugas ?? '',
          body.status ?? 'Pending',
          body.status_data ?? 'Belum Lengkap',
          body.is_outlier ? 1 : 0,
        ]
      );
      res.status(201).json({ id, saved: true });
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY' && String(err.message).includes('uq_rason_no_tr')) {
        res.status(409).json({ message: 'NO TRANSMITER SUDAH ADA, CEK LAGI.' });
        return;
      }
      res.status(500).json({ message: err.message });
    }
  });

  app.delete('/api/rason/:id', async (req, res) => {
    try {
      await pool.query('DELETE FROM rason_observations WHERE id = ?', [req.params.id]);
      res.json({ deleted: true });
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  });

  // ---------------------------------------------------------------------------
  // PIBAL API (06 & 18 UTC — tanpa parameter dinamis)
  // ---------------------------------------------------------------------------
  app.get('/api/pibal', async (req, res) => {
    try {
      const { month, year } = req.query;
      let sql = 'SELECT * FROM pibal_observations';
      const params = [];

      if (month && year) {
        sql += ' WHERE MONTH(tanggal) = ? AND YEAR(tanggal) = ?';
        params.push(Number(month), Number(year));
      }
      sql += ' ORDER BY tanggal ASC, jam_utc ASC';

      const [rows] = await pool.query(sql, params);
      res.json(rows);
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post('/api/pibal', async (req, res) => {
    const body = req.body || {};
    if (!['06', '18'].includes(body.jam_utc)) {
      res.status(400).json({ message: 'Jam UTC PIBAL wajib 06 atau 18.' });
      return;
    }
    if (!body.tanggal || !/^\d{4}-\d{2}-\d{2}$/.test(String(body.tanggal))) {
      res.status(400).json({ message: 'Format tanggal wajib YYYY-MM-DD (UTC).' });
      return;
    }

    try {
      const id = body.id || `pibal-${body.tanggal}-${body.jam_utc}`;
      await pool.query(
        `INSERT INTO pibal_observations (
          id, tanggal, jam_utc, b_merah, lampion, ops, ket_kode,
          bmkg_soft, petugas, keterangan, dokumen_lampiran, status, status_data
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          b_merah = VALUES(b_merah), lampion = VALUES(lampion),
          ops = VALUES(ops), ket_kode = VALUES(ket_kode),
          bmkg_soft = VALUES(bmkg_soft), petugas = VALUES(petugas),
          keterangan = VALUES(keterangan), dokumen_lampiran = VALUES(dokumen_lampiran),
          status = VALUES(status), status_data = VALUES(status_data)`,
        [
          id,
          body.tanggal,
          body.jam_utc,
          Number(body.b_merah ?? 0),
          Number(body.lampion ?? 0),
          body.ops ?? '',
          body.ket_kode ?? '',
          body.bmkg_soft ?? '',
          body.petugas ?? '',
          body.keterangan ?? '',
          body.dokumen_lampiran ? JSON.stringify(body.dokumen_lampiran) : null,
          body.status ?? 'Pending',
          body.status_data ?? 'Belum Lengkap',
        ]
      );
      res.status(201).json({ id, saved: true });
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  });

  app.delete('/api/pibal/:id', async (req, res) => {
    try {
      await pool.query('DELETE FROM pibal_observations WHERE id = ?', [req.params.id]);
      res.json({ deleted: true });
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  });

  // ---------------------------------------------------------------------------
  // Pengaturan Stasiun & Log Aktivitas
  // ---------------------------------------------------------------------------
  app.get('/api/settings', async (_req, res) => {
    try {
      const [rows] = await pool.query('SELECT * FROM station_settings WHERE id = 1 LIMIT 1');
      res.json(rows[0] ?? null);
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get('/api/activity', async (_req, res) => {
    try {
      const [rows] = await pool.query(
        'SELECT * FROM activity_logs ORDER BY waktu_utc DESC LIMIT 300'
      );
      res.json(rows);
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  });

  // ---------------------------------------------------------------------------
  // Static Frontend (SPA Vite dist/)
  // ---------------------------------------------------------------------------
  if (fs.existsSync(DIST_DIR)) {
    app.use(express.static(DIST_DIR));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => {
      res.status(503).send('Folder dist/ belum dibuat. Jalankan: npm run build');
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`[SERVER] Aplikasi Aerologi BMKG berjalan di http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('[SERVER ERROR]', err.message);
  process.exit(1);
});
