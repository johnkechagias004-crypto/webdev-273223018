import test from 'node:test';
import assert from 'node:assert';
import { getDatabase, runMigrations, closeDatabase } from '../db/database.js';
import { createUser } from './userRepository.js';
import {
  createGroup,
  listGroups,
  findGroupById,
  updateGroup,
  deleteGroup,
  addMembership,
  removeMembership,
  getMembershipsForGroup,
  getMembershipsForUser,
} from './groupRepository.js';

process.env.NODE_ENV = 'test';

test('database repository and membership tests', async (t) => {
  const db = getDatabase(':memory:');
  await runMigrations(db);
  await db.query('TRUNCATE users, groups, memberships RESTART IDENTITY CASCADE');

  const userId1 = await createUser('alice@example.com', 'hash1', db);
  const userId2 = await createUser('bob@example.com', 'hash2', db);

  await t.test('group creation and listing', async () => {
    const groupId = await createGroup('Study Group 1', 'Math', 'Calculus study', 2, userId1, db);
    assert.ok(groupId > 0);

    const group = await findGroupById(groupId, db);
    assert.strictEqual(group.title, 'Study Group 1');
    assert.strictEqual(group.subject, 'Math');
    assert.strictEqual(group.capacity, 2);
    assert.strictEqual(group.owner_id, userId1);
    assert.strictEqual(Number(group.member_count), 0);

    const groups = await listGroups({}, db);
    assert.strictEqual(groups.length, 1);
  });

  await t.test('joining group and duplicate membership prevention', async () => {
    const groupId = await createGroup('Study Group 2', 'Physics', 'Mechanics', 2, userId1, db);

    // Join once
    const m1 = await addMembership(groupId, userId2, db);
    assert.ok(m1 > 0);

    const group = await findGroupById(groupId, db);
    assert.strictEqual(Number(group.member_count), 1);

    // Join duplicate (should return existing membership ID and not increase count)
    const m2 = await addMembership(groupId, userId2, db);
    assert.strictEqual(m1, m2);

    const groupAfterDuplicate = await findGroupById(groupId, db);
    assert.strictEqual(Number(groupAfterDuplicate.member_count), 1);
  });

  await t.test('joining full group throws error', async () => {
    const groupId = await createGroup('Small Group', 'Chemistry', 'Lab', 1, userId1, db);

    // Owner or user joins to fill capacity (capacity = 1)
    await addMembership(groupId, userId1, db);

    const fullGroup = await findGroupById(groupId, db);
    assert.strictEqual(Number(fullGroup.member_count), 1);

    // Try joining full group as another user
    await assert.rejects(async () => {
      await addMembership(groupId, userId2, db);
    }, /Group is full/);
  });

  await t.test('leaving group removes membership', async () => {
    const groupId = await createGroup('Leaving Group', 'History', 'World', 3, userId1, db);
    await addMembership(groupId, userId2, db);

    let group = await findGroupById(groupId, db);
    assert.strictEqual(Number(group.member_count), 1);

    const removed = await removeMembership(groupId, userId2, db);
    assert.strictEqual(removed, true);

    group = await findGroupById(groupId, db);
    assert.strictEqual(Number(group.member_count), 0);

    // Removing again returns false
    const removedAgain = await removeMembership(groupId, userId2, db);
    assert.strictEqual(removedAgain, false);
  });

  await t.test('prevent capacity updates below current membership count', async () => {
    const groupId = await createGroup('Capacity Group', 'Art', 'Drawing', 3, userId1, db);
    await addMembership(groupId, userId1, db);
    await addMembership(groupId, userId2, db);

    const group = await findGroupById(groupId, db);
    assert.strictEqual(Number(group.member_count), 2);

    // Trying to reduce capacity below 2 (e.g. to 1) should throw an error
    await assert.rejects(async () => {
      await updateGroup(groupId, userId1, { capacity: 1 }, db);
    }, /Capacity cannot be below current membership count/);

    // Reducing capacity to 2 or increasing should succeed
    const updated = await updateGroup(groupId, userId1, { capacity: 2 }, db);
    assert.strictEqual(updated, true);

    const updatedGroup = await findGroupById(groupId, db);
    assert.strictEqual(updatedGroup.capacity, 2);
  });

  await t.test('group deletion by owner and authorization check', async () => {
    const groupId = await createGroup('Delete Me', 'Philosophy', 'Ethics', 3, userId1, db);

    // Non-owner cannot delete
    const deletedByNonOwner = await deleteGroup(groupId, userId2, db);
    assert.strictEqual(deletedByNonOwner, false);
    assert.ok(await findGroupById(groupId, db));

    // Owner can delete
    const deletedByOwner = await deleteGroup(groupId, userId1, db);
    assert.strictEqual(deletedByOwner, true);
    assert.strictEqual(await findGroupById(groupId, db), undefined);
  });
});
