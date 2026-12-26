CREATE TABLE IF NOT EXISTS pengguna (
  id SERIAL PRIMARY KEY,
  username VARCHAR(60) NOT NULL UNIQUE,
  email VARCHAR(120) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  nama_lengkap VARCHAR(150) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'anggota' CHECK (role IN ('anggota', 'pustakawan', 'admin')),
  status VARCHAR(20) NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif', 'nonaktif')),
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS anggota (
  id SERIAL PRIMARY KEY,
  pengguna_id INT NULL REFERENCES pengguna(id) ON DELETE SET NULL,
  kode_anggota VARCHAR(20) NOT NULL UNIQUE,
  nama VARCHAR(150) NOT NULL,
  email VARCHAR(120) NOT NULL,
  no_hp VARCHAR(30) DEFAULT '',
  alamat TEXT DEFAULT '',
  status VARCHAR(20) NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif', 'nonaktif')),
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS buku (
  id SERIAL PRIMARY KEY,
  kode_buku VARCHAR(20) NOT NULL UNIQUE,
  judul VARCHAR(255) NOT NULL,
  penulis VARCHAR(150) NOT NULL,
  penerbit VARCHAR(150) NOT NULL,
  tahun_terbit INT NOT NULL,
  kategori VARCHAR(100) NOT NULL,
  stok INT NOT NULL DEFAULT 0,
  cover_url VARCHAR(500) NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS eksemplar (
  id SERIAL PRIMARY KEY,
  buku_id INT NOT NULL REFERENCES buku(id) ON DELETE CASCADE,
  kode_eksemplar VARCHAR(30) NOT NULL UNIQUE,
  status VARCHAR(20) NOT NULL DEFAULT 'tersedia' CHECK (status IN ('tersedia', 'dipinjam', 'rusak', 'hilang')),
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS aturan_perpustakaan (
  id INT PRIMARY KEY DEFAULT 1,
  maks_pinjam INT NOT NULL DEFAULT 3,
  lama_pinjam_hari INT NOT NULL DEFAULT 7,
  tarif_denda_per_hari INT NOT NULL DEFAULT 1000,
  denda_rusak INT NOT NULL DEFAULT 25000,
  denda_hilang INT NOT NULL DEFAULT 100000
);

CREATE TABLE IF NOT EXISTS peminjaman (
  id SERIAL PRIMARY KEY,
  kode_pinjam VARCHAR(30) NOT NULL UNIQUE,
  anggota_id INT NOT NULL REFERENCES anggota(id),
  eksemplar_id INT NOT NULL REFERENCES eksemplar(id),
  pustakawan_id INT NULL REFERENCES pengguna(id) ON DELETE SET NULL,
  tanggal_pinjam DATE NOT NULL DEFAULT CURRENT_DATE,
  tanggal_jatuh_tempo DATE NOT NULL,
  tanggal_kembali DATE NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'dipinjam' CHECK (status IN ('dipinjam', 'dikembalikan', 'terlambat')),
  kondisi_kembali VARCHAR(20) NULL CHECK (kondisi_kembali IN ('baik', 'rusak', 'hilang')),
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS denda (
  id SERIAL PRIMARY KEY,
  peminjaman_id INT NOT NULL UNIQUE REFERENCES peminjaman(id) ON DELETE CASCADE,
  hari_terlambat INT NOT NULL DEFAULT 0,
  denda_terlambat INT NOT NULL DEFAULT 0,
  denda_kondisi INT NOT NULL DEFAULT 0,
  total_denda INT NOT NULL DEFAULT 0,
  status_bayar VARCHAR(20) NOT NULL DEFAULT 'lunas' CHECK (status_bayar IN ('belum_lunas', 'lunas')),
  tanggal_bayar TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO aturan_perpustakaan (id, maks_pinjam, lama_pinjam_hari, tarif_denda_per_hari, denda_rusak, denda_hilang)
VALUES (1, 3, 7, 1000, 25000, 100000)
ON CONFLICT (id) DO NOTHING;

INSERT INTO buku (kode_buku, judul, penulis, penerbit, tahun_terbit, kategori, stok, cover_url) VALUES
('BK-001', 'Laskar Pelangi', 'Andrea Hirata', 'Bentang Pustaka', 2005, 'Fiksi', 3, 'https://covers.openlibrary.org/b/isbn/9789793062792-M.jpg'),
('BK-002', 'Bumi Manusia', 'Pramoedya Ananta Toer', 'Hasta Mitra', 1980, 'Sastra', 2, 'https://covers.openlibrary.org/b/isbn/9780140256352-M.jpg'),
('BK-003', 'Clean Code', 'Robert C. Martin', 'Prentice Hall', 2008, 'Teknologi', 2, 'https://covers.openlibrary.org/b/isbn/9780132350884-M.jpg'),
('BK-004', 'Filosofi Teras', 'Henry Manampiring', 'Kompas', 2018, 'Pengembangan Diri', 4, 'https://covers.openlibrary.org/b/isbn/9786024125189-M.jpg'),
('BK-005', 'Negeri 5 Menara', 'Ahmad Fuadi', 'Gramedia Pustaka Utama', 2009, 'Fiksi', 3, 'https://covers.openlibrary.org/b/isbn/9789792248616-M.jpg'),
('BK-006', 'Atomic Habits', 'James Clear', 'Avery', 2018, 'Pengembangan Diri', 4, 'https://covers.openlibrary.org/b/isbn/9780735211292-M.jpg'),
('BK-007', 'Sapiens', 'Yuval Noah Harari', 'Harper', 2015, 'Sejarah', 2, 'https://covers.openlibrary.org/b/isbn/9780062316097-M.jpg'),
('BK-008', 'The Pragmatic Programmer', 'David Thomas & Andrew Hunt', 'Addison-Wesley', 2019, 'Teknologi', 2, 'https://covers.openlibrary.org/b/isbn/9780135957059-M.jpg'),
('BK-009', 'Laut Bercerita', 'Leila S. Chudori', 'Kepustakaan Populer Gramedia', 2017, 'Fiksi', 3, 'https://covers.openlibrary.org/b/isbn/9786024246945-M.jpg'),
('BK-010', 'Perahu Kertas', 'Dee Lestari', 'Bentang Pustaka', 2009, 'Fiksi', 2, 'https://covers.openlibrary.org/b/isbn/9789791227780-M.jpg'),
('BK-011', 'Design Patterns', 'Erich Gamma', 'Addison-Wesley', 1994, 'Teknologi', 2, 'https://covers.openlibrary.org/b/isbn/9780201633610-M.jpg'),
('BK-012', 'Dunia Sophie', 'Jostein Gaarder', 'Mizan', 1991, 'Sastra', 3, 'https://covers.openlibrary.org/b/isbn/9780374530716-M.jpg')
ON CONFLICT (kode_buku) DO NOTHING;

INSERT INTO eksemplar (buku_id, kode_eksemplar, status)
SELECT id, kode_buku || '-01', 'tersedia' FROM buku
ON CONFLICT (kode_eksemplar) DO NOTHING;

INSERT INTO eksemplar (buku_id, kode_eksemplar, status)
SELECT id, kode_buku || '-02', 'tersedia' FROM buku
ON CONFLICT (kode_eksemplar) DO NOTHING;
