-- Schema PostgreSQL (Supabase) untuk Sistem Informasi Perpustakaan

CREATE TABLE IF NOT EXISTS pengguna (
  id SERIAL PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  email VARCHAR(100) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  nama_lengkap VARCHAR(100) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'anggota' CHECK (role IN ('anggota','pustakawan','admin')),
  status VARCHAR(20) NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif','nonaktif')),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS aturan_perpustakaan (
  id SMALLINT PRIMARY KEY DEFAULT 1,
  maks_pinjam INT NOT NULL DEFAULT 3,
  lama_pinjam_hari INT NOT NULL DEFAULT 7,
  tarif_denda_per_hari INT NOT NULL DEFAULT 1000,
  denda_rusak INT NOT NULL DEFAULT 25000,
  denda_hilang INT NOT NULL DEFAULT 100000,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO aturan_perpustakaan (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS anggota (
  id SERIAL PRIMARY KEY,
  pengguna_id INT UNIQUE REFERENCES pengguna(id) ON DELETE SET NULL,
  kode_anggota VARCHAR(20) NOT NULL UNIQUE,
  nama VARCHAR(100) NOT NULL,
  email VARCHAR(100) NOT NULL,
  no_hp VARCHAR(20) DEFAULT '-',
  alamat VARCHAR(255) DEFAULT '-',
  status VARCHAR(20) NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif','nonaktif')),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS buku (
  id SERIAL PRIMARY KEY,
  kode_buku VARCHAR(20) NOT NULL UNIQUE,
  judul VARCHAR(200) NOT NULL,
  penulis VARCHAR(100) NOT NULL,
  penerbit VARCHAR(100) NOT NULL,
  tahun_terbit INT NOT NULL,
  kategori VARCHAR(50) NOT NULL,
  stok INT NOT NULL DEFAULT 0,
  cover_url VARCHAR(500) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS eksemplar (
  id SERIAL PRIMARY KEY,
  buku_id INT NOT NULL REFERENCES buku(id) ON DELETE CASCADE,
  kode_eksemplar VARCHAR(30) NOT NULL UNIQUE,
  status VARCHAR(20) NOT NULL DEFAULT 'tersedia' CHECK (status IN ('tersedia','dipinjam','rusak','hilang'))
);

CREATE TABLE IF NOT EXISTS peminjaman (
  id SERIAL PRIMARY KEY,
  kode_pinjam VARCHAR(30) NOT NULL UNIQUE,
  anggota_id INT NOT NULL REFERENCES anggota(id),
  eksemplar_id INT NOT NULL REFERENCES eksemplar(id),
  pustakawan_id INT REFERENCES pengguna(id) ON DELETE SET NULL,
  tanggal_pinjam DATE NOT NULL,
  tanggal_jatuh_tempo DATE NOT NULL,
  tanggal_kembali DATE DEFAULT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'dipinjam' CHECK (status IN ('dipinjam','dikembalikan','terlambat')),
  kondisi_kembali VARCHAR(20) DEFAULT NULL CHECK (kondisi_kembali IN ('baik','rusak','hilang')),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS denda (
  id SERIAL PRIMARY KEY,
  peminjaman_id INT NOT NULL UNIQUE REFERENCES peminjaman(id),
  hari_terlambat INT NOT NULL DEFAULT 0,
  denda_terlambat INT NOT NULL DEFAULT 0,
  denda_kondisi INT NOT NULL DEFAULT 0,
  total_denda INT NOT NULL DEFAULT 0,
  status_bayar VARCHAR(20) NOT NULL DEFAULT 'belum_lunas' CHECK (status_bayar IN ('belum_lunas','lunas')),
  tanggal_bayar TIMESTAMP DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
