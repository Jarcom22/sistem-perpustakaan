let currentUser = null;
let currentKembaliData = null;
let alertTimer = null;
let bukuRequestSeq = 0;

const alertBanner = document.getElementById('alertBanner');
const roleSubtitle = document.getElementById('roleSubtitle');
const authActions = document.getElementById('authActions');
const authTransition = document.getElementById('authTransition');
const authTransitionText = document.getElementById('authTransitionText');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function showAuthTransition(text) {
  authTransitionText.textContent = text;
  authTransition.classList.add('show');
  authTransition.setAttribute('aria-hidden', 'false');
  document.body.classList.add('auth-busy');
  await sleep(400);
}

async function hideAuthTransition() {
  authTransition.classList.remove('show');
  authTransition.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('auth-busy');
  await sleep(400);
}

function showAlert(msg, type = 'success') {
  alertBanner.textContent = msg;
  alertBanner.className = `alert ${type}`;
  clearTimeout(alertTimer);
  alertTimer = setTimeout(() => (alertBanner.className = 'alert hidden'), 4500);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatRp(num) {
  return 'Rp ' + Number(num || 0).toLocaleString('id-ID');
}

function badgeClass(status) {
  const s = String(status || '').toLowerCase();
  if (['aktif', 'lunas', 'dikembalikan', 'tersedia'].includes(s)) return 'badge badge-success';
  if (['dipinjam', 'anggota'].includes(s)) return 'badge badge-info';
  if (['pustakawan'].includes(s)) return 'badge badge-warning';
  if (['admin'].includes(s)) return 'badge badge-violet';
  if (['nonaktif', 'belum_lunas', 'terlambat', 'rusak', 'hilang', 'ditolak'].includes(s)) return 'badge badge-danger';
  return 'badge badge-neutral';
}

function kategoriClass(kategori) {
  const k = String(kategori || 'lainnya')
    .toLowerCase()
    .replace(/\s+/g, '-');
  const allowed = ['fiksi', 'sastra', 'teknologi', 'pengembangan-diri', 'sejarah', 'sains'];
  return 'badge ' + (allowed.includes(k) ? `cat-${k}` : 'cat-lainnya');
}

window.closeAllModals = function () {
  document.querySelectorAll('.modal:not(.hidden)').forEach((m) => {
    if (m.classList.contains('closing')) return;
    m.classList.add('closing');
    setTimeout(() => {
      m.classList.add('hidden');
      m.classList.remove('closing');
    }, 200);
  });
};

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeAllModals();
});

document.querySelectorAll('.modal-backdrop').forEach((b) => {
  b.addEventListener('click', closeAllModals);
});

async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(res.ok ? 'Respons server tidak dapat dibaca.' : `Terjadi kesalahan server (HTTP ${res.status}).`);
  }
  if (!res.ok) throw new Error(json.error || 'Terjadi kesalahan.');
  return json;
}

// --- AUTH & ROLE UI ---
async function loadCurrentUser() {
  try {
    const res = await api('/api/auth/me');
    currentUser = res.user;
  } catch {
    currentUser = null;
  }
  renderAuthUI();
}

function renderAuthUI() {
  const role = currentUser ? currentUser.role : 'tamu';
  if (currentUser) {
    roleSubtitle.textContent = `Masuk sebagai: ${currentUser.nama_lengkap} (${role.toUpperCase()})`;
    const initials = String(currentUser.nama_lengkap || 'U')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join('');
    authActions.innerHTML = `
      <div class="user-chip">
        <span class="user-avatar">${escapeHtml(initials)}</span>
        <span class="user-info">
          <span class="user-name">${escapeHtml(currentUser.nama_lengkap)}</span>
          <span class="user-role">${escapeHtml(role)}</span>
        </span>
      </div>
      <button id="btnLogout" class="btn btn-ghost-light">Logout</button>
    `;
    const bindLogout = () => document.getElementById('btnLogout').addEventListener('click', async () => {
      await showAuthTransition('Mengakhiri sesi...');
      try { await api('/api/auth/logout', { method: 'POST' }); } catch (err) { await hideAuthTransition(); showAlert(err.message, 'error'); return; }
      currentUser = null;
      currentKembaliData = null;
      const bukti = document.getElementById('buktiPinjamCard');
      if (bukti) bukti.classList.add('hidden');
      window.location.href = 'index.html';
    });
    bindLogout();

    const topbar = document.querySelector('.catalog-topbar');
    if (topbar) topbar.classList.remove('hidden');
    const catalogAuth = document.getElementById('catalogAuthActions');
    if (catalogAuth) {
      catalogAuth.innerHTML = `
        <span class="catalog-user-name">${escapeHtml(currentUser.nama_lengkap)} (${escapeHtml(role)})</span>
        <button id="btnLogoutCatalog" class="btn btn-secondary btn-sm">Logout</button>
      `;
      document.getElementById('btnLogoutCatalog').addEventListener('click', async () => {
        document.getElementById('btnLogout').click();
      });
    }
  } else {
    roleSubtitle.textContent = 'Mode Tamu \xB7 Katalog Publik';
    authActions.innerHTML = `
      <button id="btnOpenLogin" class="btn btn-light">Login</button>
      <button id="btnOpenRegister" class="btn btn-ghost">Daftar Akun</button>
    `;
    document.getElementById('btnOpenLogin').addEventListener('click', () => { document.getElementById('loginModal').classList.remove('hidden'); });
    document.getElementById('btnOpenRegister').addEventListener('click', () => { document.getElementById('registerModal').classList.remove('hidden'); });
    const catalogAuth = document.getElementById('catalogAuthActions');
    if (catalogAuth) {
      catalogAuth.innerHTML = `
        <button type="button" class="btn btn-primary btn-sm" id="btnOpenLoginCatalog">Login</button>
        <button type="button" class="btn btn-secondary btn-sm" id="btnOpenRegisterCatalog">Daftar</button>
      `;
      document.getElementById('btnOpenLoginCatalog').addEventListener('click', () => { document.getElementById('loginModal').classList.remove('hidden'); });
      document.getElementById('btnOpenRegisterCatalog').addEventListener('click', () => { document.getElementById('registerModal').classList.remove('hidden'); });
    }
  }

  document.querySelectorAll('[data-roles]').forEach((el) => {
    const allowed = el.dataset.roles.split(',');
    if (allowed.includes(role)) el.classList.remove('hidden');
    else el.classList.add('hidden');
  });

  const katalogTab = document.querySelector('.tab-btn[data-tab="katalog"]');
  if (katalogTab) katalogTab.classList.toggle('hidden', !!currentUser && currentUser.role === 'admin');

  const navWrap = document.querySelector('.nav-wrap');
  if (navWrap) navWrap.classList.toggle('hidden', !currentUser);

  const heroCtaLoginBtn = document.getElementById('heroCtaLogin');
  if (heroCtaLoginBtn) {
    heroCtaLoginBtn.textContent = !currentUser ? 'Masuk Anggota' : 'Buka Dasbor';
  }
  document.querySelectorAll('.lq-link[data-hero-tab]').forEach((el) => {
    const targetTab = el.dataset.heroTab;
    const targetBtn = document.querySelector(`.tab-btn[data-tab="${targetTab}"]`);
    const available = currentUser ? (targetBtn && !targetBtn.classList.contains('hidden')) : false;
    el.classList.toggle('hidden', !available);
  });

  fetchBuku();
  applyPageMode();
}

