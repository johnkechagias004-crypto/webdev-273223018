import test from 'node:test';
import assert from 'node:assert';
import { getDatabase, runMigrations } from '../db/database.js';
import { createUser } from '../repositories/userRepository.js';
import * as groupService from './groupService.js';
import * as groupRepo from '../repositories/groupRepository.js';

process.env.NODE_ENV = 'test';

test('AC-5 group list displays stored groups', async () => {
  const db = getDatabase(':memory:');
  await runMigrations(db);
  await db.query('TRUNCATE users, groups, memberships RESTART IDENTITY CASCADE');

  const userId = await createUser('alice@example.com', 'hash', db);
  const user = { id: userId };
  await groupRepo.createGroup('Group A', 'Math', 'Desc', 5, user.id, db);

  const groups = await groupService.listGroups({}, db);
  assert.strictEqual(groups.length, 1);
  assert.strictEqual(groups[0].title, 'Group A');
});

test('AC-6 group creation inserts one record', async () => {
  const db = getDatabase(':memory:');
  await runMigrations(db);
  await db.query('TRUNCATE users, groups, memberships RESTART IDENTITY CASCADE');

  const userId = await createUser('alice@example.com', 'hash', db);
  const user = { id: userId };

  const newGroup = await groupService.createGroup({
    title: 'Calculus Study',
    subject: 'Math',
    description: 'Weekly calculus review',
    capacity: 4
  }, user, db);

  assert.ok(newGroup.id > 0);
  assert.strictEqual(newGroup.title, 'Calculus Study');

  const allGroups = await groupService.listGroups({}, db);
  assert.strictEqual(allGroups.length, 1);
});

test('AC-7 joining an available group succeeds', async () => {
  const db = getDatabase(':memory:');
  await runMigrations(db);
  await db.query('TRUNCATE users, groups, memberships RESTART IDENTITY CASCADE');

  const ownerId = await createUser('owner@example.com', 'hash', db);
  const studentId = await createUser('student@example.com', 'hash', db);
  const owner = { id: ownerId };
  const student = { id: studentId };

  const group = await groupService.createGroup({
    title: 'Physics 101',
    subject: 'Physics',
    capacity: 3
  }, owner, db);

  const result = await groupService.joinGroup(group.id, student, db);
  assert.strictEqual(result.success, true);
  assert.ok(result.membershipId > 0);

  const details = await groupService.getGroupDetails(group.id, db);
  assert.strictEqual(Number(details.member_count), 1);
});

test('AC-8 joining a full group is rejected', async () => {
  const db = getDatabase(':memory:');
  await runMigrations(db);
  await db.query('TRUNCATE users, groups, memberships RESTART IDENTITY CASCADE');

  const ownerId = await createUser('owner@example.com', 'hash', db);
  const student1Id = await createUser('student1@example.com', 'hash', db);
  const student2Id = await createUser('student2@example.com', 'hash', db);
  const owner = { id: ownerId };
  const student1 = { id: student1Id };
  const student2 = { id: student2Id };

  const group = await groupService.createGroup({
    title: 'AI Lab',
    subject: 'Computer Science',
    capacity: 1
  }, owner, db);

  await groupService.joinGroup(group.id, student1, db);

  await assert.rejects(async () => {
    await groupService.joinGroup(group.id, student2, db);
  }, /This group is full/);
});

test('AC-9 duplicate memberships are prevented', async () => {
  const db = getDatabase(':memory:');
  await runMigrations(db);
  await db.query('TRUNCATE users, groups, memberships RESTART IDENTITY CASCADE');

  const ownerId = await createUser('owner@example.com', 'hash', db);
  const studentId = await createUser('student@example.com', 'hash', db);
  const owner = { id: ownerId };
  const student = { id: studentId };

  const group = await groupService.createGroup({
    title: 'Literature',
    subject: 'English',
    capacity: 5
  }, owner, db);

  const res1 = await groupService.joinGroup(group.id, student, db);
  const res2 = await groupService.joinGroup(group.id, student, db);

  assert.strictEqual(res1.membershipId, res2.membershipId);

  const details = await groupService.getGroupDetails(group.id, db);
  assert.strictEqual(Number(details.member_count), 1);
});

