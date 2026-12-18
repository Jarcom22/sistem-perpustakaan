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
      conditions.push('(b.kode_buku LIKE ? OR b.judul LIKE ? OR b.penulis LIKE ? OR b.penerbit LIKE ?)');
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
              COUNT(CASE WHEN e.status = 'tersedia' THEN 1 END) AS eksemplar_tersedia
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

    const kodeBaru = String(kode_buku).trim();
    const judulBaru = String(judul).trim();
    const penulisBaru = String(penulis).trim();
    const penerbitBaru = String(penerbit).trim();
    const kategoriBaru = String(kategori).trim();
    const tahunBaru = Number(tahun_terbit);
    const jumlahStok = Number(stok);

    if (!kodeBaru || !judulBaru || !penulisBaru || !penerbitBaru || !kategoriBaru) {
      return res.status(400).json({ error: 'Semua field wajib diisi.' });
    }
    if (kodeBaru.length > 20) {
      return res.status(400).json({ error: 'Kode buku maksimal 20 karakter.' });
    }
    if (!Number.isInteger(tahunBaru) || tahunBaru < 1000 || tahunBaru > 2100) {
      return res.status(400).json({ error: 'Tahun terbit harus berupa bilangan bulat antara 1000 dan 2100.' });
    }
    if (!Number.isInteger(jumlahStok) || jumlahStok < 0) {
      return res.status(400).json({ error: 'Stok harus berupa bilangan bulat 0 atau lebih.' });
    }

    await conn.beginTransaction();

    const [result] = await conn.query(
      `INSERT INTO buku (kode_buku, judul, penulis, penerbit, tahun_terbit, kategori, stok, cover_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        kodeBaru,
        judulBaru,
        penulisBaru,
        penerbitBaru,
        tahunBaru,
        kategoriBaru,
        jumlahStok,
        cover_url ? String(cover_url).trim() : null,
      ]
    );

    for (let i = 1; i <= jumlahStok; i++) {
      const kodeEksemplar = `${kodeBaru}-${String(i).padStart(2, '0')}`;
      await conn.query(
        "INSERT IGNORE INTO eksemplar (buku_id, kode_eksemplar, status) VALUES (?, ?, 'tersedia')",
        [result.insertId, kodeEksemplar]
      );
    }

    await conn.commit();
    const [inserted] = await db.query('SELECT * FROM buku WHERE id = ?', [result.insertId]);
    res.status(201).json({ message: 'Buku dan eksemplar berhasil ditambahkan.', data: inserted[0] });
  } catch (err) {
    await conn.rollback();
    if ((err.code === 'ER_DUP_ENTRY' || err.code === '23505')) {
      return res.status(409).json({ error: 'Kode buku sudah terdaftar.' });
    }
    console.error('Error POST /api/buku:', err);
    res.status(500).json({ error: 'Gagal menambahkan buku.' });
  } finally {
    conn.release();
  }
});

// PUT /api/buku/:id - Update data buku + sinkronkan eksemplar
router.put('/:id', requireRole('pustakawan', 'admin'), async (req, res) => {
  const conn = await db.getConnection();
  try {
    const { kode_buku, judul, penulis, penerbit, tahun_terbit, kategori, stok, cover_url = null } = req.body;

    if (!kode_buku || !judul || !penulis || !penerbit || !tahun_terbit || !kategori) {
      return res.status(400).json({ error: 'Semua field wajib diisi.' });
    }

    const kodeBaru = String(kode_buku).trim();
    const judulBaru = String(judul).trim();
    const penulisBaru = String(penulis).trim();
    const penerbitBaru = String(penerbit).trim();
    const kategoriBaru = String(kategori).trim();
    const tahunBaru = Number(tahun_terbit);
    const stokBaru = Number(stok);
    if (!kodeBaru || !judulBaru || !penulisBaru || !penerbitBaru || !kategoriBaru) {
      return res.status(400).json({ error: 'Semua field wajib diisi.' });
    }
    if (kodeBaru.length > 20) {
      return res.status(400).json({ error: 'Kode buku wajib diisi (maksimal 20 karakter).' });
    }
    if (!Number.isInteger(tahunBaru) || tahunBaru < 1000 || tahunBaru > 2100) {
      return res.status(400).json({ error: 'Tahun terbit harus berupa bilangan bulat antara 1000 dan 2100.' });
    }
    if (!Number.isInteger(stokBaru) || stokBaru < 0) {
      return res.status(400).json({ error: 'Stok harus berupa bilangan bulat 0 atau lebih.' });
    }

    await conn.beginTransaction();

    const [bookRows] = await conn.query('SELECT * FROM buku WHERE id = ? FOR UPDATE', [req.params.id]);
    if (bookRows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Buku tidak ditemukan.' });
    }
    const [eksRows] = await conn.query(
      'SELECT * FROM eksemplar WHERE buku_id = ? ORDER BY id FOR UPDATE',
      [req.params.id]
    );

    let sisaEks = eksRows;

    if (stokBaru < eksRows.length) {
      const perluHapus = eksRows.length - stokBaru;
      const bisaDihapus = eksRows.filter((e) => e.status === 'tersedia');
      if (bisaDihapus.length < perluHapus) {
        await conn.rollback();
        return res.status(400).json({
          error: `Stok tidak dapat dikurangi menjadi ${stokBaru} karena hanya ${bisaDihapus.length} eksemplar yang berstatus tersedia (sisanya sedang dipinjam/rusak/hilang).`,
        });
      }
      const idsHapus = bisaDihapus.slice(-perluHapus).map((e) => e.id);
      await conn.query('DELETE FROM eksemplar WHERE id IN (?)', [idsHapus]);
      sisaEks = eksRows.filter((e) => !idsHapus.includes(e.id));
    }

    // Renumber eksemplar yang tersisa agar selalu berurutan dan mengikuti kode buku
    for (const e of sisaEks) {
      await conn.query('UPDATE eksemplar SET kode_eksemplar = ? WHERE id = ?', [
        `TMP-${e.id}-${Date.now().toString(36)}`,
        e.id,
      ]);
    }
    for (let i = 0; i < sisaEks.length; i++) {
      await conn.query('UPDATE eksemplar SET kode_eksemplar = ? WHERE id = ?', [
        `${kodeBaru}-${String(i + 1).padStart(2, '0')}`,
        sisaEks[i].id,
      ]);
    }

    for (let i = sisaEks.length; i < stokBaru; i++) {
      const kodeEksemplar = `${kodeBaru}-${String(i + 1).padStart(2, '0')}`;
      await conn.query(
        "INSERT INTO eksemplar (buku_id, kode_eksemplar, status) VALUES (?, ?, 'tersedia')",
        [req.params.id, kodeEksemplar]
      );
    }

    await conn.query(
      `UPDATE buku
       SET kode_buku = ?, judul = ?, penulis = ?, penerbit = ?, tahun_terbit = ?, kategori = ?, stok = ?, cover_url = ?
       WHERE id = ?`,
      [
        kodeBaru,
        judulBaru,
        penulisBaru,
        penerbitBaru,
        tahunBaru,
        kategoriBaru,
        stokBaru,
        cover_url ? String(cover_url).trim() : null,
        req.params.id,
      ]
    );

    await conn.commit();
    const [updated] = await db.query('SELECT * FROM buku WHERE id = ?', [req.params.id]);
    res.json({ message: 'Data buku berhasil diperbarui.', data: updated[0] });
  } catch (err) {
    await conn.rollback();
    if ((err.code === 'ER_DUP_ENTRY' || err.code === '23505')) {
      return res.status(409).json({ error: 'Kode buku sudah digunakan buku lain.' });
    }
    console.error('Error PUT /api/buku/:id:', err);
    res.status(500).json({ error: 'Gagal memperbarui data buku.' });
  } finally {
    conn.release();
  }
});

// DELETE /api/buku/:id - Hapus buku
router.delete('/:id', requireRole('pustakawan', 'admin'), async (req, res) => {
  try {
    const [result] = await db.query('DELETE FROM buku WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Buku tidak ditemukan.' });
    }
    res.json({ message: 'Buku berhasil dihapus.' });
  } catch (err) {
    if ((err.code === 'ER_ROW_IS_REFERENCED_2' || err.code === '23503')) {
      return res.status(400).json({
        error: 'Buku tidak dapat dihapus karena eksemplarnya memiliki riwayat peminjaman.',
      });
    }
    console.error('Error DELETE /api/buku/:id:', err);
    res.status(500).json({ error: 'Gagal menghapus buku.' });
  }
});

module.exports = router;