function switchTab(tabName) {
  const requestedBtn = document.querySelector(`.tab-btn[data-tab="${tabName}"]`);
  if (!requestedBtn || requestedBtn.classList.contains('hidden')) {
    tabName = defaultTabForRole(currentUser ? currentUser.role : 'tamu');
  }
  const fallbackBtn = document.querySelector(`.tab-btn[data-tab="${tabName}"]`);
  if (!fallbackBtn || fallbackBtn.classList.contains('hidden')) {
    const firstVisible = Array.from(document.querySelectorAll('.tab-btn')).find((b) => !b.classList.contains('hidden'));
    tabName = firstVisible ? firstVisible.dataset.tab : 'katalog';
  }
  document.querySelectorAll('.tab-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === tabName);
  });
  document.querySelectorAll('.tab-panel').forEach((p) => {
    p.classList.toggle('hidden', p.id !== `tab-${tabName}`);
  });

  if (tabName === 'katalog') fetchBuku();
  if (tabName === 'riwayat') fetchRiwayatSaya();
  if (tabName === 'peminjaman') loadPeminjamanTab();
  if (tabName === 'pengembalian') loadPengembalianTab();
  if (tabName === 'anggota') fetchAnggota();
  if (tabName === 'laporan') fetchLaporan();
  if (tabName === 'admin') loadAdminTab();
}

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

// --- LOGIN & REGISTER ---
document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const identifier = document.getElementById('loginIdentifier').value;
  const password = document.getElementById('loginPassword').value;
  await showAuthTransition('Memverifikasi akun...');
  try {
    const res = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
    currentUser = res.user;
    currentKembaliData = null;
    closeAllModals();
    document.getElementById('loginForm').reset();
    const bukti = document.getElementById('buktiPinjamCard');
    if (bukti) bukti.classList.add('hidden');
    authTransitionText.textContent = `Selamat datang, ${currentUser.nama_lengkap.split(/\s+/)[0]}!`;
    await sleep(500);
    window.location.href = 'index.html';
  } catch (err) {
    await hideAuthTransition();
    showAlert(err.message, 'error');
  }
});

document.getElementById('registerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const res = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        nama_lengkap: document.getElementById('regNama').value,
        username: document.getElementById('regUsername').value,
        email: document.getElementById('regEmail').value,
        password: document.getElementById('regPassword').value,
        no_hp: document.getElementById('regHp').value,
      }),
    });
    closeAllModals();
    document.getElementById('registerForm').reset();
    showAlert(res.message);
  } catch (err) {
    showAlert(err.message, 'error');
  }
});

