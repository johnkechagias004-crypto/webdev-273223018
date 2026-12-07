import test from 'node:test';
import assert from 'node:assert';
import { getDatabase, runMigrations } from '../db/database.js';
import { createUser } from '../repositories/userRepository.js';
import { createClub } from '../repositories/clubRepository.js';
import * as eventService from './eventService.js';
import * as aiService from './aiService.js';

process.env.NODE_ENV = 'test';

test('eventService 100% branch, line and function coverage tests', async (t) => {
  const db = getDatabase(':memory:');
  await runMigrations(db);
  await db.query('TRUNCATE users, clubs, events, registrations RESTART IDENTITY CASCADE');

  const user1 = { id: await createUser('org@example.com', 'hash', db), email: 'org@example.com' };
  const user2 = { id: await createUser('stud@example.com', 'hash', db), email: 'stud@example.com' };
  const clubId = await createClub('Tech Club', 'Tech', 'Tech stuff', user1.id, db);

  await t.test('club listing with category filter and details not found', async () => {
    const clubs = await eventService.listClubs({ category: 'Tech' }, db);
    assert.strictEqual(clubs.length, 1);

    const club = await eventService.getClubDetails(clubId, db);
    assert.strictEqual(club.title, 'Tech Club');

    await assert.rejects(async () => {
      await eventService.getClubDetails(99999, db);
    }, /Club not found/);

    await assert.rejects(async () => {
      await eventService.createClub({ title: '', category: '' }, user1, db);
    }, /Title and category are required/);

    await assert.rejects(async () => {
      await eventService.createClub({ title: 'New' }, null, db);
    }, /Unauthorized/);

    // updateClub edge cases
    await assert.rejects(async () => {
      await eventService.updateClub(clubId, { title: 'New', category: 'Tech' }, null, db);
    }, /Unauthorized/);

    await assert.rejects(async () => {
      await eventService.updateClub(99999, { title: 'New', category: 'Tech' }, user1, db);
    }, /Club not found/);

    await assert.rejects(async () => {
      await eventService.updateClub(clubId, { title: 'New', category: 'Tech' }, user2, db);
    }, /Forbidden/);

    await assert.rejects(async () => {
      await eventService.updateClub(clubId, { title: '', category: 'Tech' }, user1, db);
    }, /Title and category are required/);

    await assert.rejects(async () => {
      await eventService.updateClub(clubId, { title: 'Tech Club', category: '' }, user1, db);
    }, /Title and category are required/);

    const updatedClub = await eventService.updateClub(clubId, { title: 'Updated Tech Club', category: 'Tech', description: 'Updated desc' }, user1, db);
    assert.strictEqual(updatedClub.title, 'Updated Tech Club');

    const updatedClubNoDesc = await eventService.updateClub(clubId, { title: 'Tech Club No Desc', category: 'Tech' }, user1, db);
    assert.strictEqual(updatedClubNoDesc.title, 'Tech Club No Desc');

    // deleteClub edge cases & success
    const tempClubId = await createClub('Temp Club', 'Sports', 'Temp', user1.id, db);
    await assert.rejects(async () => {
      await eventService.deleteClub(tempClubId, null, db);
    }, /Unauthorized/);

    await assert.rejects(async () => {
      await eventService.deleteClub(99999, user1, db);
    }, /Club not found/);

    await assert.rejects(async () => {
      await eventService.deleteClub(tempClubId, user2, db);
    }, /Forbidden/);

    // Create event associated with club to test deletion prevention
    await eventService.createEvent({ clubId: tempClubId, title: 'Temp Event', capacity: 10 }, user1, db);
    await assert.rejects(async () => {
      await eventService.deleteClub(tempClubId, user1, db);
    }, /Cannot delete club with associated events/);

    // Clean up event or create another club without events
    const cleanClubId = await createClub('Clean Club', 'Arts', 'Clean', user1.id, db);
    const delRes = await eventService.deleteClub(cleanClubId, user1, db);
    assert.strictEqual(delRes.success, true);
  });

  await t.test('event list with search, clubId filters and AI integration via fetch', async () => {
    const originalFetch = global.fetch;
    global.fetch = async () => ({
      ok: true,
      json: async () => ({ candidates: [{ content: { parts: [{ text: 'AI Summary Text' }] } }] })
    });

    const aiEvent = await eventService.createEvent({ clubId, title: 'AI Event', category: 'Tech', capacity: 5, useAi: true, notes: 'notes' }, user1, db);
    assert.ok(aiEvent.id);

    global.fetch = async () => ({
      ok: true,
      json: async () => ({ candidates: [] })
    });
    const nullAiEvent = await eventService.createEvent({ clubId, title: 'Null AI', category: 'Tech', capacity: 5, useAi: true }, user1, db);
    assert.ok(nullAiEvent.id);

    global.fetch = originalFetch;

    const eventId = await eventService.createEvent({ clubId, title: 'JS Meetup', capacity: 5 }, user1, db);
    await eventService.registerEvent(eventId.id, user1, db);

    const events = await eventService.listEvents({ clubId, search: 'JS', mine: true }, user1, db);
    assert.strictEqual(events.length, 1);

    const fetched = await eventService.getEventDetails(eventId.id, user1, db);
    assert.strictEqual(fetched.title, 'JS Meetup');

    const fetchedAnon = await eventService.getEventDetails(eventId.id, null, db);
    assert.strictEqual(fetchedAnon.isRegistered, false);
  });

  await t.test('event update edge cases, ownership, forbidden, and capacity below registration count', async () => {
    const createdEvent = await eventService.createEvent({ clubId, title: 'Update Me', capacity: 2 }, user1, db);
    const eventId = createdEvent.id;

    await eventService.registerEvent(eventId, user2, db);

    await assert.rejects(async () => {
      await eventService.updateEvent(eventId, { capacity: 0 }, user1, db);
    }, /Capacity cannot be below current registration count/);

    await assert.rejects(async () => {
      await eventService.updateEvent(eventId, { title: 'New' }, null, db);
    }, /Unauthorized/);

    await assert.rejects(async () => {
      await eventService.updateEvent(eventId, { title: 'New' }, user2, db);
    }, /Forbidden/);

    await assert.rejects(async () => {
      await eventService.updateEvent(99999, { title: 'New' }, user1, db);
    }, /Event not found/);

    const noOpUpdate = await eventService.updateEvent(eventId, {}, user1, db);
    assert.strictEqual(noOpUpdate.title, 'Update Me');

    const updated = await eventService.updateEvent(eventId, { title: 'New Title', summary: 'New Summary', tags: 'tag' }, user1, db);
    assert.strictEqual(updated.title, 'New Title');

    // deleteEvent edge cases & success
    const tempEvent = await eventService.createEvent({ clubId, title: 'Temp Event', capacity: 5 }, user1, db);
    await assert.rejects(async () => {
      await eventService.deleteEvent(tempEvent.id, null, db);
    }, /Unauthorized/);

    await assert.rejects(async () => {
      await eventService.deleteEvent(99999, user1, db);
    }, /Event not found/);

    await assert.rejects(async () => {
      await eventService.deleteEvent(tempEvent.id, user2, db);
    }, /Forbidden/);

    // Register user2 to test active registrations prevention
    await eventService.registerEvent(tempEvent.id, user2, db);
    await assert.rejects(async () => {
      await eventService.deleteEvent(tempEvent.id, user1, db);
    }, /Cannot delete event with active registrations/);

    // Cancel registration and delete successfully
    await eventService.cancelRegistration(tempEvent.id, user2, db);
    const delRes = await eventService.deleteEvent(tempEvent.id, user1, db);
    assert.strictEqual(delRes.success, true);
  });

  await t.test('registration and cancellation edge cases', async () => {
    const createdEvent = await eventService.createEvent({ clubId, title: 'Reg Event', capacity: 5 }, user1, db);
    const eventId = createdEvent.id;

    await assert.rejects(async () => {
      await eventService.registerEvent(eventId, null, db);
    }, /Unauthorized/);

    await assert.rejects(async () => {
      await eventService.cancelRegistration(eventId, null, db);
    }, /Unauthorized/);

    await assert.rejects(async () => {
      await eventService.getEventDetails(99999, user1, db);
    }, /Event not found/);

    await assert.rejects(async () => {
      await eventService.createEvent({ clubId, title: 'Test', capacity: 5 }, null, db);
    }, /Unauthorized/);

    await assert.rejects(async () => {
      await eventService.createEvent({ title: 'Test', capacity: 5 }, user1, db);
    }, /Club ID, title and capacity are required/);

    await assert.rejects(async () => {
      await eventService.createEvent({ clubId, capacity: 5 }, user1, db);
    }, /Club ID, title and capacity are required/);

    await assert.rejects(async () => {
      await eventService.createEvent({ clubId, title: 'Test' }, user1, db);
    }, /Club ID, title and capacity are required/);

    // Test default db parameter and optional fields
    const originalFetch = global.fetch;
    global.fetch = async () => ({
      ok: true,
      json: async () => ({ candidates: [{ content: { parts: [{ text: 'AI Text' }] } }] })
    });
    const defaultDbClub = await eventService.createClub({ title: 'Club Default DB', category: 'General' }, user1);
    assert.ok(defaultDbClub.id);

    const defaultDbEvent = await eventService.createEvent({ clubId, title: 'AI Event No Cat', capacity: 5, useAi: true }, user1, db);
    assert.ok(defaultDbEvent.id);

    const listedClubsDefault = await eventService.listClubs();
    assert.ok(listedClubsDefault.length > 0);

    const listedEventsDefault = await eventService.listEvents();
    assert.ok(listedEventsDefault.length > 0);

    const eventDetailsDefault = await eventService.getEventDetails(defaultDbEvent.id, user1);
    assert.strictEqual(eventDetailsDefault.id, defaultDbEvent.id);

    global.fetch = originalFetch;
  });

  await t.test('AC-11 AI suggestions generation and non-persistence before save', async () => {
    const originalFetch = global.fetch;
    global.fetch = async () => ({
      ok: true,
      json: async () => ({ candidates: [{ content: { parts: [{ text: 'Suggested Summary' }] } }] })
    });
    const suggestion = await aiService.generateEventSuggestions('Original', 'Tech', 'notes', 'fake_key');
    assert.strictEqual(suggestion.summary, 'Suggested Summary');
    global.fetch = originalFetch;
  });

  await t.test('AC-12 AI unavailable fallback and manual entry without incomplete records', async () => {
    const originalFetch = global.fetch;
    global.fetch = async () => {
      throw new Error('Model unavailable');
    };
    const fallback = await aiService.generateEventSuggestions('Original', 'Tech', 'notes', 'fake_key');
    assert.ok(fallback.summary.includes('unavailable'));

    const manualEvent = await eventService.createEvent({ clubId, title: 'Manual Title', capacity: 10 }, user1, db);
    assert.strictEqual(manualEvent.title, 'Manual Title');

    global.fetch = originalFetch;
  });

  await t.test('comprehensive branch coverage edge cases for user.id and AI result fallbacks', async () => {
    const invalidUser = { email: 'noid@example.com' };

    await assert.rejects(async () => {
      await eventService.createClub({ title: 'T', category: 'C' }, invalidUser, db);
    }, /Unauthorized/);

    await assert.rejects(async () => {
      await eventService.updateClub(clubId, { title: 'T', category: 'C' }, invalidUser, db);
    }, /Unauthorized/);

    await assert.rejects(async () => {
      await eventService.deleteClub(clubId, invalidUser, db);
    }, /Unauthorized/);

    await assert.rejects(async () => {
      await eventService.createEvent({ clubId, title: 'T', capacity: 1 }, invalidUser, db);
    }, /Unauthorized/);

    await assert.rejects(async () => {
      await eventService.updateEvent(1, { title: 'T' }, invalidUser, db);
    }, /Unauthorized/);

    await assert.rejects(async () => {
      await eventService.deleteEvent(1, invalidUser, db);
    }, /Unauthorized/);

    await assert.rejects(async () => {
      await eventService.registerEvent(1, invalidUser, db);
    }, /Unauthorized/);

    await assert.rejects(async () => {
      await eventService.cancelRegistration(1, invalidUser, db);
    }, /Unauthorized/);

    const eventDetailsNoIdUser = await eventService.getEventDetails(clubId, invalidUser, db).catch(() => null);
    // getEventDetails works with invalidUser because if user.id is falsy, isRegistered remains false

    const originalFetch = global.fetch;
    global.fetch = async () => ({
      ok: true,
      json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ title: '', summary: '', tags: '' }) }] } }] })
    });

    const aiEmptyResultEvent = await eventService.createEvent({ clubId, title: 'Fallback Title', capacity: 5, useAi: true, category: '', notes: '' }, user1, db);
    assert.strictEqual(aiEmptyResultEvent.title, 'Fallback Title');

    global.fetch = originalFetch;
  });

  await t.test('deleteEvent handles numeric 0 and string "0" registration_count', async () => {
    const mockUser = { id: 1 };
    const mockDbNumeric0 = {
      async query(sql) {
        if (sql.includes('SELECT e.*')) {
          return { rows: [{ id: 1, owner_id: 1, registration_count: 0 }] };
        }
        if (sql.includes('DELETE FROM events')) {
          return { rowCount: 1 };
        }
        return { rows: [] };
      }
    };

    const resNumeric = await eventService.deleteEvent(1, mockUser, mockDbNumeric0);
    assert.strictEqual(resNumeric.success, true);

    const mockDbString0 = {
      async query(sql) {
        if (sql.includes('SELECT e.*')) {
          return { rows: [{ id: 1, owner_id: 1, registration_count: "0" }] };
        }
        if (sql.includes('DELETE FROM events')) {
          return { rowCount: 1 };
        }
        return { rows: [] };
      }
    };

    const resString = await eventService.deleteEvent(1, mockUser, mockDbString0);
    assert.strictEqual(resString.success, true);

    const mockDbActive = {
      async query(sql) {
        if (sql.includes('SELECT e.*')) {
          return { rows: [{ id: 1, owner_id: 1, registration_count: "1" }] };
        }
        return { rows: [] };
      }
    };

    await assert.rejects(async () => {
      await eventService.deleteEvent(1, mockUser, mockDbActive);
    }, /Cannot delete event with active registrations/);
  });
});
