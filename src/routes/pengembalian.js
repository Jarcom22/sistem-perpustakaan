const express = require('express');
const db = require('../db');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

async function prosesPengembalian(conn, peminjamanId, { kondisiKembali = 'baik', statusBayar = 'lunas', anggotaPenggunaId = null }) {
  const params = [peminjamanId];
  let ownerJoin = '';
  let ownerWhere = '';
  if (anggotaPenggunaId) {
    ownerJoin = ' JOIN anggota ag ON p.anggota_id = ag.id ';
    ownerWhere = ' AND ag.pengguna_id = ? ';
    params.push(anggotaPenggunaId);
  }

  const [trxRows] = await conn.query(
    `SELECT p.*, GREATEST(DATEDIFF(CURDATE(), p.tanggal_jatuh_tempo), 0) AS hari_terlambat
     FROM peminjaman p
     ${ownerJoin}
     WHERE p.id = ? AND p.status = 'dipinjam'${ownerWhere} FOR UPDATE`,
    params
  );

  if (trxRows.length === 0) {
    return { error: anggotaPenggunaId ? 'Transaksi peminjaman aktif tidak ditemukan atau bukan milik Anda.' : 'Transaksi peminjaman aktif tidak ditemukan.', status: 404 };
  }

  const trx = trxRows[0];
  const [aturanRows] = await conn.query('SELECT * FROM aturan_perpustakaan WHERE id = 1');
  const aturan = aturanRows[0] || { tarif_denda_per_hari: 1000, denda_rusak: 25000, denda_hilang: 100000 };

  const dendaTerlambat = trx.hari_terlambat * aturan.tarif_denda_per_hari;
  let dendaKondisi = 0;
  let statusEksemplar = 'tersedia';
  if (kondisiKembali === 'rusak') {
    dendaKondisi = aturan.denda_rusak;
    statusEksemplar = 'rusak';
  } else if (kondisiKembali === 'hilang') {
    dendaKondisi = aturan.denda_hilang;
    statusEksemplar = 'hilang';
  }

  const totalDenda = dendaTerlambat + dendaKondisi;
  const statusPinjam = trx.hari_terlambat > 0 ? 'terlambat' : 'dikembalikan';

  await conn.query(
    `UPDATE peminjaman SET tanggal_kembali = CURDATE(), status = ?, kondisi_kembali = ? WHERE id = ?`,
    [statusPinjam, kondisiKembali, peminjamanId]
  );
  await conn.query('UPDATE eksemplar SET status = ? WHERE id = ?', [statusEksemplar, trx.eksemplar_id]);

  if (totalDenda > 0) {
    const bayar = (anggotaPenggunaId && totalDenda > 0) ? 'belum_lunas' : statusBayar;
    await conn.query(
      `INSERT INTO denda (peminjaman_id, hari_terlambat, denda_terlambat, denda_kondisi, total_denda, status_bayar, tanggal_bayar)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [peminjamanId, trx.hari_terlambat, dendaTerlambat, dendaKondisi, totalDenda, bayar, bayar === 'lunas' ? new Date() : null]
    );
  }

  return {
    data: { hari_terlambat: trx.hari_terlambat, denda_terlambat: dendaTerlambat, denda_kondisi: dendaKondisi, total_denda: totalDenda, status_pinjam: statusPinjam }
  };
}

// GET /api/pengembalian/hitung/:peminjamanId - Hitung hari terlambat & rincian denda
router.get('/hitung/:peminjamanId', requireRole('pustakawan', 'admin'), async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT p.id, p.kode_pinjam, p.tanggal_pinjam, p.tanggal_jatuh_tempo,
              GREATEST(DATEDIFF(CURDATE(), p.tanggal_jatuh_tempo), 0) AS hari_terlambat,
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

// POST /api/pengembalian - Proses pengembalian & simpan denda (petugas)
router.post('/', requireRole('pustakawan', 'admin'), async (req, res) => {
  const conn = await db.getConnection();
  try {
    const { peminjaman_id, kondisi_kembali = 'baik', status_bayar = 'lunas' } = req.body;
    if (!peminjaman_id) return res.status(400).json({ error: 'ID peminjaman wajib diisi.' });
    if (!['baik', 'rusak', 'hilang'].includes(kondisi_kembali)) return res.status(400).json({ error: 'Kondisi buku tidak valid.' });

    await conn.beginTransaction();
    const result = await prosesPengembalian(conn, peminjaman_id, { kondisiKembali: kondisi_kembali, statusBayar: status_bayar });
    if (result.error) { await conn.rollback(); return res.status(result.status).json({ error: result.error }); }

    await conn.commit();
    res.json({ message: 'Pengembalian buku berhasil diproses.', data: result.data });
  } catch (err) {
    await conn.rollback();
    console.error('Error POST /api/pengembalian:', err);
    res.status(500).json({ error: 'Gagal memproses pengembalian.' });
  } finally {
    conn.release();
  }
});

// POST /api/pengembalian/mandiri/:peminjamanId - Anggota mengembalikan bukunya sendiri
router.post('/mandiri/:peminjamanId', requireRole('anggota'), async (req, res) => {
  const conn = await db.getConnection();
  try {
    const peminjamanId = req.params.peminjamanId;
    await conn.beginTransaction();
    const result = await prosesPengembalian(conn, peminjamanId, {
      kondisiKembali: 'baik',
      statusBayar: 'lunas',
      anggotaPenggunaId: req.user.id,
    });
    if (result.error) { await conn.rollback(); return res.status(result.status).json({ error: result.error }); }

    await conn.commit();
    const total = result.data.total_denda;
    const msg = total > 0
      ? `Buku berhasil dikembalikan. Denda keterlambatan: Rp ${Number(total).toLocaleString('id-ID')}.`
      : 'Buku berhasil dikembalikan. Terima kasih!';
    res.json({ message: msg, data: result.data });
  } catch (err) {
    await conn.rollback();
    console.error('Error POST /api/pengembalian/mandiri:', err);
    res.status(500).json({ error: 'Gagal memproses pengembalian.' });
  } finally {
    conn.release();
  }
});

module.exports = router;