function makeFallbackCover(judul, penulis) {
  const safeJudul = escapeHtml(judul).slice(0, 28);
  const safePenulis = escapeHtml(penulis).slice(0, 26);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="420" viewBox="0 0 300 420">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#15141a"/>
        <stop offset="55%" stop-color="#3a3160"/>
        <stop offset="100%" stop-color="#6b5cff"/>
      </linearGradient>
      <linearGradient id="shine" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="rgba(255,255,255,0.22)"/>
        <stop offset="100%" stop-color="rgba(255,255,255,0)"/>
      </linearGradient>
    </defs>
    <rect width="300" height="420" fill="url(#g)"/>
    <circle cx="250" cy="60" r="110" fill="rgba(255,255,255,0.07)"/>
    <circle cx="40" cy="360" r="90" fill="rgba(255,140,77,0.28)"/>
    <rect x="18" y="18" width="264" height="384" rx="10" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="1.5"/>
    <path d="M40 42h46" stroke="#ff8c4d" stroke-width="4" stroke-linecap="round"/>
    <text x="40" y="72" fill="rgba(255,255,255,0.7)" font-family="sans-serif" font-size="11" letter-spacing="3" font-weight="bold">PERPUSTAKAAN</text>
    <text x="150" y="190" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-size="20" font-weight="bold">${safeJudul}</text>
    <path d="M115 212h70" stroke="rgba(255,255,255,0.4)" stroke-width="2" stroke-linecap="round"/>
    <text x="150" y="238" text-anchor="middle" fill="rgba(255,255,255,0.85)" font-family="sans-serif" font-size="13">${safePenulis}</text>
    <rect x="18" y="18" width="264" height="130" rx="10" fill="url(#shine)"/>
  </svg>`;
  return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg).replace(/'/g, '%27');
}

// --- KATALOG BUKU ---
function bookThemeLine(kategori) {
  const k = String(kategori || '').toLowerCase();
  if (k.includes('fiksi') || k.includes('sastra')) return 'Masuk ke dunia cerita yang tinggal lebih lama.';
  if (k.includes('teknologi') || k.includes('komputer')) return 'Upgrade skill, satu bab dalam satu malam.';
  if (k.includes('sains') || k.includes('ilmu')) return 'Pahami dunia, mulai dari halaman pertama.';
  if (k.includes('sejarah')) return 'Telusuri jejak masa lalu, temukan maknanya.';
  if (k.includes('pengembangan') || k.includes('diri') || k.includes('bisnis')) return 'Langkah kecil hari ini, dampak besar esok.';
  if (k.includes('agama')) return 'Bacaan yang menenangkan hati dan pikiran.';
  return 'Siap menemani waktu bacamu berikutnya.';
}

function bookTagClass(kategori) {
  const k = String(kategori || '').toLowerCase();
  if (k.includes('teknologi') || k.includes('komputer') || k.includes('sains')) return 'tag-cool';
  if (k.includes('sejarah') || k.includes('pengembangan') || k.includes('bisnis')) return 'tag-warm';
  return '';
}

// --- KATALOG BUKU ---
async function fetchBuku() {
  const requestId = ++bukuRequestSeq;
  const q = encodeURIComponent(document.getElementById('searchBuku').value.trim());
  const kat = encodeURIComponent(document.getElementById('kategoriFilter').value);
  const grid = document.getElementById('bukuGrid');
  const countEl = document.getElementById('bukuCount');
  const canEdit = currentUser && ['pustakawan', 'admin'].includes(currentUser.role);
  const isAnggota = currentUser && currentUser.role === 'anggota';

  try {
    const res = await api(`/api/buku?q=${q}&kategori=${kat}`);
    if (requestId !== bukuRequestSeq) return;
    if (countEl) {
      countEl.textContent = res.data.length
        ? `Menampilkan ${res.data.length} buku`
        : '';
    }
    if (!res.data.length) {
      grid.innerHTML = '<div class="empty-state">Tidak ada buku ditemukan.</div>';
      return;
    }
    grid.innerHTML = res.data
      .map((b) => {
        const tersedia = b.eksemplar_tersedia ?? b.stok;
        const habis = tersedia <= 0;
        const fallback = makeFallbackCover(b.judul, b.penulis);
        const imgSrc = b.cover_url ? escapeHtml(b.cover_url) : fallback;
        const theme = bookThemeLine(b.kategori);
        const tagCls = bookTagClass(b.kategori);
        return `
        <article class="book-card">
          <div class="book-cover-wrap">
            <img class="book-cover" src="${imgSrc}" alt="${escapeHtml(b.judul)}" loading="lazy" onerror="this.onerror=null;this.src='${fallback}'" />
            <div class="book-cover-overlay">
              <span class="book-overlay-tag ${tagCls}">${escapeHtml(b.kategori || 'Koleksi')}</span>
              <p class="book-overlay-quote">${escapeHtml(theme)}</p>
              <span class="book-overlay-meta">${habis ? 'Stok sedang habis' : `Tersedia ${escapeHtml(tersedia)} dari ${escapeHtml(b.stok)} eksemplar`}</span>
            </div>
            <span class="book-stok-badge${habis ? ' out' : ''}">${habis ? 'Stok Habis' : `Tersedia ${escapeHtml(tersedia)}/${escapeHtml(b.stok)}`}</span>
          </div>
          <div class="book-body">
            <div class="book-kicker">
              <span class="${kategoriClass(b.kategori)}">${escapeHtml(b.kategori)}</span>
              <span class="book-code">${escapeHtml(b.kode_buku)}</span>
            </div>
            <h3 class="book-title">${escapeHtml(b.judul)}</h3>
            <p class="book-author">${escapeHtml(b.penulis)}</p>
            <div class="book-details">
              <p class="book-meta">
                <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
                ${escapeHtml(b.penerbit)} &middot; ${escapeHtml(b.tahun_terbit)}
              </p>
            </div>
            ${
              canEdit
                ? `<div class="book-actions">
                    <button class="btn btn-secondary btn-sm" onclick="editBuku(${b.id})">Edit</button>
                    <button class="btn btn-danger btn-sm" data-judul="${escapeHtml(b.judul)}" onclick="hapusBuku(${b.id}, this.dataset.judul)">Hapus</button>
                   </div>`
                : isAnggota
                  ? `<div class="book-actions">
                      <button class="btn btn-primary btn-sm" ${habis ? 'disabled' : ''} data-judul="${escapeHtml(b.judul)}" onclick="ajukanPinjam(${b.id}, this.dataset.judul)">
                        ${habis ? 'Stok Habis' : 'Ajukan Pinjaman'}
                      </button>
                     </div>`
                  : ''
            }
          </div>
        </article>`;
      })
      .join('');
  } catch (err) {
    if (requestId !== bukuRequestSeq) return;
    if (countEl) countEl.textContent = '';
    grid.innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
  }
}

window.ajukanPinjam = async function (bukuId, judul) {
  if (!confirm(`Ajukan peminjaman untuk buku "${judul}"?`)) return;
  try {
    const res = await api('/api/peminjaman/ajukan', {
      method: 'POST',
      body: JSON.stringify({ buku_id: bukuId }),
    });
    showAlert(res.message);
    fetchBuku();
  } catch (err) {
    showAlert(err.message, 'error');
  }
};

let searchTimer = null;
document.getElementById('searchBuku').addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(fetchBuku, 180);
});
document.getElementById('kategoriFilter').addEventListener('change', () => {
  clearTimeout(searchTimer);
  fetchBuku();
});

document.getElementById('btnTambahBuku').addEventListener('click', () => {
  document.getElementById('bukuForm').reset();
  document.getElementById('bukuId').value = '';
  document.getElementById('bukuModalTitle').textContent = 'Tambah Buku';
  document.getElementById('bukuModal').classList.remove('hidden');
});

window.editBuku = async function (id) {
  try {
    const res = await api(`/api/buku/${id}`);
    const b = res.data;
    document.getElementById('bukuId').value = b.id;
    document.getElementById('kode_buku').value = b.kode_buku;
    document.getElementById('judul').value = b.judul;
    document.getElementById('penulis').value = b.penulis;
    document.getElementById('penerbit').value = b.penerbit;
    document.getElementById('tahun_terbit').value = b.tahun_terbit;
    document.getElementById('kategori').value = b.kategori;
    document.getElementById('stok').value = b.stok;
    document.getElementById('cover_url').value = b.cover_url || '';
    document.getElementById('bukuModalTitle').textContent = 'Edit Buku';
    document.getElementById('bukuModal').classList.remove('hidden');
  } catch (err) {
    showAlert(err.message, 'error');
  }
};

window.hapusBuku = async function (id, judul) {
  if (!confirm(`Hapus buku "${judul}"?`)) return;
  try {
    const res = await api(`/api/buku/${id}`, { method: 'DELETE' });
    showAlert(res.message);
    fetchBuku();
  } catch (err) {
    showAlert(err.message, 'error');
  }
};

document.getElementById('bukuForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('bukuId').value;
  const payload = {
    kode_buku: document.getElementById('kode_buku').value,
    judul: document.getElementById('judul').value,
    penulis: document.getElementById('penulis').value,
    penerbit: document.getElementById('penerbit').value,
    tahun_terbit: Number(document.getElementById('tahun_terbit').value),
    kategori: document.getElementById('kategori').value,
    stok: Number(document.getElementById('stok').value),
    cover_url: document.getElementById('cover_url').value,
  };
  try {
    const res = await api(id ? `/api/buku/${id}` : '/api/buku', {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(payload),
    });
    closeAllModals();
    showAlert(res.message);
    fetchBuku();
  } catch (err) {
    showAlert(err.message, 'error');
  }
});

// --- RIWAYAT PINJAMAN (ANGGOTA) ---
async function fetchRiwayatSaya() {
  const tbody = document.getElementById('riwayatTableBody');
  try {
    const res = await api('/api/peminjaman/riwayat-saya');
    if (!res.data.length) {
      tbody.innerHTML = '<tr><td colspan="9" class="empty-state">Belum ada riwayat peminjaman.</td></tr>';
      return;
    }
    tbody.innerHTML = res.data
      .map(
        (r) => `
      <tr>
        <td>${escapeHtml(r.kode_pinjam)}</td>
        <td>${escapeHtml(r.judul)}</td>
        <td>${escapeHtml(r.kode_eksemplar)}</td>
        <td>${escapeHtml(r.tanggal_pinjam?.slice(0, 10))}</td>
        <td>${escapeHtml(r.tanggal_jatuh_tempo?.slice(0, 10))}</td>
        <td>${r.tanggal_kembali ? escapeHtml(r.tanggal_kembali.slice(0, 10)) : '-'}</td>
        <td><span class="${badgeClass(r.status)}">${escapeHtml(r.status)}</span></td>
        <td>${formatRp(r.total_denda)}</td>
        <td class="text-right">
          ${r.status === 'dipinjam'
            ? `<button class="btn btn-primary btn-sm" data-judul="${escapeHtml(r.judul)}" onclick="kembalikanBukuMandiri(${r.id}, this.dataset.judul)">Kembalikan</button>`
            : '-'}
        </td>
      </tr>`
      )
      .join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="9" class="empty-state">${escapeHtml(err.message)}</td></tr>`;
  }
}

