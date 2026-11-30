/**
 * Server Produksi Node.js + Express + MySQL
 * Menjalankan backend API (/api/*) sekaligus menyajikan hasil build frontend (dist/).
 *
 * Langkah penggunaan di VS Code / Server Produksi:
 *   1. npm install
 *   2. npm run migrate:mysql
 *   3. npm run build
 *   4. npm start
 */

import 'dotenv/config';
import express from 'express';
import {
  createHash,
  randomBytes,
  randomUUID,
  scrypt as nodeScrypt,
  timingSafeEqual,
} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const scrypt = promisify(nodeScrypt);
const SESSION_COOKIE = 'bmkg_aerologi_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

function publicUser(row) {
  return {
    id: row.id,
    username: row.username,
    nama: row.nama,
    nip: row.nip,
    role: row.role,
    aktif: Boolean(row.aktif),
    dibuat_pada: row.dibuat_pada,
  };
}

async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const derived = await scrypt(password, salt, 64);
  return `scrypt$${salt}$${Buffer.from(derived).toString('hex')}`;
}

async function verifyPassword(password, storedHash) {
  const [algorithm, salt, expectedHex] = String(storedHash).split('$');
  if (algorithm !== 'scrypt' || !salt || !/^[a-f0-9]{128}$/i.test(expectedHex || '')) {
    return false;
  }
  const derived = Buffer.from(await scrypt(password, salt, 64));
  const expected = Buffer.from(expectedHex, 'hex');
  return timingSafeEqual(derived, expected);
}

async function upgradeLegacyPasswordHashes(pool) {
  const [rows] = await pool.query(
    'SELECT id, password_hash FROM users'
  );
  for (const row of rows) {
    const storedHash = String(row.password_hash || '');
    if (storedHash.startsWith('scrypt$')) continue;
    if (storedHash.includes('$')) {
      throw new Error(
        `Format hash password akun ${row.id} tidak dikenali. Migrasikan format hash sebelum menjalankan server.`
      );
    }

    await pool.execute(
      'UPDATE users SET password_hash = ? WHERE id = ? AND password_hash = ?',
      [await hashPassword(storedHash), row.id, storedHash]
    );
  }
}

function sessionTokenFromRequest(req) {
  const cookieHeader = req.headers.cookie || '';
  const entry = cookieHeader
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  return entry ? entry.slice(SESSION_COOKIE.length + 1) : '';
}

function sessionTokenHash(token) {
  return createHash('sha256').update(token).digest('hex');
}

