const express = require('express');
const db = require('../db');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

// GET /api/laporan - Ringkasan statistik & daftar denda/transaksi
router.get('/', requireRole('pustakawan', 'admin'), async (req, res) => {
  try {
    const [[bukuStat]] = await db.query('SELECT COUNT(*)::int AS total_judul FROM buku');
    const [[eksemplarStat]] = await db.query(
      `SELECT COUNT(*)::int AS total_eksemplar,
              SUM(CASE WHEN status = 'tersedia' THEN 1 ELSE 0 END)::int AS tersedia,
              SUM(CASE WHEN status = 'dipinjam' THEN 1 ELSE 0 END)::int AS dipinjam
       FROM eksemplar`
    );
    const [[anggotaStat]] = await db.query(
      `SELECT COUNT(*)::int AS total_anggota,
              SUM(CASE WHEN status = 'aktif' THEN 1 ELSE 0 END)::int AS aktif
       FROM anggota`
    );
    const [[pinjamStat]] = await db.query(
      `SELECT COUNT(*)::int AS total_transaksi,
              SUM(CASE WHEN status = 'dipinjam' THEN 1 ELSE 0 END)::int AS sedang_dipinjam
       FROM peminjaman`
    );
    const [[dendaStat]] = await db.query(
      'SELECT COALESCE(SUM(total_denda), 0)::int AS total_denda FROM denda'
    );

    const [dendaList] = await db.query(
      `SELECT d.id, p.kode_pinjam, a.nama AS nama_anggota, b.judul AS judul_buku,
              d.hari_terlambat, d.denda_terlambat, d.denda_kondisi, d.total_denda, d.status_bayar, d.created_at
       FROM denda d
       JOIN peminjaman p ON d.peminjaman_id = p.id
       JOIN anggota a ON p.anggota_id = a.id
       JOIN eksemplar e ON p.eksemplar_id = e.id
       JOIN buku b ON e.buku_id = b.id
       ORDER BY d.id DESC
       LIMIT 50`
    );

    res.json({
      data: {
        ringkasan: {
          total_judul: bukuStat.total_judul || 0,
          total_eksemplar: eksemplarStat.total_eksemplar || 0,
          eksemplar_tersedia: Number(eksemplarStat.tersedia || 0),
          eksemplar_dipinjam: Number(eksemplarStat.dipinjam || 0),
          total_anggota: anggotaStat.total_anggota || 0,
          anggota_aktif: Number(anggotaStat.aktif || 0),
          total_transaksi: pinjamStat.total_transaksi || 0,
          sedang_dipinjam: Number(pinjamStat.sedang_dipinjam || 0),
          total_denda: Number(dendaStat.total_denda || 0),
        },
        denda: dendaList,
      },
    });
  } catch (err) {
    console.error('Error GET /api/laporan:', err);
    res.status(500).json({ error: 'Gagal memuat laporan.' });
  }
});

module.exports = router;