window.kembalikanBukuMandiri = async function (peminjamanId, judul) {
  if (!confirm(`Kembalikan buku "${judul}" sekarang?`)) return;
  try {
    const res = await api(`/api/pengembalian/mandiri/${peminjamanId}`, { method: 'POST' });
    showAlert(res.message);
    fetchRiwayatSaya();
    fetchBuku();
  } catch (err) {
    showAlert(err.message, 'error');
  }
};

// --- PEMINJAMAN ---
async function loadPeminjamanTab() {
  try {
    const [angRes, eksRes, aktifRes] = await Promise.all([
      api('/api/anggota'),
      api('/api/peminjaman/eksemplar-tersedia'),
      api('/api/peminjaman?status=dipinjam'),
    ]);

    document.getElementById('pinjamAnggota').innerHTML =
      '<option value="">-- Pilih Anggota --</option>' +
      angRes.data.map((a) => `<option value="${a.id}">${escapeHtml(a.kode_anggota)} - ${escapeHtml(a.nama)}</option>`).join('');

    document.getElementById('pinjamEksemplar').innerHTML =
      '<option value="">-- Pilih Eksemplar --</option>' +
      eksRes.data.map((e) => `<option value="${e.id}">${escapeHtml(e.kode_eksemplar)} - ${escapeHtml(e.judul)}</option>`).join('');

    const tbody = document.getElementById('pinjamAktifBody');
    if (!aktifRes.data.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty-state">Tidak ada peminjaman aktif.</td></tr>';
    } else {
      tbody.innerHTML = aktifRes.data
        .map(
          (p) => `
        <tr>
          <td><strong>${escapeHtml(p.kode_pinjam)}</strong></td>
          <td>${escapeHtml(p.nama_anggota)}</td>
          <td>${escapeHtml(p.judul_buku)}</td>
          <td>${escapeHtml(p.kode_eksemplar)}</td>
          <td>${escapeHtml(p.tanggal_pinjam?.slice(0, 10))}</td>
          <td>${escapeHtml(p.tanggal_jatuh_tempo?.slice(0, 10))}</td>
          <td class="text-right">
            <button class="btn btn-secondary btn-sm" onclick="perpanjangPinjam(${p.id})">Perpanjang</button>
          </td>
        </tr>`
        )
        .join('');
    }
  } catch (err) {
    showAlert(err.message, 'error');
  }
}

