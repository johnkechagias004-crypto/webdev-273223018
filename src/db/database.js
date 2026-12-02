import pkg from 'pg';
const { Pool } = pkg;
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let poolInstance = null;
let sqlitePoolInstance = null;

class SqlitePoolMock {
  constructor() {
    this.db = new DatabaseSync(':memory:');
    this._connectedClient = true;
  }

  async query(text, params = []) {
    let sql = text;
    const p = params || [];
    let i = 0;
    sql = sql.replace(/\$\d+/g, () => {
      i++;
      return '?';
    });

    sql = sql.replace(/SERIAL PRIMARY KEY/gi, 'INTEGER PRIMARY KEY AUTOINCREMENT');
    sql = sql.replace(/TIMESTAMP DEFAULT CURRENT_TIMESTAMP/gi, 'DATETIME DEFAULT CURRENT_TIMESTAMP');
    sql = sql.replace(/TRUNCATE\s+([a-zA-Z0-9_]+)(?:\s+RESTART IDENTITY CASCADE)?/gi, 'DELETE FROM $1;');

    const upper = sql.trim().toUpperCase();
    const hasReturning = /RETURNING/i.test(sql);
    let querySql = sql;
    let returningCol = 'id';
    if (hasReturning) {
      const parts = sql.split(/RETURNING/i);
      querySql = parts[0].trim();
      returningCol = parts[1].trim().toLowerCase();
    }

    try {
      if (upper.startsWith('SELECT')) {
        const stmt = this.db.prepare(querySql);
        const rows = stmt.all(...p);
        return { rows, rowCount: rows.length };
      } else if (upper.startsWith('INSERT')) {
        const stmt = this.db.prepare(querySql);
        const result = stmt.run(...p);
        let rows = [];
        if (hasReturning) {
          rows = [{ [returningCol]: Number(result.lastInsertRowid) }];
        }
        return { rows, rowCount: result.changes };
      } else if (upper.startsWith('UPDATE') || upper.startsWith('DELETE')) {
        const stmt = this.db.prepare(querySql);
        const result = stmt.run(...p);
        let rows = [];
        if (hasReturning) {
          rows = [{ [returningCol]: Number(result.lastInsertRowid) }];
        }
        return { rows, rowCount: result.changes };
      } else if (upper === 'BEGIN' || upper === 'COMMIT' || upper === 'ROLLBACK') {
        return { rows: [], rowCount: 0 };
      } else {
        this.db.exec(sql);
        return { rows: [], rowCount: 0 };
      }
    } catch (err) {
      throw err;
    }
  }

  async connect() {
    return this;
  }

  release() {}

  async end() {}
}

export function getDatabase(connectionString = null) {
  if (process.env.NODE_ENV === 'test' && !process.env.TEST_DATABASE_URL) {
    if (!sqlitePoolInstance) {
      sqlitePoolInstance = new SqlitePoolMock();
    }
    return sqlitePoolInstance;
  }

  if (poolInstance && !connectionString) {
    return poolInstance;
  }

  let connStr = connectionString;
  if (connectionString === ':memory:' || connectionString === 'memory' || process.env.NODE_ENV === 'test') {
    connStr = process.env.TEST_DATABASE_URL;
    if (!connStr) {
      if (!sqlitePoolInstance) {
        sqlitePoolInstance = new SqlitePoolMock();
      }
      return sqlitePoolInstance;
    }
  } else {
    connStr = connectionString || process.env.DATABASE_URL;
  }

  if (!connStr) {
    throw new Error('DATABASE_URL environment variable is not defined');
  }

  const pool = new Pool({
    connectionString: connStr,
    ssl: connStr.includes('localhost') || connStr.includes('127.0.0.1') ? false : { rejectUnauthorized: false }
  });

  if (!connectionString) {
    poolInstance = pool;
  }

  return pool;
}

export async function runMigrations(dbPool = null) {
  const pool = dbPool || getDatabase();
  const migrationsDir = path.join(__dirname, 'migrations');
  if (fs.existsSync(migrationsDir)) {
    const files = fs.readdirSync(migrationsDir).filter(f => f.endsWith('.sql')).sort();
    for (const file of files) {
      const migrationPath = path.join(migrationsDir, file);
      let migrationSql = fs.readFileSync(migrationPath, 'utf8');
      await pool.query(migrationSql);
    }
  }
}

export async function closeDatabase() {
  if (poolInstance) {
    await poolInstance.end();
    poolInstance = null;
  }
  if (sqlitePoolInstance) {
    sqlitePoolInstance = null;
  }
}
