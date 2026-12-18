const express = require('express');
const db = require('../db');
const { requireRole } = require('../middleware/auth');
const { hashPassword } = require('../utils/auth');

const ALLOWED_ROLES = ['anggota', 'pustakawan', 'admin'];
const ALLOWED_STATUS = ['aktif', 'nonaktif'];

const router = express.Router();

// GET /api/admin/aturan
router.get('/aturan', requireRole('admin', 'pustakawan'), async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM aturan_perpustakaan WHERE id = 1');
    res.json({ data: rows[0] || null });
  } catch (err) {
    console.error('Error GET /api/admin/aturan:', err);
    res.status(500).json({ error: 'Gagal mengambil aturan perpustakaan.' });
  }
});

// PUT /api/admin/aturan
router.put('/aturan', requireRole('admin'), async (req, res) => {
  try {
    const { maks_pinjam, lama_pinjam_hari, tarif_denda_per_hari, denda_rusak, denda_hilang } = req.body;
    const nilai = [maks_pinjam, lama_pinjam_hari, tarif_denda_per_hari, denda_rusak, denda_hilang].map(Number);
    if (nilai.some((v) => !Number.isInteger(v) || v < 0)) {
      return res.status(400).json({ error: 'Semua nilai aturan harus berupa bilangan bulat yang valid.' });
    }
    const [maksPinjam, lamaPinjam, tarifDenda, dendaRusak, dendaHilang] = nilai;
    if (maksPinjam < 1 || lamaPinjam < 1) {
      return res.status(400).json({ error: 'Maksimal pinjam dan lama pinjam minimal 1.' });
    }
    await db.query(
      `INSERT INTO aturan_perpustakaan (id, maks_pinjam, lama_pinjam_hari, tarif_denda_per_hari, denda_rusak, denda_hilang)
       VALUES (1, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         maks_pinjam = VALUES(maks_pinjam),
         lama_pinjam_hari = VALUES(lama_pinjam_hari),
         tarif_denda_per_hari = VALUES(tarif_denda_per_hari),
         denda_rusak = VALUES(denda_rusak),
         denda_hilang = VALUES(denda_hilang)`,
      [maksPinjam, lamaPinjam, tarifDenda, dendaRusak, dendaHilang]
    );
    res.json({ message: 'Aturan perpustakaan berhasil diperbarui.' });
  } catch (err) {
    console.error('Error PUT /api/admin/aturan:', err);
    res.status(500).json({ error: 'Gagal memperbarui aturan perpustakaan.' });
  }
});

// GET /api/admin/pengguna
router.get('/pengguna', requireRole('admin'), async (req, res) => {
  try {
    const [rows] = await db.query(
      'SELECT id, username, email, nama_lengkap, role, status, created_at FROM pengguna ORDER BY id DESC'
    );
    res.json({ data: rows });
  } catch (err) {
    console.error('Error GET /api/admin/pengguna:', err);
    res.status(500).json({ error: 'Gagal mengambil data pengguna.' });
  }
});

// POST /api/admin/pengguna
router.post('/pengguna', requireRole('admin'), async (req, res) => {
  let conn;
  try {
    const {
      username,
      email,
      password,
      nama_lengkap,
      role = 'pustakawan',
      status = 'aktif',
      no_hp = '',
      alamat = '',
    } = req.body;
    if (!username || !email || !password || !nama_lengkap) {
      return res.status(400).json({ error: 'Semua field wajib diisi.' });
    }
    if (!ALLOWED_ROLES.includes(role)) {
      return res.status(400).json({ error: 'Peran pengguna tidak valid.' });
    }
    if (!ALLOWED_STATUS.includes(status)) {
      return res.status(400).json({ error: 'Status pengguna tidak valid.' });
    }

    const passwordHash = hashPassword(password);
    conn = await db.getConnection();
    await conn.beginTransaction();

    const [result] = await conn.query(
      `INSERT INTO pengguna (username, email, password_hash, nama_lengkap, role, status)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [username.trim(), email.trim(), passwordHash, nama_lengkap.trim(), role, status]
    );

    if (role === 'anggota') {
      const kodeAnggota = `ANG-${String(result.insertId).padStart(4, '0')}`;
      await conn.query(
        `INSERT INTO anggota (pengguna_id, kode_anggota, nama, email, no_hp, alamat, status)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          result.insertId,
          kodeAnggota,
          nama_lengkap.trim(),
          email.trim(),
          String(no_hp || '').trim(),
          String(alamat || '').trim(),
          status,
        ]
      );
    }

    await conn.commit();
    res.status(201).json({ message: 'Pengguna berhasil ditambahkan.' });
  } catch (err) {
    if (conn) await conn.rollback();
    if ((err.code === 'ER_DUP_ENTRY' || err.code === '23505')) {
      return res.status(409).json({ error: 'Username, email, atau kode anggota sudah terdaftar.' });
    }
    console.error('Error POST /api/admin/pengguna:', err);
    res.status(500).json({ error: 'Gagal menambahkan pengguna.' });
  } finally {
    if (conn) conn.release();
  }
});

// PATCH /api/admin/pengguna/:id/status
router.patch('/pengguna/:id/status', requireRole('admin'), async (req, res) => {
  let conn;
  try {
    const { status } = req.body;
    if (!ALLOWED_STATUS.includes(status)) {
      return res.status(400).json({ error: 'Status pengguna tidak valid.' });
    }
    if (Number(req.params.id) === Number(req.user.id) && status !== 'aktif') {
      return res.status(400).json({ error: 'Anda tidak dapat menonaktifkan akun Anda sendiri.' });
    }

    conn = await db.getConnection();
    await conn.beginTransaction();

    const [result] = await conn.query('UPDATE pengguna SET status = ? WHERE id = ?', [status, req.params.id]);
    if (result.affectedRows === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
    }

    await conn.query('UPDATE anggota SET status = ? WHERE pengguna_id = ?', [status, req.params.id]);
    await conn.commit();
    res.json({ message: 'Status pengguna berhasil diperbarui.' });
  } catch (err) {
    if (conn) await conn.rollback();
    console.error('Error PATCH /api/admin/pengguna/:id/status:', err);
    res.status(500).json({ error: 'Gagal mengubah status pengguna.' });
  } finally {
    if (conn) conn.release();
  }
});

module.exports = router;