document.getElementById('formPeminjaman').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const res = await api('/api/peminjaman', {
      method: 'POST',
      body: JSON.stringify({
        anggota_id: document.getElementById('pinjamAnggota').value,
        eksemplar_id: document.getElementById('pinjamEksemplar').value,
      }),
    });
    showAlert(res.message);
    const d = res.data;
    document.getElementById('buktiPinjamDetail').innerHTML = `
      <div class="receipt-item">
        <span class="receipt-label">Kode Pinjam</span>
        <span class="receipt-value">${escapeHtml(d.kode_pinjam)}</span>
      </div>
      <div class="receipt-item">
        <span class="receipt-label">Anggota</span>
        <span class="receipt-value">${escapeHtml(d.kode_anggota)} - ${escapeHtml(d.nama_anggota)}</span>
      </div>
      <div class="receipt-item">
        <span class="receipt-label">Buku</span>
        <span class="receipt-value">${escapeHtml(d.judul_buku)} (${escapeHtml(d.kode_eksemplar)})</span>
      </div>
      <div class="receipt-item">
        <span class="receipt-label">Jatuh Tempo</span>
        <span class="receipt-value">${escapeHtml(d.tanggal_jatuh_tempo?.slice(0, 10))}</span>
      </div>
    `;
    document.getElementById('buktiPinjamCard').classList.remove('hidden');
    loadPeminjamanTab();
  } catch (err) {
    showAlert(err.message, 'error');
  }
});

window.perpanjangPinjam = async function (id) {
  try {
    const res = await api(`/api/peminjaman/${id}/perpanjang`, { method: 'POST' });
    showAlert(res.message);
    loadPeminjamanTab();
  } catch (err) {
    showAlert(err.message, 'error');
  }
};

// --- PENGEMBALIAN & DENDA ---
async function loadPengembalianTab() {
  document.getElementById('rincianKembaliBox').classList.add('hidden');
  try {
    const res = await api('/api/peminjaman?status=dipinjam');
    document.getElementById('kembaliTransaksi').innerHTML =
      '<option value="">-- Pilih Transaksi Aktif --</option>' +
      res.data
        .map((p) => `<option value="${p.id}">${escapeHtml(p.kode_pinjam)} | ${escapeHtml(p.nama_anggota)} | ${escapeHtml(p.kode_eksemplar)} - ${escapeHtml(p.judul_buku)}</option>`)
        .join('');
  } catch (err) {
    showAlert(err.message, 'error');
  }
}

