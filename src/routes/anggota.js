const express = require('express');
const db = require('../db');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

// GET /api/anggota - Daftar anggota (mendukung pencarian ?q=)
router.get('/', requireRole('pustakawan', 'admin'), async (req, res) => {
  try {
    const { q = '' } = req.query;
    const params = [];
    let where = '';
    if (q.trim()) {
      where = 'WHERE kode_anggota LIKE ? OR nama LIKE ? OR email LIKE ?';
      const kw = `%${q.trim()}%`;
      params.push(kw, kw, kw);
    }
    const [rows] = await db.query(
      `SELECT id, pengguna_id, kode_anggota, nama, email, no_hp, alamat, status, created_at
       FROM anggota ${where} ORDER BY id DESC`,
      params
    );
    res.json({ data: rows });
  } catch (err) {
    console.error('Error GET /api/anggota:', err);
    res.status(500).json({ error: 'Gagal mengambil data anggota.' });
  }
});

// POST /api/anggota - Tambah anggota baru
router.post('/', requireRole('pustakawan', 'admin'), async (req, res) => {
  try {
    const { kode_anggota, nama, email, no_hp = '', alamat = '', status = 'aktif' } = req.body;
    if (!kode_anggota || !nama || !email) {
      return res.status(400).json({ error: 'Kode anggota, nama, dan email wajib diisi.' });
    }
    if (!['aktif', 'nonaktif'].includes(status)) {
      return res.status(400).json({ error: 'Status anggota tidak valid.' });
    }
    const [result] = await db.query(
      `INSERT INTO anggota (kode_anggota, nama, email, no_hp, alamat, status)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [kode_anggota.trim(), nama.trim(), email.trim(), no_hp.trim(), alamat.trim(), status]
    );
    const [rows] = await db.query('SELECT * FROM anggota WHERE id = ?', [result.insertId]);
    res.status(201).json({ message: 'Anggota berhasil ditambahkan.', data: rows[0] });
  } catch (err) {
    if ((err.code === 'ER_DUP_ENTRY' || err.code === '23505')) {
      return res.status(409).json({ error: 'Kode anggota sudah terdaftar.' });
    }
    console.error('Error POST /api/anggota:', err);
    res.status(500).json({ error: 'Gagal menambahkan anggota.' });
  }
});

// PUT /api/anggota/:id - Update anggota
router.put('/:id', requireRole('pustakawan', 'admin'), async (req, res) => {
  try {
    const { kode_anggota, nama, email, no_hp = '', alamat = '', status = 'aktif' } = req.body;
    if (!kode_anggota || !nama || !email) {
      return res.status(400).json({ error: 'Kode anggota, nama, dan email wajib diisi.' });
    }
    if (!['aktif', 'nonaktif'].includes(status)) {
      return res.status(400).json({ error: 'Status anggota tidak valid.' });
    }
    const [result] = await db.query(
      `UPDATE anggota SET kode_anggota = ?, nama = ?, email = ?, no_hp = ?, alamat = ?, status = ?
       WHERE id = ?`,
      [kode_anggota.trim(), nama.trim(), email.trim(), no_hp.trim(), alamat.trim(), status, req.params.id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Anggota tidak ditemukan.' });
    }
    const [rows] = await db.query('SELECT * FROM anggota WHERE id = ?', [req.params.id]);
    res.json({ message: 'Data anggota berhasil diperbarui.', data: rows[0] });
  } catch (err) {
    if ((err.code === 'ER_DUP_ENTRY' || err.code === '23505')) {
      return res.status(409).json({ error: 'Kode anggota sudah digunakan.' });
    }
    console.error('Error PUT /api/anggota/:id:', err);
    res.status(500).json({ error: 'Gagal memperbarui anggota.' });
  }
});

// DELETE /api/anggota/:id
router.delete('/:id', requireRole('pustakawan', 'admin'), async (req, res) => {
  try {
    const [result] = await db.query('DELETE FROM anggota WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Anggota tidak ditemukan.' });
    }
    res.json({ message: 'Anggota berhasil dihapus.' });
  } catch (err) {
    console.error('Error DELETE /api/anggota/:id:', err);
    res.status(500).json({ error: 'Anggota tidak dapat dihapus karena memiliki riwayat transaksi.' });
  }
});

module.exports = router;
