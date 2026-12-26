const express = require('express');
const db = require('../db');
const { requireRole } = require('../middleware/auth');
const { hashPassword } = require('../utils/auth');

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
    await db.query(
      `UPDATE aturan_perpustakaan
       SET maks_pinjam = ?, lama_pinjam_hari = ?, tarif_denda_per_hari = ?, denda_rusak = ?, denda_hilang = ?
       WHERE id = 1`,
      [
        Number(maks_pinjam),
        Number(lama_pinjam_hari),
        Number(tarif_denda_per_hari),
        Number(denda_rusak),
        Number(denda_hilang),
      ]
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
  try {
    const { username, email, password, nama_lengkap, role = 'pustakawan', status = 'aktif' } = req.body;
    if (!username || !email || !password || !nama_lengkap) {
      return res.status(400).json({ error: 'Semua field wajib diisi.' });
    }
    const passwordHash = hashPassword(password);
    await db.query(
      `INSERT INTO pengguna (username, email, password_hash, nama_lengkap, role, status)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [username.trim(), email.trim(), passwordHash, nama_lengkap.trim(), role, status]
    );
    res.status(201).json({ message: 'Pengguna berhasil ditambahkan.' });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Username atau email sudah terdaftar.' });
    }
    console.error('Error POST /api/admin/pengguna:', err);
    res.status(500).json({ error: 'Gagal menambahkan pengguna.' });
  }
});

// PATCH /api/admin/pengguna/:id/status
router.patch('/pengguna/:id/status', requireRole('admin'), async (req, res) => {
  try {
    const { status } = req.body;
    await db.query('UPDATE pengguna SET status = ? WHERE id = ?', [status, req.params.id]);
    res.json({ message: 'Status pengguna berhasil diperbarui.' });
  } catch (err) {
    console.error('Error PATCH /api/admin/pengguna/:id/status:', err);
    res.status(500).json({ error: 'Gagal mengubah status pengguna.' });
  }
});

module.exports = router;