document.getElementById('kembaliTransaksi').addEventListener('change', async (e) => {
  const id = e.target.value;
  if (!id) {
    document.getElementById('rincianKembaliBox').classList.add('hidden');
    return;
  }
  try {
    const res = await api(`/api/pengembalian/hitung/${id}`);
    currentKembaliData = res.data;
    document.getElementById('rkAnggota').textContent = currentKembaliData.nama_anggota;
    document.getElementById('rkBuku').textContent = `${currentKembaliData.judul_buku} (${currentKembaliData.kode_eksemplar})`;
    document.getElementById('rkJatuhTempo').textContent = currentKembaliData.tanggal_jatuh_tempo?.slice(0, 10);
    document.getElementById('rkTerlambat').textContent = currentKembaliData.hari_terlambat;
    document.getElementById('rkKondisi').value = 'baik';
    updateTotalDendaPreview();
    document.getElementById('rincianKembaliBox').classList.remove('hidden');
  } catch (err) {
    showAlert(err.message, 'error');
  }
});

function updateTotalDendaPreview() {
  if (!currentKembaliData) return;
  const kondisi = document.getElementById('rkKondisi').value;
  let dendaKondisi = 0;
  if (kondisi === 'rusak') dendaKondisi = currentKembaliData.denda_rusak;
  if (kondisi === 'hilang') dendaKondisi = currentKembaliData.denda_hilang;
  const total = currentKembaliData.denda_terlambat + dendaKondisi;
  document.getElementById('rkTotalDenda').textContent = formatRp(total);
}

document.getElementById('rkKondisi').addEventListener('change', updateTotalDendaPreview);

document.getElementById('btnProsesKembali').addEventListener('click', async () => {
  if (!currentKembaliData) return;
  try {
    const res = await api('/api/pengembalian', {
      method: 'POST',
      body: JSON.stringify({
        peminjaman_id: currentKembaliData.id,
        kondisi_kembali: document.getElementById('rkKondisi').value,
        status_bayar: 'lunas',
      }),
    });
    showAlert(`${res.message} Total Denda: ${formatRp(res.data.total_denda)}`);
    loadPengembalianTab();
  } catch (err) {
    showAlert(err.message, 'error');
  }
});

// --- KELOLA ANGGOTA ---
async function fetchAnggota() {
  const tbody = document.getElementById('anggotaTableBody');
  try {
    const res = await api('/api/anggota');
    if (!res.data.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-state">Belum ada data anggota.</td></tr>';
      return;
    }
    tbody.innerHTML = res.data
      .map(
        (a) => `
      <tr>
        <td><strong>${escapeHtml(a.kode_anggota)}</strong></td>
        <td>${escapeHtml(a.nama)}</td>
        <td>${escapeHtml(a.email)}</td>
        <td>${escapeHtml(a.no_hp)}</td>
        <td><span class="${badgeClass(a.status)}">${escapeHtml(a.status)}</span></td>
        <td class="text-right">
          <button class="btn btn-danger btn-sm" data-nama="${escapeHtml(a.nama)}" onclick="hapusAnggota(${a.id}, this.dataset.nama)">Hapus</button>
        </td>
      </tr>`
      )
      .join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-state">${escapeHtml(err.message)}</td></tr>`;
  }
}

document.getElementById('btnTambahAnggota').addEventListener('click', () => {
  document.getElementById('anggotaForm').reset();
  document.getElementById('anggotaId').value = '';
  document.getElementById('anggotaModal').classList.remove('hidden');
});

document.getElementById('anggotaForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const res = await api('/api/anggota', {
      method: 'POST',
      body: JSON.stringify({
        kode_anggota: document.getElementById('angKode').value,
        nama: document.getElementById('angNama').value,
        email: document.getElementById('angEmail').value,
        no_hp: document.getElementById('angHp').value,
        status: document.getElementById('angStatus').value,
      }),
    });
    closeAllModals();
    showAlert(res.message);
    fetchAnggota();
  } catch (err) {
    showAlert(err.message, 'error');
  }
});

window.hapusAnggota = async function (id, nama) {
  if (!confirm(`Hapus anggota "${nama}"?`)) return;
  try {
    const res = await api(`/api/anggota/${id}`, { method: 'DELETE' });
    showAlert(res.message);
    fetchAnggota();
  } catch (err) {
    showAlert(err.message, 'error');
  }
};

// --- LAPORAN ---
async function fetchLaporan() {
  try {
    const res = await api('/api/laporan');
    const r = res.data.ringkasan;
    document.getElementById('laporanStats').innerHTML = `
      <div class="stat-card">
        <span class="stat-icon"><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg></span>
        <div><span class="stat-label">Total Judul Buku</span><strong class="stat-value">${r.total_judul}</strong></div>
      </div>
      <div class="stat-card stat-green">
        <span class="stat-icon"><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg></span>
        <div><span class="stat-label">Eksemplar Tersedia / Total</span><strong class="stat-value">${r.eksemplar_tersedia} / ${r.total_eksemplar}</strong></div>
      </div>
      <div class="stat-card stat-amber">
        <span class="stat-icon"><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg></span>
        <div><span class="stat-label">Sedang Dipinjam</span><strong class="stat-value">${r.sedang_dipinjam}</strong></div>
      </div>
      <div class="stat-card stat-rose">
        <span class="stat-icon"><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg></span>
        <div><span class="stat-label">Total Denda Terkumpul</span><strong class="stat-value">${formatRp(r.total_denda)}</strong></div>
      </div>
    `;
    const tbody = document.getElementById('laporanDendaBody');
    if (!res.data.denda.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-state">Belum ada data denda.</td></tr>';
    } else {
      tbody.innerHTML = res.data.denda
        .map(
          (d) => `
        <tr>
          <td>${escapeHtml(d.kode_pinjam)}</td>
          <td>${escapeHtml(d.nama_anggota)}</td>
          <td>${escapeHtml(d.judul_buku)}</td>
          <td>${escapeHtml(d.hari_terlambat)} hari</td>
          <td>${formatRp(d.total_denda)}</td>
          <td><span class="${badgeClass(d.status_bayar)}">${escapeHtml(d.status_bayar)}</span></td>
        </tr>`
        )
        .join('');
    }
  } catch (err) {
    showAlert(err.message, 'error');
  }
}

