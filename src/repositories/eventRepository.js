import { getDatabase } from '../db/database.js';

export async function createEvent(clubId, title, summary, tags, capacity, ownerId, db = null) {
  const database = db || getDatabase();
  const res = await database.query(
    'INSERT INTO events (club_id, title, summary, tags, capacity, owner_id) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
    [Number(clubId), title, summary, tags, Number(capacity), Number(ownerId)]
  );
  return Number(res.rows[0].id);
}

export async function listEvents(filters = {}, user = null, db = null) {
  let actualUser = user;
  let actualDb = db;
  if (user && typeof user.query === 'function') {
    actualDb = user;
    actualUser = null;
  }
  const database = actualDb || getDatabase();
  let query = 'SELECT DISTINCT e.*, c.title as club_title, u.email as owner_email, (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) as registration_count FROM events e JOIN clubs c ON e.club_id = c.id JOIN users u ON e.owner_id = u.id';
  const params = [];
  const conditions = [];

  if (filters.clubId) {
    params.push(Number(filters.clubId));
    conditions.push(`e.club_id = $${params.length}`);
  }
  if (filters.search) {
    params.push(`%${filters.search}%`, `%${filters.search}%`);
    conditions.push(`(e.title LIKE $${params.length - 1} OR e.summary LIKE $${params.length})`);
  }
  if (filters.mine && actualUser && actualUser.id) {
    query += ' LEFT JOIN registrations reg ON reg.event_id = e.id';
    params.push(actualUser.id, actualUser.id);
    conditions.push(`(e.owner_id = $${params.length - 1} OR reg.user_id = $${params.length})`);
  }

  if (conditions.length > 0) {
    query += ' WHERE ' + conditions.join(' AND ');
  }

  query += ' ORDER BY e.created_at DESC';
  const res = await database.query(query, params);
  return res.rows;
}

export async function findEventById(id, db = null) {
  const database = db || getDatabase();
  const res = await database.query(
    'SELECT e.*, c.title as club_title, u.email as owner_email, (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) as registration_count FROM events e JOIN clubs c ON e.club_id = c.id JOIN users u ON e.owner_id = u.id WHERE e.id = $1',
    [Number(id)]
  );
  return res.rows[0];
}

export async function updateEvent(id, ownerId, data, db = null) {
  const database = db || getDatabase();
  const numericId = Number(id);
  const numericOwnerId = Number(ownerId);
  const event = await findEventById(numericId, database);
  if (!event || event.owner_id !== numericOwnerId) {
    return false;
  }

  const fields = [];
  const params = [];

  if (data.title !== undefined) {
    params.push(data.title);
    fields.push(`title = $${params.length}`);
  }
  if (data.summary !== undefined) {
    params.push(data.summary);
    fields.push(`summary = $${params.length}`);
  }
  if (data.tags !== undefined) {
    params.push(data.tags);
    fields.push(`tags = $${params.length}`);
  }
  if (data.capacity !== undefined) {
    const regCountRes = await database.query('SELECT COUNT(*) as count FROM registrations WHERE event_id = $1', [numericId]);
    const regCount = Number(regCountRes.rows[0].count);
    if (data.capacity < regCount) {
      throw new Error('Capacity cannot be below current registration count');
    }
    params.push(data.capacity);
    fields.push(`capacity = $${params.length}`);
  }

  if (fields.length === 0) {
    return true;
  }

  params.push(numericId);
  await database.query(`UPDATE events SET ${fields.join(', ')} WHERE id = $${params.length}`, params);
  return true;
}

export async function addRegistration(eventId, userId, db = null) {
  const database = db || getDatabase();
  const numericEventId = Number(eventId);
  const numericUserId = Number(userId);

  let client = database;
  let releaseClient = false;
  if (typeof database.connect === 'function' && !database._connectedClient) {
    client = await database.connect();
    releaseClient = true;
  }

  try {
    await client.query('BEGIN');

    const existingRes = await client.query('SELECT id FROM registrations WHERE event_id = $1 AND user_id = $2', [numericEventId, numericUserId]);
    if (existingRes.rows.length > 0) {
      await client.query('COMMIT');
      return Number(existingRes.rows[0].id);
    }

    const eventRes = await client.query('SELECT capacity FROM events WHERE id = $1', [numericEventId]);
    if (eventRes.rows.length === 0) {
      throw new Error('Event not found');
    }
    const event = eventRes.rows[0];

    const countRes = await client.query('SELECT COUNT(*) as count FROM registrations WHERE event_id = $1', [numericEventId]);
    const count = Number(countRes.rows[0].count);
    if (count >= event.capacity) {
      throw new Error('This event is full');
    }

    const insertRes = await client.query('INSERT INTO registrations (event_id, user_id) VALUES ($1, $2) RETURNING id', [numericEventId, numericUserId]);
    await client.query('COMMIT');
    return Number(insertRes.rows[0].id);
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {}
    throw err;
  } finally {
    if (releaseClient && typeof client.release === 'function') {
      client.release();
    }
  }
}

export async function removeRegistration(eventId, userId, db = null) {
  const database = db || getDatabase();
  const res = await database.query('DELETE FROM registrations WHERE event_id = $1 AND user_id = $2', [Number(eventId), Number(userId)]);
  return res.rowCount > 0;
}

export async function deleteEvent(id, db = null) {
  const database = db || getDatabase();
  await database.query('DELETE FROM events WHERE id = $1', [Number(id)]);
}
