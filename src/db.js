const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL && !process.env.DATABASE_URL.includes('localhost')
    ? { rejectUnauthorized: false }
    : false,
});

function toPgPlaceholders(sql) {
  let idx = 0;
  return sql.replace(/\?/g, () => `$${++idx}`);
}

async function query(sql, params = []) {
  const res = await pool.query(toPgPlaceholders(sql), params);
  return [res.rows, res];
}

async function getConnection() {
  const client = await pool.connect();
  return {
    query: async (sql, params = []) => {
      const res = await client.query(toPgPlaceholders(sql), params);
      return [res.rows, res];
    },
    beginTransaction: () => client.query('BEGIN'),
    commit: () => client.query('COMMIT'),
    rollback: () => client.query('ROLLBACK'),
    release: () => client.release(),
  };
}

module.exports = { query, getConnection, pool };
