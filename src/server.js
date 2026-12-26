require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const db = require('./db');
const { attachUser } = require('./middleware/auth');
const { hashPassword } = require('./utils/auth');

const authRoutes = require('./routes/auth');
const bukuRoutes = require('./routes/buku');
const anggotaRoutes = require('./routes/anggota');
const peminjamanRoutes = require('./routes/peminjaman');
const pengembalianRoutes = require('./routes/pengembalian');
const laporanRoutes = require('./routes/laporan');
const adminRoutes = require('./routes/admin');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());
app.use(attachUser);
app.use(express.static(path.join(__dirname, '..', 'public')));

app.use('/api/auth', authRoutes);
app.use('/api/buku', bukuRoutes);
app.use('/api/anggota', anggotaRoutes);
app.use('/api/peminjaman', peminjamanRoutes);
app.use('/api/pengembalian', pengembalianRoutes);
app.use('/api/laporan', laporanRoutes);
app.use('/api/admin', adminRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

let seeded = false;
async function seedDefaultAccounts() {
  if (seeded) return;
  try {
    const [rows] = await db.query('SELECT COUNT(*)::int AS total FROM pengguna');
    if (rows[0].total > 0) {
      seeded = true;
      return;
    }

    await db.query(
      `INSERT INTO pengguna (username, email, password_hash, nama_lengkap, role, status) VALUES
       ('admin', 'admin@perpus.local', ?, 'Administrator Perpustakaan', 'admin', 'aktif'),
       ('pustakawan', 'pustakawan@perpus.local', ?, 'Pustakawan Utama', 'pustakawan', 'aktif'),
       ('anggota', 'anggota@perpus.local', ?, 'Budi Santoso', 'anggota', 'aktif')
       ON CONFLICT (username) DO NOTHING`,
      [hashPassword('admin123'), hashPassword('pustakawan123'), hashPassword('anggota123')]
    );

    const [anggotaUser] = await db.query("SELECT id FROM pengguna WHERE username = 'anggota' LIMIT 1");
    if (anggotaUser.length > 0) {
      await db.query(
        `INSERT INTO anggota (pengguna_id, kode_anggota, nama, email, no_hp, alamat, status)
         VALUES (?, 'ANG-0001', 'Budi Santoso', 'anggota@perpus.local', '081234567890', 'Jl. Merdeka No. 1', 'aktif')
         ON CONFLICT (kode_anggota) DO NOTHING`,
        [anggotaUser[0].id]
      );
    }
    seeded = true;
    console.log('Akun demo default berhasil dibuat (admin/admin123, pustakawan/pustakawan123, anggota/anggota123).');
  } catch (err) {
    console.warn('Lewati auto-seed akun (pastikan schema_supabase.sql sudah dijalankan):', err.message);
  }
}

// Jalankan auto-seed saat ada request pertama di Vercel
app.use(async (req, res, next) => {
  if (!seeded) await seedDefaultAccounts();
  next();
});

if (require.main === module) {
  app.listen(PORT, '127.0.0.1', () => {
    console.log(`Server Sistem Perpustakaan berjalan di http://127.0.0.1:${PORT}`);
    seedDefaultAccounts();
  });
}

module.exports = app;
