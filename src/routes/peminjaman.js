const express = require('express');
const crypto = require('crypto');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

function generateKodePinjam() {
  return `PJM-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

// GET /api/peminjaman/riwayat-saya - Untuk Anggota melihat riwayat pinjamannya
router.get('/riwayat-saya', requireAuth, async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT p.id, p.kode_pinjam, p.tanggal_pinjam, p.tanggal_jatuh_tempo, p.tanggal_kembali,
              p.status, p.kondisi_kembali, e.kode_eksemplar, b.judul, b.penulis,
              COALESCE(d.total_denda, 0) AS total_denda, d.status_bayar
       FROM peminjaman p
       JOIN anggota a ON p.anggota_id = a.id
       JOIN eksemplar e ON p.eksemplar_id = e.id
       JOIN buku b ON e.buku_id = b.id
       LEFT JOIN denda d ON d.peminjaman_id = p.id
       WHERE a.pengguna_id = ?
       ORDER BY p.id DESC`,
      [req.user.id]
    );
    res.json({ data: rows });
  } catch (err) {
    console.error('Error GET /api/peminjaman/riwayat-saya:', err);
    res.status(500).json({ error: 'Gagal mengambil riwayat peminjaman.' });
  }
});

// GET /api/peminjaman/eksemplar-tersedia
router.get('/eksemplar-tersedia', requireRole('pustakawan', 'admin'), async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT e.id, e.kode_eksemplar, b.kode_buku, b.judul, b.penulis
       FROM eksemplar e
       JOIN buku b ON e.buku_id = b.id
       WHERE e.status = 'tersedia'
       ORDER BY b.judul ASC, e.kode_eksemplar ASC`
    );
    res.json({ data: rows });
  } catch (err) {
    console.error('Error GET /api/peminjaman/eksemplar-tersedia:', err);
    res.status(500).json({ error: 'Gagal mengambil daftar eksemplar tersedia.' });
  }
});

// GET /api/peminjaman - Daftar transaksi peminjaman (opsional ?status=dipinjam)
router.get('/', requireRole('pustakawan', 'admin'), async (req, res) => {
  try {
    const { status = '' } = req.query;
    const params = [];
    let where = '';
    if (status) {
      where = 'WHERE p.status = ?';
      params.push(status);
    }
    const [rows] = await db.query(
      `SELECT p.id, p.kode_pinjam, p.tanggal_pinjam, p.tanggal_jatuh_tempo, p.tanggal_kembali,
              p.status, p.kondisi_kembali,
              a.kode_anggota, a.nama AS nama_anggota,
              e.kode_eksemplar, b.judul AS judul_buku,
              COALESCE(d.total_denda, 0) AS total_denda
       FROM peminjaman p
       JOIN anggota a ON p.anggota_id = a.id
       JOIN eksemplar e ON p.eksemplar_id = e.id
       JOIN buku b ON e.buku_id = b.id
       LEFT JOIN denda d ON d.peminjaman_id = p.id
       ${where}
       ORDER BY p.id DESC`,
      params
    );
    res.json({ data: rows });
  } catch (err) {
    console.error('Error GET /api/peminjaman:', err);
    res.status(500).json({ error: 'Gagal mengambil data peminjaman.' });
  }
});

// POST /api/peminjaman/ajukan - Anggota mengajukan peminjaman langsung dari katalog
router.post('/ajukan', requireRole('anggota'), async (req, res) => {
  const conn = await db.getConnection();
  try {
    const { buku_id } = req.body;
    if (!buku_id) {
      return res.status(400).json({ error: 'Buku wajib dipilih.' });
    }

    await conn.beginTransaction();

    const [anggotaRows] = await conn.query('SELECT * FROM anggota WHERE pengguna_id = ? LIMIT 1', [req.user.id]);
    if (anggotaRows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Data anggota untuk akun ini tidak ditemukan.' });
    }
    const anggota = anggotaRows[0];
    if (anggota.status !== 'aktif') {
      await conn.rollback();
      return res.status(400).json({ error: 'Pengajuan ditolak: status anggota Anda tidak aktif.' });
    }

    const [aturanRows] = await conn.query('SELECT * FROM aturan_perpustakaan WHERE id = 1');
    const aturan = aturanRows[0] || { maks_pinjam: 3, lama_pinjam_hari: 7 };

    const [aktifRows] = await conn.query(
      "SELECT COUNT(*) AS total FROM peminjaman WHERE anggota_id = ? AND status = 'dipinjam'",
      [anggota.id]
    );
    if (aktifRows[0].total >= aturan.maks_pinjam) {
      await conn.rollback();
      return res.status(400).json({
        error: `Pengajuan ditolak: Anda sudah mencapai batas maksimal (${aturan.maks_pinjam} buku).`,
      });
    }

    const [dendaRows] = await conn.query(
      `SELECT COUNT(*) AS total FROM denda d
       JOIN peminjaman p ON d.peminjaman_id = p.id
       WHERE p.anggota_id = ? AND d.status_bayar = 'belum_lunas'`,
      [anggota.id]
    );
    if (dendaRows[0].total > 0) {
      await conn.rollback();
      return res.status(400).json({ error: 'Pengajuan ditolak: Anda masih memiliki denda belum lunas.' });
    }

    const [eksRows] = await conn.query(
      "SELECT * FROM eksemplar WHERE buku_id = ? AND status = 'tersedia' LIMIT 1 FOR UPDATE",
      [buku_id]
    );
    if (eksRows.length === 0) {
      await conn.rollback();
      return res.status(400).json({ error: 'Maaf, stok eksemplar buku ini sedang habis.' });
    }

    const kodePinjam = generateKodePinjam();
    await conn.query(
      `INSERT INTO peminjaman (kode_pinjam, anggota_id, eksemplar_id, pustakawan_id, tanggal_pinjam, tanggal_jatuh_tempo, status)
       VALUES (?, ?, ?, NULL, CURDATE(), DATE_ADD(CURDATE(), INTERVAL ? DAY), 'dipinjam')`,
      [kodePinjam, anggota.id, eksRows[0].id, aturan.lama_pinjam_hari]
    );

    await conn.query("UPDATE eksemplar SET status = 'dipinjam' WHERE id = ?", [eksRows[0].id]);
    await conn.commit();

    res.status(201).json({
      message: `Peminjaman berhasil! Kode: ${kodePinjam} (batas kembali ${aturan.lama_pinjam_hari} hari).`,
    });
  } catch (err) {
    await conn.rollback();
    console.error('Error POST /api/peminjaman/ajukan:', err);
    res.status(500).json({ error: 'Gagal mengajukan peminjaman.' });
  } finally {
    conn.release();
  }
});

// POST /api/peminjaman - Sesuai Sequence & Activity Diagram Peminjaman
router.post('/', requireRole('pustakawan', 'admin'), async (req, res) => {
  const conn = await db.getConnection();
  try {
    const { anggota_id, eksemplar_id } = req.body;
    if (!anggota_id || !eksemplar_id) {
      return res.status(400).json({ error: 'Anggota dan eksemplar buku wajib dipilih.' });
    }

    await conn.beginTransaction();

    // 1. Ambil aturan perpustakaan
    const [aturanRows] = await conn.query('SELECT * FROM aturan_perpustakaan WHERE id = 1');
    const aturan = aturanRows[0] || { maks_pinjam: 3, lama_pinjam_hari: 7 };

    // 2. Cek status anggota
    const [anggotaRows] = await conn.query('SELECT * FROM anggota WHERE id = ?', [anggota_id]);
    if (anggotaRows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Anggota tidak ditemukan.' });
    }
    if (anggotaRows[0].status !== 'aktif') {
      await conn.rollback();
      return res.status(400).json({ error: 'Peminjaman ditolak: status anggota tidak aktif.' });
    }

    // 3. Cek jumlah pinjaman aktif
    const [aktifRows] = await conn.query(
      "SELECT COUNT(*) AS total FROM peminjaman WHERE anggota_id = ? AND status = 'dipinjam'",
      [anggota_id]
    );
    if (aktifRows[0].total >= aturan.maks_pinjam) {
      await conn.rollback();
      return res.status(400).json({
        error: `Peminjaman ditolak: anggota sudah mencapai batas maksimal (${aturan.maks_pinjam} buku).`,
      });
    }

    // 4. Cek denda belum lunas
    const [dendaRows] = await conn.query(
      `SELECT COUNT(*) AS total FROM denda d
       JOIN peminjaman p ON d.peminjaman_id = p.id
       WHERE p.anggota_id = ? AND d.status_bayar = 'belum_lunas'`,
      [anggota_id]
    );
    if (dendaRows[0].total > 0) {
      await conn.rollback();
      return res.status(400).json({ error: 'Peminjaman ditolak: anggota masih memiliki denda belum lunas.' });
    }

    // 5. Cek status eksemplar
    const [eksemplarRows] = await conn.query('SELECT * FROM eksemplar WHERE id = ? FOR UPDATE', [eksemplar_id]);
    if (eksemplarRows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Eksemplar buku tidak ditemukan.' });
    }
    if (eksemplarRows[0].status !== 'tersedia') {
      await conn.rollback();
      return res.status(400).json({ error: 'Peminjaman ditolak: eksemplar sedang tidak tersedia.' });
    }

    // 6. Simpan peminjaman & ubah status eksemplar jadi dipinjam
    const kodePinjam = generateKodePinjam();
    const [insertRes] = await conn.query(
      `INSERT INTO peminjaman (kode_pinjam, anggota_id, eksemplar_id, pustakawan_id, tanggal_pinjam, tanggal_jatuh_tempo, status)
       VALUES (?, ?, ?, ?, CURDATE(), DATE_ADD(CURDATE(), INTERVAL ? DAY), 'dipinjam')`,
      [kodePinjam, anggota_id, eksemplar_id, req.user.id, aturan.lama_pinjam_hari]
    );

    await conn.query("UPDATE eksemplar SET status = 'dipinjam' WHERE id = ?", [eksemplar_id]);
    await conn.commit();

    const [created] = await db.query(
      `SELECT p.*, a.kode_anggota, a.nama AS nama_anggota, e.kode_eksemplar, b.judul AS judul_buku
       FROM peminjaman p
       JOIN anggota a ON p.anggota_id = a.id
       JOIN eksemplar e ON p.eksemplar_id = e.id
       JOIN buku b ON e.buku_id = b.id
       WHERE p.id = ?`,
      [insertRes.insertId]
    );

    res.status(201).json({
      message: 'Peminjaman berhasil disimpan.',
      data: created[0],
    });
  } catch (err) {
    await conn.rollback();
    console.error('Error POST /api/peminjaman:', err);
    res.status(500).json({ error: 'Gagal memproses peminjaman.' });
  } finally {
    conn.release();
  }
});

// POST /api/peminjaman/:id/perpanjang - Perpanjang peminjaman
router.post('/:id/perpanjang', requireRole('pustakawan', 'admin'), async (req, res) => {
  try {
    const [aturanRows] = await db.query('SELECT lama_pinjam_hari FROM aturan_perpustakaan WHERE id = 1');
    const lamaHari = aturanRows[0]?.lama_pinjam_hari || 7;

    const [result] = await db.query(
      `UPDATE peminjaman
       SET tanggal_jatuh_tempo = DATE_ADD(tanggal_jatuh_tempo, INTERVAL ? DAY)
       WHERE id = ? AND status = 'dipinjam'`,
      [lamaHari, req.params.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Transaksi aktif tidak ditemukan.' });
    }

    res.json({ message: `Peminjaman berhasil diperpanjang ${lamaHari} hari.` });
  } catch (err) {
    console.error('Error POST /api/peminjaman/:id/perpanjang:', err);
    res.status(500).json({ error: 'Gagal memperpanjang peminjaman.' });
  }
});

module.exports = router;
