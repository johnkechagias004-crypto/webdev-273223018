import { getDatabase } from '../db/database.js';

export async function createUser(email, passwordHash = null, db = null) {
  const database = db || getDatabase();
  const res = await database.query(
    'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id',
    [email, passwordHash]
  );
  return Number(res.rows[0].id);
}

export async function findUserByEmail(email, db = null) {
  const database = db || getDatabase();
  const res = await database.query('SELECT * FROM users WHERE email = $1', [email]);
  return res.rows[0];
}

export async function findUserById(id, db = null) {
  const database = db || getDatabase();
  const res = await database.query('SELECT * FROM users WHERE id = $1', [id]);
  return res.rows[0];
}

export async function createAuthProvider(userId, provider, providerUserId, verified = 1, db = null) {
  const database = db || getDatabase();
  const res = await database.query(
    'INSERT INTO auth_providers (user_id, provider, provider_user_id, verified) VALUES ($1, $2, $3, $4) RETURNING id',
    [userId, provider, providerUserId, verified ? 1 : 0]
  );
  return Number(res.rows[0].id);
}

export async function findAuthProvider(provider, providerUserId, db = null) {
  const database = db || getDatabase();
  const res = await database.query(
    'SELECT * FROM auth_providers WHERE provider = $1 AND provider_user_id = $2',
    [provider, providerUserId]
  );
  return res.rows[0];
}

export async function getAuthProvidersForUser(userId, db = null) {
  const database = db || getDatabase();
  const res = await database.query('SELECT * FROM auth_providers WHERE user_id = $1', [userId]);
  return res.rows;
}
