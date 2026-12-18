CREATE DATABASE IF NOT EXISTS db_siperpus
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE db_siperpus;

CREATE TABLE IF NOT EXISTS pengguna (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(60) NOT NULL UNIQUE,
  email VARCHAR(120) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  nama_lengkap VARCHAR(150) NOT NULL,
  role ENUM('anggota', 'pustakawan', 'admin') NOT NULL DEFAULT 'anggota',
  status ENUM('aktif', 'nonaktif') NOT NULL DEFAULT 'aktif',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS anggota (
  id INT AUTO_INCREMENT PRIMARY KEY,
  pengguna_id INT NULL,
  kode_anggota VARCHAR(20) NOT NULL UNIQUE,
  nama VARCHAR(150) NOT NULL,
  email VARCHAR(120) NOT NULL,
  no_hp VARCHAR(30) DEFAULT '',
  alamat TEXT,
  status ENUM('aktif', 'nonaktif') NOT NULL DEFAULT 'aktif',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_anggota_pengguna FOREIGN KEY (pengguna_id) REFERENCES pengguna(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS buku (
  id INT AUTO_INCREMENT PRIMARY KEY,
  kode_buku VARCHAR(20) NOT NULL UNIQUE,
  judul VARCHAR(255) NOT NULL,
  penulis VARCHAR(150) NOT NULL,
  penerbit VARCHAR(150) NOT NULL,
  tahun_terbit INT NOT NULL,
  kategori VARCHAR(100) NOT NULL,
  stok INT NOT NULL DEFAULT 0,
  cover_url VARCHAR(500) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS eksemplar (
  id INT AUTO_INCREMENT PRIMARY KEY,
  buku_id INT NOT NULL,
  kode_eksemplar VARCHAR(30) NOT NULL UNIQUE,
  status ENUM('tersedia', 'dipinjam', 'rusak', 'hilang') NOT NULL DEFAULT 'tersedia',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_eksemplar_buku FOREIGN KEY (buku_id) REFERENCES buku(id) ON DELETE CASCADE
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
  id INT AUTO_INCREMENT PRIMARY KEY,
  kode_pinjam VARCHAR(30) NOT NULL UNIQUE,
  anggota_id INT NOT NULL,
  eksemplar_id INT NOT NULL,
  pustakawan_id INT NULL,
  tanggal_pinjam DATE NOT NULL,
  tanggal_jatuh_tempo DATE NOT NULL,
  tanggal_kembali DATE NULL,
  status ENUM('dipinjam', 'dikembalikan', 'terlambat') NOT NULL DEFAULT 'dipinjam',
  kondisi_kembali ENUM('baik', 'rusak', 'hilang') NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pinjam_anggota FOREIGN KEY (anggota_id) REFERENCES anggota(id),
  CONSTRAINT fk_pinjam_eksemplar FOREIGN KEY (eksemplar_id) REFERENCES eksemplar(id),
  CONSTRAINT fk_pinjam_pustakawan FOREIGN KEY (pustakawan_id) REFERENCES pengguna(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS denda (
  id INT AUTO_INCREMENT PRIMARY KEY,
  peminjaman_id INT NOT NULL UNIQUE,
  hari_terlambat INT NOT NULL DEFAULT 0,
  denda_terlambat INT NOT NULL DEFAULT 0,
  denda_kondisi INT NOT NULL DEFAULT 0,
  total_denda INT NOT NULL DEFAULT 0,
  status_bayar ENUM('belum_lunas', 'lunas') NOT NULL DEFAULT 'lunas',
  tanggal_bayar DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_denda_peminjaman FOREIGN KEY (peminjaman_id) REFERENCES peminjaman(id) ON DELETE CASCADE
);

INSERT IGNORE INTO aturan_perpustakaan (id, maks_pinjam, lama_pinjam_hari, tarif_denda_per_hari, denda_rusak, denda_hilang)
VALUES (1, 3, 7, 1000, 25000, 100000);

INSERT IGNORE INTO buku (kode_buku, judul, penulis, penerbit, tahun_terbit, kategori, stok, cover_url) VALUES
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
('BK-012', 'Dunia Sophie', 'Jostein Gaarder', 'Mizan', 1991, 'Sastra', 3, 'https://covers.openlibrary.org/b/isbn/9780374530716-M.jpg');

INSERT IGNORE INTO eksemplar (buku_id, kode_eksemplar, status)
SELECT b.id, CONCAT(b.kode_buku, '-', LPAD(n.seq, 2, '0')), 'tersedia'
FROM buku b
JOIN (
  SELECT 1 AS seq UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4
) n ON n.seq <= b.stok;
