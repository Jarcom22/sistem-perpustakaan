const express = require('express');
const db = require('../db');
const { hashPassword, verifyPassword, signSession } = require('../utils/auth');

const router = express.Router();

// POST /api/auth/login - Sesuai Sequence Diagram Login
router.post('/login', async (req, res) => {
  try {
    const { identifier, password } = req.body;
    if (!identifier || !password) {
      return res.status(400).json({ error: 'Username/email dan kata sandi wajib diisi.' });
    }

    const [rows] = await db.query(
      'SELECT id, username, email, password_hash, nama_lengkap, role, status FROM pengguna WHERE username = ? OR email = ? LIMIT 1',
      [identifier.trim(), identifier.trim()]
    );

    if (rows.length === 0) {
      return res.status(401).json({ error: 'Username/email atau kata sandi salah.' });
    }

    const user = rows[0];
    if (user.status !== 'aktif') {
      return res.status(403).json({ error: 'Akun Anda sedang nonaktif. Hubungi admin.' });
    }

    if (!verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'Username/email atau kata sandi salah.' });
    }

    const sessionUser = {
      id: user.id,
      username: user.username,
      email: user.email,
      nama_lengkap: user.nama_lengkap,
      role: user.role,
    };

    const token = signSession(sessionUser);
    res.setHeader(
      'Set-Cookie',
      `perpus_session=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=86400`
    );

    res.json({ message: 'Login berhasil.', user: sessionUser });
  } catch (err) {
    console.error('Error POST /api/auth/login:', err);
    res.status(500).json({ error: 'Gagal memproses login.' });
  }
});

// POST /api/auth/register - Daftar akun (Tamu -> Anggota)
router.post('/register', async (req, res) => {
  const conn = await db.getConnection();
  try {
    const { username, email, password, nama_lengkap, no_hp = '', alamat = '' } = req.body;
    if (!username || !email || !password || !nama_lengkap) {
      return res.status(400).json({ error: 'Username, email, kata sandi, dan nama lengkap wajib diisi.' });
    }

    await conn.beginTransaction();
    const passwordHash = hashPassword(password);

    const [userRes] = await conn.query(
      `INSERT INTO pengguna (username, email, password_hash, nama_lengkap, role, status)
       VALUES (?, ?, ?, ?, 'anggota', 'aktif')`,
      [username.trim(), email.trim(), passwordHash, nama_lengkap.trim()]
    );

    const kodeAnggota = `ANG-${String(userRes.insertId).padStart(4, '0')}`;
    await conn.query(
      `INSERT INTO anggota (pengguna_id, kode_anggota, nama, email, no_hp, alamat, status)
       VALUES (?, ?, ?, ?, ?, ?, 'aktif')`,
      [userRes.insertId, kodeAnggota, nama_lengkap.trim(), email.trim(), no_hp.trim(), alamat.trim()]
    );

    await conn.commit();
    res.status(201).json({ message: 'Pendaftaran akun berhasil. Silakan login.' });
  } catch (err) {
    await conn.rollback();
    if ((err.code === 'ER_DUP_ENTRY' || err.code === '23505')) {
      return res.status(409).json({ error: 'Username atau email sudah terdaftar.' });
    }
    console.error('Error POST /api/auth/register:', err);
    res.status(500).json({ error: 'Gagal mendaftarkan akun.' });
  } finally {
    conn.release();
  }
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  res.setHeader('Set-Cookie', 'perpus_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
  res.json({ message: 'Logout berhasil.' });
});

// GET /api/auth/me
router.get('/me', (req, res) => {
  res.json({ user: req.user || null });
});

module.exports = router;
