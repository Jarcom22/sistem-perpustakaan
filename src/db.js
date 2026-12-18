const connStr = process.env.DATABASE_URL || process.env.SUPABASE_DB_URL || '';
const useMysql = process.env.DB_CLIENT === 'mysql' || /^mysql/i.test(connStr) || (!connStr && String(process.env.DB_PORT) === '3306');

if (useMysql) {
  const mysql = require('mysql2/promise');
  const base = { dateStrings: true, waitForConnections: true, connectionLimit: 10, queueLimit: 0 };
  const pool = /^mysql/i.test(connStr)
    ? mysql.createPool({ uri: connStr, ...base })
    : mysql.createPool({
        host: process.env.DB_HOST || 'localhost',
        port: Number(process.env.DB_PORT) || 3306,
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || '',
        database: process.env.DB_NAME || 'db_siperpus',
        ...base,
      });
  module.exports = pool;
  return;
}

const { Pool, types } = require('pg');

types.setTypeParser(1082, (v) => v);
types.setTypeParser(1114, (v) => (v ? v.replace(' ', 'T') : v));
types.setTypeParser(1184, (v) => (v ? v.replace(' ', 'T') : v));
types.setTypeParser(20, (v) => parseInt(v, 10));

const pool = new Pool(
  connStr
    ? { connectionString: connStr, ssl: process.env.DB_SSL === 'false' ? false : { rejectUnauthorized: false } }
    : {
        host: process.env.DB_HOST || 'localhost',
        port: Number(process.env.DB_PORT) || 5432,
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD || '',
        database: process.env.DB_NAME || 'db_siperpus',
      }
);

function convertSql(sql, params) {
  let s = sql;
  const hadIgnore = /INSERT\s+IGNORE\s+INTO/i.test(s);
  s = s.replace(/INSERT\s+IGNORE\s+INTO/gi, 'INSERT INTO');
  s = s.replace(/\bCURDATE\(\)/gi, 'CURRENT_DATE');
  s = s.replace(/DATE_ADD\(\s*(CURRENT_DATE|[a-zA-Z_][\w.]*)\s*,\s*INTERVAL\s+(\?|\$\d+)\s+DAY\s*\)/gi, "(($1) + (($2)::int * INTERVAL '1 day'))::date");
  s = s.replace(/DATEDIFF\(\s*CURRENT_DATE\s*,\s*([^)]+?)\s*\)/gi, '(CURRENT_DATE - ($1)::date)');
  s = s.replace(/ON\s+DUPLICATE\s+KEY\s+UPDATE\s+([\s\S]+)$/i, (m, body) => {
    const cols = [];
    const re = /(\w+)\s*=\s*VALUES\(\s*(\w+)\s*\)/gi;
    let mm;
    while ((mm = re.exec(body))) cols.push(`${mm[1]} = EXCLUDED.${mm[2]}`);
    return cols.length ? `ON CONFLICT (id) DO UPDATE SET ${cols.join(', ')}` : m;
  });
  const outParams = [];
  let i = 0;
  s = s.replace(/\?/g, () => {
    const p = params[i++];
    if (Array.isArray(p)) {
      const keys = p.map((v) => { outParams.push(v); return `$${outParams.length}`; });
      return keys.length ? keys.join(', ') : 'NULL';
    }
    outParams.push(p);
    return `$${outParams.length}`;
  });
  if (/^\s*INSERT\s+INTO/i.test(s) && !/RETURNING/i.test(s)) s = s + ' RETURNING id';
  if (hadIgnore && !/ON CONFLICT/i.test(s)) s = s.replace(/(RETURNING\s+id\s*)$/i, 'ON CONFLICT DO NOTHING $1');
  return { sql: s, params: outParams };
}

async function query(text, params = []) {
  const { sql, params: p } = convertSql(text, params);
  const res = await pool.query(sql, p);
  const isSelect = /^\s*(SELECT|WITH|SHOW|VALUES)\b/i.test(text);
  if (isSelect) return [res.rows];
  return [{ insertId: res.rows && res.rows[0] ? res.rows[0].id : undefined, affectedRows: res.rowCount || 0, rowCount: res.rowCount || 0 }];
}

async function getConnection() {
  const client = await pool.connect();
  return {
    async query(text, params = []) {
      const { sql, params: p } = convertSql(text, params);
      const res = await client.query(sql, p);
      const isSelect = /^\s*(SELECT|WITH|SHOW|VALUES)\b/i.test(text);
      if (isSelect) return [res.rows];
      return [{ insertId: res.rows && res.rows[0] ? res.rows[0].id : undefined, affectedRows: res.rowCount || 0, rowCount: res.rowCount || 0 }];
    },
    async beginTransaction() { await client.query('BEGIN'); },
    async commit() { await client.query('COMMIT'); },
    async rollback() { await client.query('ROLLBACK'); },
    release() { client.release(); },
  };
}

module.exports = { query, getConnection, pool };
