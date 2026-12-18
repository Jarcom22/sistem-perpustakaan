require('dotenv').config();
const db = require('../src/db');

(async () => {
  try {
    await db.query('ALTER TABLE buku ADD COLUMN cover_url VARCHAR(500) NULL');
  } catch {}

  const books = [
    ['BK-001', 'Laskar Pelangi', 'Andrea Hirata', 'Bentang Pustaka', 2005, 'Fiksi', 3, 'https://covers.openlibrary.org/b/isbn/9789793062792-M.jpg'],
    ['BK-002', 'Bumi Manusia', 'Pramoedya Ananta Toer', 'Hasta Mitra', 1980, 'Sastra', 2, 'https://covers.openlibrary.org/b/isbn/9780140256352-M.jpg'],
    ['BK-003', 'Clean Code', 'Robert C. Martin', 'Prentice Hall', 2008, 'Teknologi', 2, 'https://covers.openlibrary.org/b/isbn/9780132350884-M.jpg'],
    ['BK-004', 'Filosofi Teras', 'Henry Manampiring', 'Kompas', 2018, 'Pengembangan Diri', 4, 'https://covers.openlibrary.org/b/isbn/9786024125189-M.jpg'],
    ['BK-005', 'Negeri 5 Menara', 'Ahmad Fuadi', 'Gramedia Pustaka Utama', 2009, 'Fiksi', 3, 'https://covers.openlibrary.org/b/isbn/9789792248616-M.jpg'],
    ['BK-006', 'Atomic Habits', 'James Clear', 'Avery', 2018, 'Pengembangan Diri', 4, 'https://covers.openlibrary.org/b/isbn/9780735211292-M.jpg'],
    ['BK-007', 'Sapiens', 'Yuval Noah Harari', 'Harper', 2015, 'Sejarah', 2, 'https://covers.openlibrary.org/b/isbn/9780062316097-M.jpg'],
    ['BK-008', 'The Pragmatic Programmer', 'David Thomas & Andrew Hunt', 'Addison-Wesley', 2019, 'Teknologi', 2, 'https://covers.openlibrary.org/b/isbn/9780135957059-M.jpg'],
    ['BK-009', 'Laut Bercerita', 'Leila S. Chudori', 'Kepustakaan Populer Gramedia', 2017, 'Fiksi', 3, 'https://covers.openlibrary.org/b/isbn/9786024246945-M.jpg'],
    ['BK-010', 'Perahu Kertas', 'Dee Lestari', 'Bentang Pustaka', 2009, 'Fiksi', 2, 'https://covers.openlibrary.org/b/isbn/9789791227780-M.jpg'],
    ['BK-011', 'Design Patterns', 'Erich Gamma', 'Addison-Wesley', 1994, 'Teknologi', 2, 'https://covers.openlibrary.org/b/isbn/9780201633610-M.jpg'],
    ['BK-012', 'Dunia Sophie', 'Jostein Gaarder', 'Mizan', 1991, 'Sastra', 3, 'https://covers.openlibrary.org/b/isbn/9780374530716-M.jpg'],
  ];

  for (const b of books) {
    await db.query(
      'INSERT INTO buku (kode_buku,judul,penulis,penerbit,tahun_terbit,kategori,stok,cover_url) VALUES (?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE cover_url=VALUES(cover_url)',
      b
    );
  }
  const [books] = await db.query('SELECT id, kode_buku, stok FROM buku');
  for (const b of books) {
    for (let i = 1; i <= Number(b.stok); i++) {
      const kodeEksemplar = `${b.kode_buku}-${String(i).padStart(2, '0')}`;
      await db.query(
        "INSERT IGNORE INTO eksemplar (buku_id, kode_eksemplar, status) VALUES (?, ?, 'tersedia')",
        [b.id, kodeEksemplar]
      );
    }
  }
  console.log('DB_UPDATED_OK');
  process.exit(0);
})();
