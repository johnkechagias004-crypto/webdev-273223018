import pkg from 'pg';
const { Pool } = pkg;
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let poolInstance = null;

export function getDatabase(connectionString = null) {
  if (poolInstance && !connectionString) {
    return poolInstance;
  }

  let connStr = connectionString;
  if (connectionString === ':memory:' || connectionString === 'memory' || process.env.NODE_ENV === 'test') {
    connStr = process.env.TEST_DATABASE_URL;
    if (!connStr) {
      throw new Error('TEST_DATABASE_URL environment variable is required for tests');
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
  const migrationPath = path.join(__dirname, 'migrations/001_initial.sql');
  if (fs.existsSync(migrationPath)) {
    const migrationSql = fs.readFileSync(migrationPath, 'utf8');
    await pool.query(migrationSql);
  }
}

export async function closeDatabase() {
  if (poolInstance) {
    await poolInstance.end();
    poolInstance = null;
  }
}