// --- ADMIN ---
async function loadAdminTab() {
  try {
    const [atRes, usrRes] = await Promise.all([api('/api/admin/aturan'), api('/api/admin/pengguna')]);
    if (atRes.data) {
      document.getElementById('atMaksPinjam').value = atRes.data.maks_pinjam;
      document.getElementById('atLamaPinjam').value = atRes.data.lama_pinjam_hari;
      document.getElementById('atTarifDenda').value = atRes.data.tarif_denda_per_hari;
      document.getElementById('atDendaRusak').value = atRes.data.denda_rusak;
      document.getElementById('atDendaHilang').value = atRes.data.denda_hilang;
    }
    const tbody = document.getElementById('penggunaTableBody');
    tbody.innerHTML = usrRes.data
      .map(
        (u) => `
      <tr>
        <td><strong>${escapeHtml(u.username)}</strong></td>
        <td>${escapeHtml(u.nama_lengkap)}</td>
        <td>${escapeHtml(u.email)}</td>
        <td><span class="${badgeClass(u.role)}">${escapeHtml(u.role)}</span></td>
        <td><span class="${badgeClass(u.status)}">${escapeHtml(u.status)}</span></td>
        <td class="text-right">
          <button class="btn btn-secondary btn-sm" onclick="toggleUserStatus(${u.id}, '${u.status === 'aktif' ? 'nonaktif' : 'aktif'}')">
            ${u.status === 'aktif' ? 'Nonaktifkan' : 'Aktifkan'}
          </button>
        </td>
      </tr>`
      )
      .join('');
  } catch (err) {
    showAlert(err.message, 'error');
  }
}

document.getElementById('formAturan').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const res = await api('/api/admin/aturan', {
      method: 'PUT',
      body: JSON.stringify({
        maks_pinjam: document.getElementById('atMaksPinjam').value,
        lama_pinjam_hari: document.getElementById('atLamaPinjam').value,
        tarif_denda_per_hari: document.getElementById('atTarifDenda').value,
        denda_rusak: document.getElementById('atDendaRusak').value,
        denda_hilang: document.getElementById('atDendaHilang').value,
      }),
    });
    showAlert(res.message);
  } catch (err) {
    showAlert(err.message, 'error');
  }
});

document.getElementById('btnTambahPengguna').addEventListener('click', () => {
  document.getElementById('penggunaForm').reset();
  document.getElementById('penggunaModal').classList.remove('hidden');
});

document.getElementById('penggunaForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const res = await api('/api/admin/pengguna', {
      method: 'POST',
      body: JSON.stringify({
        nama_lengkap: document.getElementById('usrNama').value,
        username: document.getElementById('usrUsername').value,
        email: document.getElementById('usrEmail').value,
        password: document.getElementById('usrPassword').value,
        role: document.getElementById('usrRole').value,
      }),
    });
    closeAllModals();
    showAlert(res.message);
    loadAdminTab();
  } catch (err) {
    showAlert(err.message, 'error');
  }
});

