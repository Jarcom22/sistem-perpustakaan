const db = require('../db');
const { parseCookies, verifySession } = require('../utils/auth');

async function attachUser(req, res, next) {
  try {
    const cookies = parseCookies(req.headers.cookie || '');
    const token = cookies.perpus_session;
    const session = token ? verifySession(token) : null;

    if (!session || !session.id) {
      req.user = null;
    } else {
      const [rows] = await db.query(
        'SELECT id, username, email, nama_lengkap, role, status FROM pengguna WHERE id = ? LIMIT 1',
        [session.id]
      );
      const user = rows[0];
      req.user = user && user.status === 'aktif' ? user : null;
    }
  } catch (err) {
    console.error('Error attachUser:', err);
    req.user = null;
  }
  next();
}

function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
  }
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Anda tidak memiliki hak akses untuk fitur ini.' });
    }
    next();
  };
}

module.exports = { attachUser, requireAuth, requireRole };
