const mysql = require('mysql2/promise');

const connUrl = process.env.MYSQL_URL || process.env.DATABASE_URL;
const base = {
  dateStrings: true,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
};

const pool = connUrl
  ? mysql.createPool({ uri: connUrl, ...base, ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : undefined })
  : mysql.createPool({
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'db_siperpus',
      ...base,
    });

module.exports = pool;
