import { getDatabase } from '../db/database.js';

export async function createClub(title, category, description, ownerId, db = null) {
  const database = db || getDatabase();
  const res = await database.query(
    'INSERT INTO clubs (title, category, description, owner_id) VALUES ($1, $2, $3, $4) RETURNING id',
    [title, category, description, ownerId]
  );
  return Number(res.rows[0].id);
}

export async function listClubs(filters = {}, db = null) {
  const database = db || getDatabase();
  let query = 'SELECT c.*, u.email as owner_email FROM clubs c JOIN users u ON c.owner_id = u.id';
  const params = [];
  if (filters.category) {
    params.push(filters.category);
    query += ' WHERE c.category = $1';
  }
  query += ' ORDER BY c.created_at DESC';
  const res = await database.query(query, params);
  return res.rows;
}

export async function findClubById(id, db = null) {
  const database = db || getDatabase();
  const res = await database.query(
    'SELECT c.*, u.email as owner_email FROM clubs c JOIN users u ON c.owner_id = u.id WHERE c.id = $1',
    [Number(id)]
  );
  return res.rows[0];
}