function setSessionCookie(res, token, secureCookie = false) {
  const secure = secureCookie ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}${secure}`
  );
}

function clearSessionCookie(res, secureCookie = false) {
  const secure = secureCookie ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secure}`
  );
}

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
  await pool.query('SELECT 1');
  await upgradeLegacyPasswordHashes(pool);
  const app = express();
  const developmentApi = process.argv.includes('--dev');
  const secureCookie = !developmentApi && process.env.NODE_ENV !== 'development';
  const port = Number(
    developmentApi
      ? process.env.DEV_API_PORT || 3001
      : process.env.PORT || 3000
  );
  const allowedOrigin = process.env.CORS_ORIGIN || '';

  app.use(express.json({ limit: '15mb' }));

  if (allowedOrigin) {
    app.use((req, res, next) => {
      res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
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

  async function authenticate(req, res, next) {
    const token = sessionTokenFromRequest(req);
    if (!/^[a-f0-9]{64}$/i.test(token)) {
      res.status(401).json({ message: 'Silakan masuk kembali.' });
      return;
    }

    try {
      const [rows] = await pool.execute(
        `SELECT u.id, u.username, u.nama, u.nip, u.role, u.aktif, u.dibuat_pada
         FROM auth_sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP(3)
         LIMIT 1`,
        [sessionTokenHash(token)]
      );
      if (rows.length === 0 || !rows[0].aktif) {
        clearSessionCookie(res, secureCookie);
        res.status(401).json({ message: 'Sesi tidak berlaku. Silakan masuk kembali.' });
        return;
      }
      req.authUser = publicUser(rows[0]);
      req.sessionTokenHash = sessionTokenHash(token);
      next();
    } catch (error) {
      console.error('[AUTH] Gagal memverifikasi sesi:', error.message);
      res.status(500).json({ message: 'Gagal memverifikasi sesi pengguna.' });
    }
  }

  function requireAdmin(req, res, next) {
    if (req.authUser?.role !== 'ADMIN') {
      res.status(403).json({ message: 'Akses hanya untuk Administrator.' });
      return;
    }
    next();
  }

  app.get('/api/auth/bootstrap-status', async (_req, res) => {
    try {
      const [rows] = await pool.query('SELECT COUNT(*) AS user_count FROM users');
      res.json({ setupRequired: Number(rows[0].user_count) === 0 });
    } catch (error) {
      console.error('[AUTH] Gagal memeriksa akun awal:', error.message);
      res.status(500).json({ message: 'Gagal memeriksa status akun.' });
    }
  });

  app.post('/api/auth/bootstrap', async (req, res) => {
    const remoteAddress = req.socket.remoteAddress || '';
    if (
      !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remoteAddress)
    ) {
      res.status(403).json({
        message: 'Administrator pertama hanya dapat disiapkan dari komputer server.',
      });
      return;
    }

    const body = req.body || {};
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    const nama = String(body.nama || '').trim();
    const nip = String(body.nip || '').trim();

    if (username.length < 3 || username.length > 64 || /\s/.test(username)) {
      res.status(400).json({ message: 'Username wajib 3-64 karakter tanpa spasi.' });
      return;
    }
    if (nama.length < 3 || nama.length > 150) {
      res.status(400).json({ message: 'Nama administrator wajib 3-150 karakter.' });
      return;
    }
    if (nip.length > 40) {
      res.status(400).json({ message: 'NIP maksimal 40 karakter.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ message: 'Password wajib 8-128 karakter.' });
      return;
    }

    let connection;
    let lockAcquired = false;
    try {
      connection = await pool.getConnection();
      const [lockRows] = await connection.query(
        'SELECT GET_LOCK(?, 10) AS acquired',
        ['bmkg_aerologi_initial_admin']
      );
      lockAcquired = Number(lockRows[0].acquired) === 1;
      if (!lockAcquired) {
        res.status(503).json({ message: 'Penyiapan administrator sedang berlangsung. Coba lagi.' });
        return;
      }

      const [countRows] = await connection.query(
        'SELECT COUNT(*) AS user_count FROM users'
      );
      if (Number(countRows[0].user_count) > 0) {
        res.status(409).json({ message: 'Administrator pertama sudah dibuat.' });
        return;
      }

      const passwordHash = await hashPassword(password);
      await connection.execute(
        `INSERT INTO users (id, username, password_hash, nama, nip, role, aktif)
         VALUES (?, ?, ?, ?, ?, 'ADMIN', 1)`,
        [randomUUID(), username, passwordHash, nama, nip]
      );
      res.status(201).json({ created: true });
    } catch (error) {
      console.error('[AUTH] Gagal membuat administrator pertama:', error.message);
      res.status(500).json({ message: 'Gagal membuat administrator pertama.' });
    } finally {
      if (connection) {
        if (lockAcquired) {
          await connection.query(
            'SELECT RELEASE_LOCK(?)',
            ['bmkg_aerologi_initial_admin']
          );
        }
        connection.release();
      }
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    if (!username || !password || password.length > 128) {
      res.status(400).json({ message: 'Username atau password tidak sesuai.' });
      return;
    }

    try {
      const [rows] = await pool.execute(
        `SELECT id, username, password_hash, nama, nip, role, aktif, dibuat_pada
         FROM users WHERE username = ? LIMIT 1`,
        [username]
      );
      const matched = rows[0];
      if (!matched || !(await verifyPassword(password, matched.password_hash))) {
        res.status(401).json({ message: 'Username atau password tidak sesuai.' });
        return;
      }
      if (!matched.aktif) {
        res.status(403).json({ message: 'Akun ini sedang dinonaktifkan oleh Administrator.' });
        return;
      }

      const token = randomBytes(32).toString('hex');
      await pool.execute(
        `INSERT INTO auth_sessions (token_hash, user_id, expires_at)
         VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(3), INTERVAL ${SESSION_TTL_SECONDS} SECOND))`,
        [sessionTokenHash(token), matched.id]
      );
      setSessionCookie(res, token, secureCookie);
      res.json({
        user: publicUser(matched),
        login_pada: new Date().toISOString(),
      });
    } catch (error) {
      console.error('[AUTH] Gagal masuk:', error.message);
      res.status(500).json({ message: 'Gagal masuk ke sistem.' });
    }
  });

  app.get('/api/auth/session', authenticate, (req, res) => {
    res.json({
      user: req.authUser,
      login_pada: new Date().toISOString(),
    });
  });

  app.post('/api/auth/logout', async (req, res) => {
    const token = sessionTokenFromRequest(req);
    try {
      if (/^[a-f0-9]{64}$/i.test(token)) {
        await pool.execute(
          'DELETE FROM auth_sessions WHERE token_hash = ?',
          [sessionTokenHash(token)]
        );
      }
      clearSessionCookie(res, secureCookie);
      res.json({ loggedOut: true });
    } catch (error) {
      console.error('[AUTH] Gagal mengakhiri sesi:', error.message);
      res.status(500).json({ message: 'Gagal keluar dari sistem.' });
    }
  });

  app.post('/api/auth/change-password', authenticate, async (req, res) => {
    const oldPassword = String(req.body?.oldPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ message: 'Password baru wajib 8-128 karakter.' });
      return;
    }

    try {
      const [rows] = await pool.execute(
        'SELECT password_hash FROM users WHERE id = ? LIMIT 1',
        [req.authUser.id]
      );
      if (
        rows.length === 0 ||
        !(await verifyPassword(oldPassword, rows[0].password_hash))
      ) {
        res.status(401).json({ message: 'Password lama tidak sesuai.' });
        return;
      }

      const newHash = await hashPassword(newPassword);
      await pool.execute(
        'UPDATE users SET password_hash = ? WHERE id = ?',
        [newHash, req.authUser.id]
      );
      await pool.execute(
        'DELETE FROM auth_sessions WHERE user_id = ?',
        [req.authUser.id]
      );
      const token = randomBytes(32).toString('hex');
      await pool.execute(
        `INSERT INTO auth_sessions (token_hash, user_id, expires_at)
         VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(3), INTERVAL ${SESSION_TTL_SECONDS} SECOND))`,
        [sessionTokenHash(token), req.authUser.id]
      );
      setSessionCookie(res, token, secureCookie);
      res.json({ changed: true });
    } catch (error) {
      console.error('[AUTH] Gagal mengganti password:', error.message);
      res.status(500).json({ message: 'Gagal mengganti password.' });
    }
  });

  app.get('/api/users', authenticate, requireAdmin, async (_req, res) => {
    try {
      const [rows] = await pool.query(
        `SELECT id, username, nama, nip, role, aktif, dibuat_pada
         FROM users ORDER BY nama ASC, username ASC`
      );
      res.json(rows.map(publicUser));
    } catch (error) {
      console.error('[USERS] Gagal membaca akun:', error.message);
      res.status(500).json({ message: 'Gagal membaca daftar pengguna.' });
    }
  });

  app.post('/api/users', authenticate, requireAdmin, async (req, res) => {
    const body = req.body || {};
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    const nama = String(body.nama || '').trim();
    const nip = String(body.nip || '').trim();
    const role = body.role;

    if (username.length < 3 || username.length > 64 || /\s/.test(username)) {
      res.status(400).json({ message: 'Username wajib 3-64 karakter tanpa spasi.' });
      return;
    }
    if (nama.length < 3 || nama.length > 150) {
      res.status(400).json({ message: 'Nama lengkap wajib 3-150 karakter.' });
      return;
    }
    if (nip.length > 40) {
      res.status(400).json({ message: 'NIP maksimal 40 karakter.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ message: 'Password pengguna wajib 8-128 karakter.' });
      return;
    }
    if (!['ADMIN', 'TEKNISI'].includes(role)) {
      res.status(400).json({ message: 'Peran pengguna tidak valid.' });
      return;
    }

    try {
      const passwordHash = await hashPassword(password);
      const id = randomUUID();
      await pool.execute(
        `INSERT INTO users (id, username, password_hash, nama, nip, role, aktif)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, username, passwordHash, nama, nip || '-', role, body.aktif === false ? 0 : 1]
      );
      const [rows] = await pool.execute(
        `SELECT id, username, nama, nip, role, aktif, dibuat_pada
         FROM users WHERE id = ?`,
        [id]
      );
      res.status(201).json(publicUser(rows[0]));
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        res.status(409).json({ message: `Username "${username}" sudah digunakan.` });
        return;
      }
      console.error('[USERS] Gagal membuat akun:', error.message);
      res.status(500).json({ message: 'Gagal membuat akun pengguna.' });
    }
  });

  app.put('/api/users/:id', authenticate, requireAdmin, async (req, res) => {
    const body = req.body || {};
    const updates = [];
    const values = [];
    const addUpdate = (column, value) => {
      updates.push(`${column} = ?`);
      values.push(value);
    };

    if (Object.hasOwn(body, 'username')) {
      const username = String(body.username || '').trim();
      if (username.length < 3 || username.length > 64 || /\s/.test(username)) {
        res.status(400).json({ message: 'Username wajib 3-64 karakter tanpa spasi.' });
        return;
      }
      addUpdate('username', username);
    }
    if (Object.hasOwn(body, 'nama')) {
      const nama = String(body.nama || '').trim();
      if (nama.length < 3 || nama.length > 150) {
        res.status(400).json({ message: 'Nama lengkap wajib 3-150 karakter.' });
        return;
      }
      addUpdate('nama', nama);
    }
    if (Object.hasOwn(body, 'nip')) {
      const nip = String(body.nip || '').trim();
      if (nip.length > 40) {
        res.status(400).json({ message: 'NIP maksimal 40 karakter.' });
        return;
      }
      addUpdate('nip', nip || '-');
    }
    if (Object.hasOwn(body, 'role')) {
      if (!['ADMIN', 'TEKNISI'].includes(body.role)) {
        res.status(400).json({ message: 'Peran pengguna tidak valid.' });
        return;
      }
      addUpdate('role', body.role);
    }
    if (Object.hasOwn(body, 'aktif')) {
      if (![true, false, 0, 1].includes(body.aktif)) {
        res.status(400).json({ message: 'Status akun tidak valid.' });
        return;
      }
      addUpdate('aktif', body.aktif ? 1 : 0);
    }
    if (Object.hasOwn(body, 'password') && body.password) {
      if (req.params.id === req.authUser.id) {
        res.status(400).json({
          message: 'Gunakan menu Pengaturan untuk mengganti password akun sendiri.',
        });
        return;
      }
      const password = String(body.password);
      if (password.length < 8 || password.length > 128) {
        res.status(400).json({ message: 'Password baru wajib 8-128 karakter.' });
        return;
      }
      addUpdate('password_hash', await hashPassword(password));
    }
    if (updates.length === 0) {
      res.status(400).json({ message: 'Tidak ada perubahan akun yang diberikan.' });
      return;
    }

    try {
      const [existingRows] = await pool.execute(
        'SELECT id, role, aktif FROM users WHERE id = ? LIMIT 1',
        [req.params.id]
      );
      const existing = existingRows[0];
      if (!existing) {
        res.status(404).json({ message: 'Pengguna tidak ditemukan.' });
        return;
      }

      const nextRole = Object.hasOwn(body, 'role') ? body.role : existing.role;
      const nextActive = Object.hasOwn(body, 'aktif')
        ? Boolean(body.aktif)
        : Boolean(existing.aktif);
      if (
        req.params.id === req.authUser.id &&
        (nextRole !== 'ADMIN' || !nextActive)
      ) {
        res.status(400).json({ message: 'Tidak dapat menonaktifkan atau menurunkan peran akun sendiri.' });
        return;
      }
      if (
        existing.role === 'ADMIN' &&
        existing.aktif &&
        (nextRole !== 'ADMIN' || !nextActive)
      ) {
        const [adminRows] = await pool.query(
          `SELECT COUNT(*) AS admin_count FROM users
           WHERE role = 'ADMIN' AND aktif = 1`
        );
        if (Number(adminRows[0].admin_count) <= 1) {
          res.status(409).json({ message: 'Sistem harus memiliki minimal satu Administrator aktif.' });
          return;
        }
      }

      values.push(req.params.id);
      await pool.execute(
        `UPDATE users SET ${updates.join(', ')} WHERE id = ?`,
        values
      );
      if (updates.includes('password_hash = ?')) {
        await pool.execute(
          'DELETE FROM auth_sessions WHERE user_id = ?',
          [req.params.id]
        );
      }
      const [rows] = await pool.execute(
        `SELECT id, username, nama, nip, role, aktif, dibuat_pada
         FROM users WHERE id = ?`,
        [req.params.id]
      );
      res.json(publicUser(rows[0]));
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        res.status(409).json({ message: 'Username sudah digunakan.' });
        return;
      }
      console.error('[USERS] Gagal memperbarui akun:', error.message);
      res.status(500).json({ message: 'Gagal memperbarui akun pengguna.' });
    }
  });

  app.delete('/api/users/:id', authenticate, requireAdmin, async (req, res) => {
    if (req.params.id === req.authUser.id) {
      res.status(400).json({ message: 'Tidak dapat menghapus akun yang sedang digunakan.' });
      return;
    }
    try {
      const [rows] = await pool.execute(
        'SELECT id, role, aktif FROM users WHERE id = ? LIMIT 1',
        [req.params.id]
      );
      const target = rows[0];
      if (!target) {
        res.status(404).json({ message: 'Pengguna tidak ditemukan.' });
        return;
      }
      if (target.role === 'ADMIN' && target.aktif) {
        const [adminRows] = await pool.query(
          `SELECT COUNT(*) AS admin_count FROM users
           WHERE role = 'ADMIN' AND aktif = 1`
        );
        if (Number(adminRows[0].admin_count) <= 1) {
          res.status(409).json({ message: 'Sistem harus memiliki minimal satu Administrator aktif.' });
          return;
        }
      }
      await pool.execute('DELETE FROM users WHERE id = ?', [req.params.id]);
      res.json({ deleted: true });
    } catch (error) {
      console.error('[USERS] Gagal menghapus akun:', error.message);
      res.status(500).json({ message: 'Gagal menghapus akun pengguna.' });
    }
  });

  app.use('/api/rason', authenticate);
  app.use('/api/pibal', authenticate);
  app.use('/api/settings', authenticate);
  app.use('/api/activity', authenticate);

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
    console.log(`[SERVER] API Aerologi BMKG berjalan di http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('[SERVER ERROR]', err.message);
  process.exit(1);
});
