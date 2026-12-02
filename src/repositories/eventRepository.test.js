import test from 'node:test';
import assert from 'node:assert';
import { getDatabase, runMigrations } from '../db/database.js';
import { createUser } from './userRepository.js';
import { createClub } from './clubRepository.js';
import {
  createEvent,
  listEvents,
  findEventById,
  updateEvent,
  addRegistration,
  removeRegistration
} from './eventRepository.js';

process.env.NODE_ENV = 'test';

test('database repository and registration tests', async (t) => {
  const db = getDatabase(':memory:');
  await runMigrations(db);
  await db.query('TRUNCATE users, clubs, events, registrations RESTART IDENTITY CASCADE');

  const userId1 = await createUser('alice@example.com', 'hash1', db);
  const userId2 = await createUser('bob@example.com', 'hash2', db);
  const clubId = await createClub('Coding Club', 'Tech', 'Programming club', userId1, db);

  await t.test('event creation and listing (AC-5, AC-6)', async () => {
    const eventId = await createEvent(clubId, 'Hackathon', 'Coding event', 'tech,code', 2, userId1, db);
    assert.ok(eventId > 0);

    const event = await findEventById(eventId, db);
    assert.strictEqual(event.title, 'Hackathon');
    assert.strictEqual(event.club_id, clubId);
    assert.strictEqual(event.capacity, 2);
    assert.strictEqual(event.owner_id, userId1);
    assert.strictEqual(Number(event.registration_count), 0);

    const events = await listEvents({}, db);
    assert.strictEqual(events.length, 1);
  });

  await t.test('registering for event and duplicate registration prevention (AC-7, AC-9)', async () => {
    const eventId = await createEvent(clubId, 'Workshop', 'Learn Node', 'node', 2, userId1, db);

    const r1 = await addRegistration(eventId, userId2, db);
    assert.ok(r1 > 0);

    const event = await findEventById(eventId, db);
    assert.strictEqual(Number(event.registration_count), 1);

    const r2 = await addRegistration(eventId, userId2, db);
    assert.strictEqual(r1, r2);

    const eventAfterDuplicate = await findEventById(eventId, db);
    assert.strictEqual(Number(eventAfterDuplicate.registration_count), 1);
  });

  await t.test('joining full event throws error (AC-8)', async () => {
    const eventId = await createEvent(clubId, 'Full Event', 'No space', 'full', 1, userId1, db);
    await addRegistration(eventId, userId1, db);

    await assert.rejects(async () => {
      await addRegistration(eventId, userId2, db);
    }, /This event is full/);
  });

  await t.test('cancelling registration removes record (AC-10)', async () => {
    const eventId = await createEvent(clubId, 'Cancel Event', 'Leaving', 'cancel', 3, userId1, db);
    await addRegistration(eventId, userId2, db);

    let event = await findEventById(eventId, db);
    assert.strictEqual(Number(event.registration_count), 1);

    const removed = await removeRegistration(eventId, userId2, db);
    assert.strictEqual(removed, true);

    event = await findEventById(eventId, db);
    assert.strictEqual(Number(event.registration_count), 0);
  });

  await t.test('prevent capacity updates below current registration count', async () => {
    const eventId = await createEvent(clubId, 'Cap Event', 'Capacity', 'cap', 3, userId1, db);
    await addRegistration(eventId, userId1, db);
    await addRegistration(eventId, userId2, db);

    await assert.rejects(async () => {
      await updateEvent(eventId, userId1, { capacity: 1 }, db);
    }, /Capacity cannot be below current registration count/);

    const updated = await updateEvent(eventId, userId1, { capacity: 2 }, db);
    assert.strictEqual(updated, true);
  });
});
