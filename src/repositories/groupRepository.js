import { getDatabase } from '../db/database.js';

export async function createGroup(title, subject, description, capacity, ownerId, db = null) {
  const database = db || getDatabase();
  const res = await database.query(
    'INSERT INTO groups (title, subject, description, capacity, owner_id) VALUES ($1, $2, $3, $4, $5) RETURNING id',
    [title, subject, description, capacity, ownerId]
  );
  return Number(res.rows[0].id);
}

export async function listGroups(filters = {}, user = null, db = null) {
  let actualUser = user;
  let actualDb = db;
  if (user && typeof user.query === 'function') {
    actualDb = user;
    actualUser = null;
  }
  const database = actualDb || getDatabase();
  let query = 'SELECT DISTINCT g.*, u.email as owner_email, (SELECT COUNT(*) FROM memberships m WHERE m.group_id = g.id) as member_count FROM groups g JOIN users u ON g.owner_id = u.id';
  const params = [];
  const conditions = [];

  if (filters.subject) {
    params.push(filters.subject);
    conditions.push(`g.subject = $${params.length}`);
  }
  if (filters.search) {
    params.push(`%${filters.search}%`, `%${filters.search}%`);
    conditions.push(`(g.title LIKE $${params.length - 1} OR g.subject LIKE $${params.length})`);
  }
  if (filters.mine && actualUser && actualUser.id) {
    query += ' LEFT JOIN memberships mem ON mem.group_id = g.id';
    params.push(actualUser.id, actualUser.id);
    conditions.push(`(g.owner_id = $${params.length - 1} OR mem.user_id = $${params.length})`);
  }

  if (conditions.length > 0) {
    query += ' WHERE ' + conditions.join(' AND ');
  }

  query += ' ORDER BY g.created_at DESC';
  const res = await database.query(query, params);
  return res.rows;
}

export async function findGroupById(id, db = null) {
  const database = db || getDatabase();
  const res = await database.query(
    'SELECT g.*, u.email as owner_email, (SELECT COUNT(*) FROM memberships m WHERE m.group_id = g.id) as member_count FROM groups g JOIN users u ON g.owner_id = u.id WHERE g.id = $1',
    [Number(id)]
  );
  return res.rows[0];
}

export async function updateGroup(id, ownerId, data, db = null) {
  const database = db || getDatabase();
  const numericId = Number(id);
  const numericOwnerId = Number(ownerId);
  const group = await findGroupById(numericId, database);
  if (!group || group.owner_id !== numericOwnerId) {
    return false;
  }

  const fields = [];
  const params = [];

  if (data.title !== undefined) {
    params.push(data.title);
    fields.push(`title = $${params.length}`);
  }
  if (data.subject !== undefined) {
    params.push(data.subject);
    fields.push(`subject = $${params.length}`);
  }
  if (data.description !== undefined) {
    params.push(data.description);
    fields.push(`description = $${params.length}`);
  }
  if (data.capacity !== undefined) {
    const memberCountRes = await database.query('SELECT COUNT(*) as count FROM memberships WHERE group_id = $1', [numericId]);
    const memberCount = Number(memberCountRes.rows[0].count);
    if (data.capacity < memberCount) {
      throw new Error('Capacity cannot be below current membership count');
    }
    params.push(data.capacity);
    fields.push(`capacity = $${params.length}`);
  }

  if (fields.length === 0) {
    return true;
  }

  params.push(numericId);
  await database.query(`UPDATE groups SET ${fields.join(', ')} WHERE id = $${params.length}`, params);
  return true;
}

export async function addMembership(groupId, userId, db = null) {
  const database = db || getDatabase();
  const numericGroupId = Number(groupId);
  const numericUserId = Number(userId);

  let client = database;
  let releaseClient = false;
  if (typeof database.connect === 'function' && !database._connectedClient) {
    client = await database.connect();
    releaseClient = true;
  }

  try {
    await client.query('BEGIN');

    const existingRes = await client.query('SELECT id FROM memberships WHERE group_id = $1 AND user_id = $2', [numericGroupId, numericUserId]);
    if (existingRes.rows.length > 0) {
      await client.query('COMMIT');
      return Number(existingRes.rows[0].id);
    }

    const groupRes = await client.query('SELECT capacity FROM groups WHERE id = $1', [numericGroupId]);
    if (groupRes.rows.length === 0) {
      throw new Error('Group not found');
    }
    const group = groupRes.rows[0];

    const countRes = await client.query('SELECT COUNT(*) as count FROM memberships WHERE group_id = $1', [numericGroupId]);
    const count = Number(countRes.rows[0].count);
    if (count >= group.capacity) {
      throw new Error('Group is full');
    }

    const insertRes = await client.query('INSERT INTO memberships (group_id, user_id) VALUES ($1, $2) RETURNING id', [numericGroupId, numericUserId]);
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

export async function removeMembership(groupId, userId, db = null) {
  const database = db || getDatabase();
  const res = await database.query('DELETE FROM memberships WHERE group_id = $1 AND user_id = $2', [Number(groupId), Number(userId)]);
  return res.rowCount > 0;
}

export async function findMembership(groupId, userId, db = null) {
  const database = db || getDatabase();
  const res = await database.query('SELECT id FROM memberships WHERE group_id = $1 AND user_id = $2', [Number(groupId), Number(userId)]);
  return res.rows[0];
}

export async function getMembershipsForGroup(groupId, db = null) {
  const database = db || getDatabase();
  const res = await database.query(
    'SELECT m.*, u.email FROM memberships m JOIN users u ON m.user_id = u.id WHERE m.group_id = $1',
    [groupId]
  );
  return res.rows;
}

export async function getMembershipsForUser(userId, db = null) {
  const database = db || getDatabase();
  const res = await database.query(
    'SELECT m.*, g.title, g.subject FROM memberships m JOIN groups g ON m.group_id = g.id WHERE m.user_id = $1',
    [userId]
  );
  return res.rows;
}

export async function deleteGroup(groupId, ownerId, db = null) {
  const database = db || getDatabase();
  const numericId = Number(groupId);
  const numericOwnerId = Number(ownerId);
  const group = await findGroupById(numericId, database);
  if (!group || group.owner_id !== numericOwnerId) {
    return false;
  }
  const res = await database.query('DELETE FROM groups WHERE id = $1', [numericId]);
  return res.rowCount > 0;
}
