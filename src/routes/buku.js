const express = require('express');
const db = require('../db');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

// GET /api/buku - Ambil semua buku + filter pencarian & kategori + jumlah eksemplar tersedia
router.get('/', async (req, res) => {
  try {
    const { q = '', kategori = '' } = req.query;
    const conditions = [];
    const params = [];

    if (q.trim()) {
      conditions.push('(b.kode_buku ILIKE ? OR b.judul ILIKE ? OR b.penulis ILIKE ? OR b.penerbit ILIKE ?)');
      const keyword = `%${q.trim()}%`;
      params.push(keyword, keyword, keyword, keyword);
    }

    if (kategori.trim() && kategori !== 'Semua') {
      conditions.push('b.kategori = ?');
      params.push(kategori.trim());
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const [rows] = await db.query(
      `SELECT b.id, b.kode_buku, b.judul, b.penulis, b.penerbit, b.tahun_terbit, b.kategori, b.stok, b.cover_url,
              COUNT(CASE WHEN e.status = 'tersedia' THEN 1 END)::int AS eksemplar_tersedia
       FROM buku b
       LEFT JOIN eksemplar e ON e.buku_id = b.id
       ${whereClause}
       GROUP BY b.id
       ORDER BY b.id DESC`,
      params
    );

    res.json({ data: rows });
  } catch (err) {
    console.error('Error GET /api/buku:', err);
    res.status(500).json({ error: 'Gagal mengambil data buku dari database.' });
  }
});

// GET /api/buku/:id - Ambil detail satu buku
router.get('/:id', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM buku WHERE id = ?', [req.params.id]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Buku tidak ditemukan.' });
    }
    res.json({ data: rows[0] });
  } catch (err) {
    console.error('Error GET /api/buku/:id:', err);
    res.status(500).json({ error: 'Gagal mengambil detail buku.' });
  }
});

// POST /api/buku - Tambah buku baru + buat eksemplar otomatis
router.post('/', requireRole('pustakawan', 'admin'), async (req, res) => {
  const conn = await db.getConnection();
  try {
    const { kode_buku, judul, penulis, penerbit, tahun_terbit, kategori, stok, cover_url = null } = req.body;

    if (!kode_buku || !judul || !penulis || !penerbit || !tahun_terbit || !kategori) {
      return res.status(400).json({ error: 'Semua field wajib diisi.' });
    }

    const jumlahStok = Math.max(0, Number(stok) || 0);
    await conn.beginTransaction();

    const [inserted] = await conn.query(
      `INSERT INTO buku (kode_buku, judul, penulis, penerbit, tahun_terbit, kategori, stok, cover_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
      [
        kode_buku.trim(),
        judul.trim(),
        penulis.trim(),
        penerbit.trim(),
        Number(tahun_terbit),
        kategori.trim(),
        jumlahStok,
        cover_url ? cover_url.trim() : null,
      ]
    );

    for (let i = 1; i <= jumlahStok; i++) {
      const kodeEksemplar = `${kode_buku.trim()}-${String(i).padStart(2, '0')}`;
      await conn.query(
        "INSERT INTO eksemplar (buku_id, kode_eksemplar, status) VALUES (?, ?, 'tersedia') ON CONFLICT (kode_eksemplar) DO NOTHING",
        [inserted[0].id, kodeEksemplar]
      );
    }

    await conn.commit();
    res.status(201).json({ message: 'Buku dan eksemplar berhasil ditambahkan.', data: inserted[0] });
  } catch (err) {
    await conn.rollback();
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Kode buku sudah terdaftar.' });
    }
    console.error('Error POST /api/buku:', err);
    res.status(500).json({ error: 'Gagal menambahkan buku.' });
  } finally {
    conn.release();
  }
});

// PUT /api/buku/:id - Update data buku
router.put('/:id', requireRole('pustakawan', 'admin'), async (req, res) => {
  try {
    const { kode_buku, judul, penulis, penerbit, tahun_terbit, kategori, stok, cover_url = null } = req.body;

    if (!kode_buku || !judul || !penulis || !penerbit || !tahun_terbit || !kategori) {
      return res.status(400).json({ error: 'Semua field wajib diisi.' });
    }

    const [updated] = await db.query(
      `UPDATE buku
       SET kode_buku = ?, judul = ?, penulis = ?, penerbit = ?, tahun_terbit = ?, kategori = ?, stok = ?, cover_url = ?
       WHERE id = ? RETURNING *`,
      [
        kode_buku.trim(),
        judul.trim(),
        penulis.trim(),
        penerbit.trim(),
        Number(tahun_terbit),
        kategori.trim(),
        Number(stok) || 0,
        cover_url ? cover_url.trim() : null,
        req.params.id,
      ]
    );

    if (updated.length === 0) {
      return res.status(404).json({ error: 'Buku tidak ditemukan.' });
    }

    res.json({ message: 'Data buku berhasil diperbarui.', data: updated[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Kode buku sudah digunakan buku lain.' });
    }
    console.error('Error PUT /api/buku/:id:', err);
    res.status(500).json({ error: 'Gagal memperbarui data buku.' });
  }
});

// DELETE /api/buku/:id - Hapus buku
router.delete('/:id', requireRole('pustakawan', 'admin'), async (req, res) => {
  try {
    const [, meta] = await db.query('DELETE FROM buku WHERE id = ?', [req.params.id]);
    if (meta.rowCount === 0) {
      return res.status(404).json({ error: 'Buku tidak ditemukan.' });
    }
    res.json({ message: 'Buku berhasil dihapus.' });
  } catch (err) {
    console.error('Error DELETE /api/buku/:id:', err);
    res.status(500).json({ error: 'Gagal menghapus buku.' });
  }
});

module.exports = router;