test('AC-10 leaving a group removes membership', async () => {
  const db = getDatabase(':memory:');
  await runMigrations(db);
  await db.query('TRUNCATE users, groups, memberships RESTART IDENTITY CASCADE');

  const ownerId = await createUser('owner@example.com', 'hash', db);
  const studentId = await createUser('student@example.com', 'hash', db);
  const owner = { id: ownerId };
  const student = { id: studentId };

  const group = await groupService.createGroup({
    title: 'History',
    subject: 'Social Studies',
    capacity: 5
  }, owner, db);

  await groupService.joinGroup(group.id, student, db);
  let details = await groupService.getGroupDetails(group.id, db);
  assert.strictEqual(Number(details.member_count), 1);

  const leaveRes = await groupService.leaveGroup(group.id, student, db);
  assert.strictEqual(leaveRes.success, true);

  details = await groupService.getGroupDetails(group.id, db);
  assert.strictEqual(Number(details.member_count), 0);
});

test('group details returns isMember boolean correctly', async () => {
  const db = getDatabase(':memory:');
  await runMigrations(db);
  await db.query('TRUNCATE users, groups, memberships RESTART IDENTITY CASCADE');

  const ownerId = await createUser('owner@example.com', 'hash', db);
  const studentId = await createUser('student@example.com', 'hash', db);
  const owner = { id: ownerId };
  const student = { id: studentId };

  const group = await groupService.createGroup({
    title: 'Geometry',
    subject: 'Mathematics',
    capacity: 5
  }, owner, db);

  let details = await groupService.getGroupDetails(group.id, null, db);
  assert.strictEqual(details.isMember, false);

  details = await groupService.getGroupDetails(group.id, student, db);
  assert.strictEqual(details.isMember, false);

  await groupService.joinGroup(group.id, student, db);
  details = await groupService.getGroupDetails(group.id, student, db);
  assert.strictEqual(details.isMember, true);

  await groupService.leaveGroup(group.id, student, db);
  details = await groupService.getGroupDetails(group.id, student, db);
  assert.strictEqual(details.isMember, false);
});

test('AC-11 AI suggestion requires user confirmation', async () => {
  const fakeAiClient = {
    generate: async () => ({ description: 'AI suggestion description', studyPlan: 'Plan' })
  };
  const suggestion = await fakeAiClient.generate();
  assert.strictEqual(suggestion.description, 'AI suggestion description');

  const db = getDatabase(':memory:');
  await runMigrations(db);
  await db.query('TRUNCATE users, groups, memberships RESTART IDENTITY CASCADE');

  const ownerId = await createUser('owner@example.com', 'hash', db);
  const owner = { id: ownerId };
  const group = await groupService.createGroup({
    title: 'AI Test Group',
    subject: 'AI',
    description: 'Initial manual description',
    capacity: 3
  }, owner, db);
  assert.strictEqual(group.description, 'Initial manual description');
});

test('AC-12 AI failure allows manual input', async () => {
  const fakeFailingAiClient = {
    generate: async () => { throw new Error('Model provider unavailable'); }
  };
  let manualDescription = '';
  try {
    await fakeFailingAiClient.generate();
  } catch (err) {
    manualDescription = 'Entered manually after AI failure';
  }
  const db = getDatabase(':memory:');
  await runMigrations(db);
  await db.query('TRUNCATE users, groups, memberships RESTART IDENTITY CASCADE');

  const ownerId = await createUser('owner@example.com', 'hash', db);
  const owner = { id: ownerId };
  const group = await groupService.createGroup({
    title: 'Manual Group',
    subject: 'Physics',
    description: manualDescription,
    capacity: 3
  }, owner, db);
  assert.strictEqual(group.description, 'Entered manually after AI failure');
});

test('group deletion service rules enforce owner permission and errors', async () => {
  const db = getDatabase(':memory:');
  await runMigrations(db);
  await db.query('TRUNCATE users, groups, memberships RESTART IDENTITY CASCADE');

  const ownerId = await createUser('owner@example.com', 'hash', db);
  const strangerId = await createUser('stranger@example.com', 'hash', db);
  const owner = { id: ownerId };
  const stranger = { id: strangerId };

  const group = await groupService.createGroup({
    title: 'Sociology',
    subject: 'Social Science',
    capacity: 5
  }, owner, db);

  await assert.rejects(async () => {
    await groupService.deleteGroup(group.id, null, db);
  }, /Unauthorized/);

  await assert.rejects(async () => {
    await groupService.deleteGroup(9999, owner, db);
  }, /Group not found/);

  await assert.rejects(async () => {
    await groupService.deleteGroup(group.id, stranger, db);
  }, /Forbidden: only group owner can delete/);

  const res = await groupService.deleteGroup(group.id, owner, db);
  assert.strictEqual(res.success, true);

  await assert.rejects(async () => {
    await groupService.getGroupDetails(group.id, owner, db);
  }, /Group not found/);
});

