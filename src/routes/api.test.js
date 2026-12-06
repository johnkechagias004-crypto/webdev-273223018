import test from 'node:test';
import assert from 'node:assert';
import { createApp } from '../app.js';
import { getDatabase, runMigrations } from '../db/database.js';
import http from 'node:http';

process.env.NODE_ENV = 'test';

function makeRequest(app, method, path, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(app);
    server.listen(0, () => {
      const port = server.address().port;
      const reqHeaders = { 'Content-Type': 'application/json', ...headers };
      let bodyStr = body ? JSON.stringify(body) : null;
      if (bodyStr) {
        reqHeaders['Content-Length'] = Buffer.byteLength(bodyStr);
      }

      const req = http.request({
        hostname: 'localhost',
        port,
        path,
        method,
        headers: reqHeaders
      }, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          server.close();
          try {
            const json = data ? JSON.parse(data) : null;
            resolve({ status: res.statusCode, headers: res.headers, body: json });
          } catch (e) {
            resolve({ status: res.statusCode, headers: res.headers, body: data });
          }
        });
      });

      req.on('error', err => {
        server.close();
        reject(err);
      });

      if (bodyStr) {
        req.write(bodyStr);
      }
      req.end();
    });
  });
}

test('HTTP API authentication and club events management integration tests', async (t) => {
  const db = getDatabase(':memory:');
  await runMigrations(db);
  await db.query('TRUNCATE users, clubs, events, registrations RESTART IDENTITY CASCADE');

  const app = createApp(':memory:');
  const sessionId = 'test-session-1';

  await t.test('POST /api/auth/register and POST /api/auth/login', async () => {
    const regRes = await makeRequest(app, 'POST', '/api/auth/register', {}, {
      email: 'api_user@example.com',
      password: 'securepassword123'
    });
    assert.strictEqual(regRes.status, 201);
    assert.strictEqual(regRes.body.user.email, 'api_user@example.com');

    const loginRes = await makeRequest(app, 'POST', '/api/auth/login', { 'x-session-id': sessionId }, {
      email: 'api_user@example.com',
      password: 'securepassword123'
    });
    assert.strictEqual(loginRes.status, 200);
    assert.strictEqual(loginRes.body.user.email, 'api_user@example.com');
  });

  let clubId;
  await t.test('POST /api/clubs creates a student club when authenticated', async () => {
    const createClubRes = await makeRequest(app, 'POST', '/api/clubs', { 'x-session-id': sessionId }, {
      title: 'Coding Club',
      category: 'Tech',
      description: 'Software engineering club'
    });
    assert.strictEqual(createClubRes.status, 201);
    assert.ok(createClubRes.body.id > 0);
    clubId = createClubRes.body.id;
  });

  await t.test('PUT /api/clubs/:id updates club when owner and denies non-owner with 403', async () => {
    // Owner updates club
    const updateRes = await makeRequest(app, 'PUT', `/api/clubs/${clubId}`, { 'x-session-id': sessionId }, {
      title: 'Advanced Coding Club',
      category: 'Tech',
      description: 'Updated description'
    });
    assert.strictEqual(updateRes.status, 200);
    assert.strictEqual(updateRes.body.title, 'Advanced Coding Club');

    // Non-owner attempts to update club
    const nonOwnerSession = 'test-session-non-owner';
    await makeRequest(app, 'POST', '/api/auth/register', {}, {
      email: 'nonowner@example.com',
      password: 'password123'
    });
    await makeRequest(app, 'POST', '/api/auth/login', { 'x-session-id': nonOwnerSession }, {
      email: 'nonowner@example.com',
      password: 'password123'
    });

    const forbiddenRes = await makeRequest(app, 'PUT', `/api/clubs/${clubId}`, { 'x-session-id': nonOwnerSession }, {
      title: 'Hacked Club',
      category: 'Tech'
    });
    assert.strictEqual(forbiddenRes.status, 403);
    assert.strictEqual(forbiddenRes.body.error, 'Forbidden');
  });

  let eventId;
  await t.test('POST /api/events creates an event when authenticated', async () => {
    const createEventRes = await makeRequest(app, 'POST', '/api/events', { 'x-session-id': sessionId }, {
      clubId: clubId,
      title: 'Hackathon 2026',
      capacity: 2
    });
    assert.strictEqual(createEventRes.status, 201);
    assert.ok(createEventRes.body.id > 0);
    eventId = createEventRes.body.id;
  });

  await t.test('DELETE /api/clubs/:id enforces ownership, prevents deletion with associated events, and allows owner deletion', async () => {
    // Attempting to delete club with associated event (clubId) should fail
    const delWithEventRes = await makeRequest(app, 'DELETE', `/api/clubs/${clubId}`, { 'x-session-id': sessionId });
    assert.strictEqual(delWithEventRes.status, 400);
    assert.strictEqual(delWithEventRes.body.error, 'Cannot delete club with associated events');

    // Create a new club without events for deletion testing
    const newClubRes = await makeRequest(app, 'POST', '/api/clubs', { 'x-session-id': sessionId }, {
      title: 'Temporary Club',
      category: 'Sports'
    });
    const tempClubId = newClubRes.body.id;

    // Non-owner attempts to delete club
    const nonOwnerSession = 'test-session-non-owner';
    const delForbiddenRes = await makeRequest(app, 'DELETE', `/api/clubs/${tempClubId}`, { 'x-session-id': nonOwnerSession });
    assert.strictEqual(delForbiddenRes.status, 403);

    // Owner successfully deletes club
    const delSuccessRes = await makeRequest(app, 'DELETE', `/api/clubs/${tempClubId}`, { 'x-session-id': sessionId });
    assert.strictEqual(delSuccessRes.status, 200);
    assert.strictEqual(delSuccessRes.body.success, true);
  });

  await t.test('GET /api/events lists available events', async () => {
    const listRes = await makeRequest(app, 'GET', '/api/events', {});
    assert.strictEqual(listRes.status, 200);
    assert.strictEqual(listRes.body.length, 1);
    assert.strictEqual(listRes.body[0].title, 'Hackathon 2026');
  });

  await t.test('POST /api/events/:id/register and full event error response', async () => {
    const session2 = 'test-session-2';
    await makeRequest(app, 'POST', '/api/auth/register', {}, {
      email: 'user2@example.com',
      password: 'password123'
    });
    await makeRequest(app, 'POST', '/api/auth/login', { 'x-session-id': session2 }, {
      email: 'user2@example.com',
      password: 'password123'
    });

    const reg1 = await makeRequest(app, 'POST', `/api/events/${eventId}/register`, { 'x-session-id': session2 });
    assert.strictEqual(reg1.status, 200);

    const sessionOwner = 'test-session-owner';
    await makeRequest(app, 'POST', '/api/auth/login', { 'x-session-id': sessionOwner }, {
      email: 'api_user@example.com',
      password: 'securepassword123'
    });

    const regOwner = await makeRequest(app, 'POST', `/api/events/${eventId}/register`, { 'x-session-id': sessionOwner });
    assert.strictEqual(regOwner.status, 200);

    const session3 = 'test-session-3';
    await makeRequest(app, 'POST', '/api/auth/register', {}, {
      email: 'user3@example.com',
      password: 'password123'
    });
    await makeRequest(app, 'POST', '/api/auth/login', { 'x-session-id': session3 }, {
      email: 'user3@example.com',
      password: 'password123'
    });

    const regFull = await makeRequest(app, 'POST', `/api/events/${eventId}/register`, { 'x-session-id': session3 });
    assert.strictEqual(regFull.status, 400);
    assert.strictEqual(regFull.body.error, 'This event is full');
  });

  await t.test('POST /api/auth/google verifies Google token / sign-in', async () => {
    const googleRes = await makeRequest(app, 'POST', '/api/auth/google', {}, {
      idToken: 'mock_token_google123_guser@example.com'
    });
    assert.strictEqual(googleRes.status, 200);
    assert.strictEqual(googleRes.body.user.email, 'guser@example.com');
  });

  await t.test('GET /api/events?mine=true and cancelling registration', async () => {
    const mineRes = await makeRequest(app, 'GET', '/api/events?mine=true', { 'x-session-id': sessionId });
    assert.strictEqual(mineRes.status, 200);
    assert.ok(mineRes.body.some(e => e.id === eventId));

    const cancelRes = await makeRequest(app, 'POST', `/api/events/${eventId}/cancel`, { 'x-session-id': 'test-session-2' });
    assert.strictEqual(cancelRes.status, 200);
    assert.strictEqual(cancelRes.body.isRegistered, false);
  });
});