window.toggleUserStatus = async function (id, status) {
  try {
    const res = await api(`/api/admin/pengguna/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    showAlert(res.message);
    loadAdminTab();
  } catch (err) {
    showAlert(err.message, 'error');
  }
};

function getPageMode() {
  const p = new URLSearchParams(window.location.search).get('page');
  return p === 'katalog' ? 'katalog' : 'home';
}

function defaultTabForRole(role) {
  if (role === 'admin') return 'peminjaman';
  if (role === 'pustakawan') return 'peminjaman';
  if (role === 'anggota') return 'riwayat';
  return 'katalog';
}

function applyPageMode() {
  const mode = getPageMode();
  const landing = document.getElementById('landingPage');
  const appPage = document.getElementById('appPage');
  const isGuest = !currentUser;
  const kategoriParam = new URLSearchParams(window.location.search).get('kategori');
  if (kategoriParam) {
    const sel = document.getElementById('kategoriFilter');
    if (sel && Array.from(sel.options).some((o) => o.value === kategoriParam)) {
      sel.value = kategoriParam;
    }
  }

  if (isGuest) {
    if (mode === 'katalog') {
      if (landing) landing.classList.add('hidden');
      if (appPage) appPage.classList.remove('hidden');
      const topbar = document.querySelector('.catalog-topbar');
      if (topbar) topbar.classList.remove('hidden');
      const pageLabel = document.getElementById('catalogPageLabel');
      if (pageLabel) pageLabel.textContent = 'Katalog Buku';
      const navWrap = document.querySelector('.nav-wrap');
      if (navWrap) navWrap.classList.add('hidden');
      switchTab('katalog');
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    if (landing) landing.classList.remove('hidden');
    if (appPage) appPage.classList.add('hidden');
    return;
  }

  // Logged-in: landing is front-page only
  if (landing) landing.classList.add('hidden');
  if (appPage) appPage.classList.remove('hidden');
  const pageLabel = document.getElementById('catalogPageLabel');
  if (pageLabel) pageLabel.textContent = currentUser.role === 'admin' ? 'Dasbor Admin' : (currentUser.role === 'pustakawan' ? 'Dasbor Pustakawan' : 'Dasbor Anggota');
  const target = (mode === 'katalog' && currentUser.role !== 'admin') ? 'katalog' : defaultTabForRole(currentUser.role);
  switchTab(target);
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function heroGoTab(tab) {
  if (!currentUser) {
    if (tab === 'katalog') {
      window.location.href = 'index.html?page=katalog';
      return;
    }
    document.getElementById('loginModal').classList.remove('hidden');
    return;
  }
  if (tab === 'katalog' && currentUser.role !== 'admin') {
    switchTab('katalog');
    window.scrollTo({ top: 0, behavior: 'auto' });
    return;
  }
  const tabBtn = document.querySelector(`.tab-btn[data-tab="${tab}"]`);
  if (!tabBtn || tabBtn.classList.contains('hidden')) {
    showAlert('Fitur ini tidak tersedia untuk peran Anda.', 'error');
    return;
  }
  switchTab(tab);
  window.scrollTo({ top: 0, behavior: 'auto' });
}

document.querySelectorAll('[data-hero-tab]').forEach((el) => {
  el.addEventListener('click', () => heroGoTab(el.dataset.heroTab));
});

const heroCtaLogin = document.getElementById('heroCtaLogin');
if (heroCtaLogin) {
  heroCtaLogin.addEventListener('click', () => {
    if (currentUser) {
      window.location.href = 'index.html';
    } else {
      document.getElementById('loginModal').classList.remove('hidden');
    }
  });
}

const heroCtaKatalog = document.getElementById('heroCtaKatalog');
if (heroCtaKatalog) {
  heroCtaKatalog.addEventListener('click', () => {
    window.location.href = 'index.html?page=katalog';
  });
}

const showcasePills = Array.from(document.querySelectorAll('.pill[data-pill]'));
const showcaseCards = Array.from(document.querySelectorAll('.show-card[data-category]'));
let showcaseIndex = 0;
let showcaseTimer = null;

function setShowcaseActive(index) {
  if (!showcasePills.length) return;
  showcaseIndex = (index + showcasePills.length) % showcasePills.length;
  const activeKat = showcasePills[showcaseIndex].dataset.pill;
  showcasePills.forEach((p, i) => p.classList.toggle('active', i === showcaseIndex));
  showcaseCards.forEach((card) => {
    const on = card.dataset.category === activeKat;
    card.classList.toggle('is-active', on);
    card.classList.toggle('is-dimmed', !on);
  });
}

function startShowcaseAuto() {
  if (showcaseTimer || showcasePills.length < 2) return;
  showcaseTimer = setInterval(() => setShowcaseActive(showcaseIndex + 1), 2600);
}

function stopShowcaseAuto() {
  if (!showcaseTimer) return;
  clearInterval(showcaseTimer);
  showcaseTimer = null;
}

if (showcasePills.length) {
  setShowcaseActive(0);
  startShowcaseAuto();
  const heroShowcase = document.querySelector('.hero-showcase');
  if (heroShowcase) {
    heroShowcase.addEventListener('mouseenter', stopShowcaseAuto);
    heroShowcase.addEventListener('mouseleave', startShowcaseAuto);
  }
}

showcasePills.forEach((pill, i) => {
  pill.addEventListener('click', () => {
    const kat = pill.dataset.pill;
    if (window.matchMedia('(pointer: coarse)').matches && showcaseIndex !== i) {
      setShowcaseActive(i);
      stopShowcaseAuto();
      startShowcaseAuto();
      return;
    }
    window.location.href = `index.html?page=katalog&kategori=${encodeURIComponent(kat)}`;
  });
});

showcaseCards.forEach((card, i) => {
  card.style.cursor = 'pointer';
  card.addEventListener('click', () => {
    const kat = card.dataset.category;
    window.location.href = `index.html?page=katalog&kategori=${encodeURIComponent(kat)}`;
  });
});

window.addEventListener('popstate', () => { if (!currentUser) applyPageMode(); });

loadCurrentUser();

// 3D button press feedback (mouse, touch, keyboard)
document.addEventListener('pointerdown', (e) => {
  const btn = e.target.closest('.btn');
  if (btn && !btn.disabled) btn.classList.add('is-down');
});
['pointerup', 'pointercancel'].forEach((ev) => {
  document.addEventListener(ev, () => {
    document.querySelectorAll('.btn.is-down').forEach((b) => b.classList.remove('is-down'));
  });
});
document.addEventListener('keydown', (e) => {
  const btn = e.target.closest('.btn');
  if (!btn || btn.disabled) return;
  if (e.key === ' ' && !e.repeat) btn.classList.add('is-down');
  if (e.key === 'Enter' && !e.repeat) {
    btn.classList.add('is-down');
    setTimeout(() => btn.classList.remove('is-down'), 110);
  }
});
document.addEventListener('keyup', (e) => {
  if (e.key === ' ') {
    document.querySelectorAll('.btn.is-down').forEach((b) => b.classList.remove('is-down'));
  }
});
