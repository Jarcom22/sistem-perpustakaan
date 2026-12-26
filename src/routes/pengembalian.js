const express = require('express');
const db = require('../db');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

// GET /api/pengembalian/hitung/:peminjamanId - Hitung hari terlambat & rincian denda
router.get('/hitung/:peminjamanId', requireRole('pustakawan', 'admin'), async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT p.id, p.kode_pinjam, p.tanggal_pinjam, p.tanggal_jatuh_tempo,
              GREATEST(CURRENT_DATE - p.tanggal_jatuh_tempo, 0)::int AS hari_terlambat,
              a.kode_anggota, a.nama AS nama_anggota,
              e.kode_eksemplar, b.judul AS judul_buku
       FROM peminjaman p
       JOIN anggota a ON p.anggota_id = a.id
       JOIN eksemplar e ON p.eksemplar_id = e.id
       JOIN buku b ON e.buku_id = b.id
       WHERE p.id = ? AND p.status = 'dipinjam'`,
      [req.params.peminjamanId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Transaksi peminjaman aktif tidak ditemukan.' });
    }

    const [aturanRows] = await db.query('SELECT * FROM aturan_perpustakaan WHERE id = 1');
    const aturan = aturanRows[0] || {
      tarif_denda_per_hari: 1000,
      denda_rusak: 25000,
      denda_hilang: 100000,
    };

    const trx = rows[0];
    const denda_terlambat = trx.hari_terlambat * aturan.tarif_denda_per_hari;

    res.json({
      data: {
        ...trx,
        tarif_denda_per_hari: aturan.tarif_denda_per_hari,
        denda_terlambat,
        denda_rusak: aturan.denda_rusak,
        denda_hilang: aturan.denda_hilang,
      },
    });
  } catch (err) {
    console.error('Error GET /api/pengembalian/hitung:', err);
    res.status(500).json({ error: 'Gagal menghitung denda pengembalian.' });
  }
});

// POST /api/pengembalian - Proses pengembalian & simpan denda
router.post('/', requireRole('pustakawan', 'admin'), async (req, res) => {
  const conn = await db.getConnection();
  try {
    const { peminjaman_id, kondisi_kembali = 'baik', status_bayar = 'lunas' } = req.body;
    if (!peminjaman_id) {
      return res.status(400).json({ error: 'ID peminjaman wajib diisi.' });
    }

    await conn.beginTransaction();

    const [trxRows] = await conn.query(
      `SELECT p.*, GREATEST(CURRENT_DATE - p.tanggal_jatuh_tempo, 0)::int AS hari_terlambat
       FROM peminjaman p
       WHERE p.id = ? AND p.status = 'dipinjam' FOR UPDATE`,
      [peminjaman_id]
    );

    if (trxRows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Transaksi peminjaman aktif tidak ditemukan.' });
    }

    const trx = trxRows[0];
    const [aturanRows] = await conn.query('SELECT * FROM aturan_perpustakaan WHERE id = 1');
    const aturan = aturanRows[0] || {
      tarif_denda_per_hari: 1000,
      denda_rusak: 25000,
      denda_hilang: 100000,
    };

    const dendaTerlambat = trx.hari_terlambat * aturan.tarif_denda_per_hari;
    let dendaKondisi = 0;
    let statusEksemplar = 'tersedia';
    if (kondisi_kembali === 'rusak') {
      dendaKondisi = aturan.denda_rusak;
      statusEksemplar = 'rusak';
    } else if (kondisi_kembali === 'hilang') {
      dendaKondisi = aturan.denda_hilang;
      statusEksemplar = 'hilang';
    }

    const totalDenda = dendaTerlambat + dendaKondisi;
    const statusPinjam = trx.hari_terlambat > 0 ? 'terlambat' : 'dikembalikan';

    await conn.query(
      `UPDATE peminjaman
       SET tanggal_kembali = CURRENT_DATE, status = ?, kondisi_kembali = ?
       WHERE id = ?`,
      [statusPinjam, kondisi_kembali, peminjaman_id]
    );

    await conn.query('UPDATE eksemplar SET status = ? WHERE id = ?', [statusEksemplar, trx.eksemplar_id]);

    if (totalDenda > 0) {
      await conn.query(
        `INSERT INTO denda (peminjaman_id, hari_terlambat, denda_terlambat, denda_kondisi, total_denda, status_bayar, tanggal_bayar)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          peminjaman_id,
          trx.hari_terlambat,
          dendaTerlambat,
          dendaKondisi,
          totalDenda,
          status_bayar,
          status_bayar === 'lunas' ? new Date() : null,
        ]
      );
    }

    await conn.commit();
    res.json({
      message: 'Pengembalian buku berhasil diproses.',
      data: {
        hari_terlambat: trx.hari_terlambat,
        denda_terlambat: dendaTerlambat,
        denda_kondisi: dendaKondisi,
        total_denda: totalDenda,
      },
    });
  } catch (err) {
    await conn.rollback();
    console.error('Error POST /api/pengembalian:', err);
    res.status(500).json({ error: 'Gagal memproses pengembalian.' });
  } finally {
    conn.release();
  }
});

module.exports = router;