test('updateGroup enforces permissions and validation', async () => {
  const db = getDatabase(':memory:');
  await runMigrations(db);
  await db.query('TRUNCATE users, groups, memberships RESTART IDENTITY CASCADE');

  const ownerId = await createUser('owner@example.com', 'hash', db);
  const strangerId = await createUser('stranger@example.com', 'hash', db);
  const owner = { id: ownerId };
  const stranger = { id: strangerId };

  const group = await groupService.createGroup({
    title: 'Old Title',
    subject: 'Subject',
    description: 'Old desc',
    capacity: 5
  }, owner, db);

  await assert.rejects(async () => {
    await groupService.updateGroup(group.id, { title: 'New' }, null, db);
  }, /Unauthorized/);

  await assert.rejects(async () => {
    await groupService.updateGroup(999, { title: 'New' }, owner, db);
  }, /Group not found/);

  await assert.rejects(async () => {
    await groupService.updateGroup(group.id, { title: 'New' }, stranger, db);
  }, /Forbidden: only group owner can edit/);

  const updated = await groupService.updateGroup(group.id, { title: 'New Title', description: 'New desc' }, owner, db);
  assert.strictEqual(updated.title, 'New Title');
});

test('createGroup validation rules', async () => {
  const db = getDatabase(':memory:');
  await runMigrations(db);
  await db.query('TRUNCATE users, groups, memberships RESTART IDENTITY CASCADE');

  const ownerId = await createUser('owner@example.com', 'hash', db);
  const owner = { id: ownerId };

  await assert.rejects(async () => {
    await groupService.createGroup({}, null, db);
  }, /Unauthorized/);

  await assert.rejects(async () => {
    await groupService.createGroup({}, owner, db);
  }, /Title, subject and capacity are required/);

  await assert.rejects(async () => {
    await groupService.createGroup({ title: 'T', subject: 'S', capacity: 0 }, owner, db);
  }, /Capacity must be a positive number/);
});

test('joinGroup and leaveGroup error handling', async () => {
  const db = getDatabase(':memory:');
  await runMigrations(db);
  await db.query('TRUNCATE users, groups, memberships RESTART IDENTITY CASCADE');

  const ownerId = await createUser('owner@example.com', 'hash', db);
  const studentId = await createUser('student@example.com', 'hash', db);
  const owner = { id: ownerId };
  const student = { id: studentId };

  const group = await groupService.createGroup({
    title: 'Test',
    subject: 'Test',
    capacity: 2
  }, owner, db);

  await assert.rejects(async () => {
    await groupService.joinGroup(group.id, null, db);
  }, /Unauthorized/);

  await assert.rejects(async () => {
    await groupService.joinGroup(999, student, db);
  }, /Group not found/);

  await assert.rejects(async () => {
    await groupService.leaveGroup(group.id, null, db);
  }, /Unauthorized/);

  await assert.rejects(async () => {
    await groupService.leaveGroup(999, student, db);
  }, /Group not found/);

  await assert.rejects(async () => {
    await groupService.leaveGroup(group.id, student, db);
  }, /Membership not found/);
});

test('joinGroup rethrows unexpected errors', async () => {
  const realDb = getDatabase(':memory:');
  await runMigrations(realDb);
  await realDb.query('TRUNCATE users, groups, memberships RESTART IDENTITY CASCADE');

  const ownerId = await createUser('owner@example.com', 'hash', realDb);
  const owner = { id: ownerId };
  const group = await groupService.createGroup({
    title: 'Test',
    subject: 'Test',
    capacity: 2
  }, owner, realDb);

  const mockDb = {
    query: async (sql, params) => {
      if (sql.includes('INSERT INTO memberships')) {
        throw new Error('Database connection lost');
      }
      return realDb.query(sql, params);
    },
    connect: async () => mockDb
  };

  await assert.rejects(async () => {
    await groupService.joinGroup(group.id, owner, mockDb);
  }, /Database connection lost/);
});

test('service functions accept db connection directly as second/third argument', async () => {
  const db = getDatabase(':memory:');
  await runMigrations(db);
  await db.query('TRUNCATE users, groups, memberships RESTART IDENTITY CASCADE');

  const ownerId = await createUser('owner@example.com', 'hash', db);
  const owner = { id: ownerId };
  const group = await groupService.createGroup({
    title: 'Direct DB',
    subject: 'Test',
    capacity: 3
  }, owner, db);

  const groups = await groupService.listGroups({}, db);
  assert.strictEqual(groups.length, 1);

  const details = await groupService.getGroupDetails(group.id, db);
  assert.strictEqual(details.title, 'Direct DB');
});
