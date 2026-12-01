import test from 'node:test';
import assert from 'node:assert';
import https from 'node:https';
import { getDatabase, runMigrations } from '../db/database.js';
import * as authService from './authService.js';
import * as userRepo from '../repositories/userRepository.js';

process.env.NODE_ENV = 'test';

test('AC-1 valid registration stores a hashed password', async () => {
  const db = getDatabase(':memory:');
  await runMigrations(db);
  await db.query('TRUNCATE users, auth_providers RESTART IDENTITY CASCADE');

  const res = await authService.registerUser('student@example.com', 'secret123', db);

  assert.strictEqual(res.message, 'Registration successful');
  assert.ok(res.user.id > 0);
  assert.strictEqual(res.user.email, 'student@example.com');
  assert.notStrictEqual(res.user.password_hash, 'secret123');
  assert.ok(res.user.password_hash.includes(':'));

  const userRecord = await userRepo.findUserByEmail('student@example.com', db);
  assert.ok(userRecord.password_hash);
});

test('AC-2 invalid login does not create a session', async () => {
  const db = getDatabase(':memory:');
  await runMigrations(db);
  await db.query('TRUNCATE users, auth_providers RESTART IDENTITY CASCADE');

  await authService.registerUser('student@example.com', 'secret123', db);

  await assert.rejects(async () => {
    await authService.loginUser('student@example.com', 'wrongpassword', db);
  }, /Invalid credentials/);

  await assert.rejects(async () => {
    await authService.loginUser('nonexistent@example.com', 'secret123', db);
  }, /Invalid credentials/);

  await assert.rejects(async () => {
    await authService.loginUser('', '', db);
  }, /Invalid credentials/);
});

test('AC-3 Google sign-in creates or retrieves a user', async () => {
  const db = getDatabase(':memory:');
  await runMigrations(db);
  await db.query('TRUNCATE users, auth_providers RESTART IDENTITY CASCADE');
  
  const mockGoogleProfile = {
    providerUserId: 'google_123456',
    email: 'googleuser@example.com',
    verified: true
  };

  const res = await authService.googleSignIn(mockGoogleProfile, db);
  assert.strictEqual(res.message, 'Google sign-in successful');
  assert.ok(res.user.id > 0);
  assert.strictEqual(res.user.email, 'googleuser@example.com');
  assert.strictEqual(res.user.password_hash, null);

  const res2 = await authService.googleSignIn(mockGoogleProfile, db);
  assert.strictEqual(res2.user.id, res.user.id);

  const providers = await userRepo.getAuthProvidersForUser(res.user.id, db);
  assert.strictEqual(providers.length, 1);
  assert.strictEqual(providers[0].provider, 'google');
  assert.strictEqual(providers[0].provider_user_id, 'google_123456');
  assert.strictEqual(providers[0].verified, 1);
});

test('AC-4 account linking keeps one user record', async () => {
  const db = getDatabase(':memory:');
  await runMigrations(db);
  await db.query('TRUNCATE users, auth_providers RESTART IDENTITY CASCADE');

  const localReg = await authService.registerUser('dual@example.com', 'password123', db);
  const userId = localReg.user.id;

  const mockGoogleProfile = {
    providerUserId: 'google_dual_999',
    email: 'dual@example.com',
    verified: true
  };

  const linkRes = await authService.linkGoogleAccount(userId, mockGoogleProfile, db);
  assert.strictEqual(linkRes.message, 'Google account linked successfully');

  const user = await userRepo.findUserByEmail('dual@example.com', db);
  assert.strictEqual(user.id, userId);

  const allUsersRes = await db.query('SELECT * FROM users WHERE email = $1', ['dual@example.com']);
  assert.strictEqual(allUsersRes.rows.length, 1);

  const localLogin = await authService.loginUser('dual@example.com', 'password123', db);
  assert.strictEqual(localLogin.user.id, userId);

  const googleLogin = await authService.googleSignIn(mockGoogleProfile, db);
  assert.strictEqual(googleLogin.user.id, userId);
});

test('verifyGoogleToken handles test mode and token parsing', async () => {
  const tokenInfo = await authService.verifyGoogleToken('mock_token_123_test@example.com');
  assert.strictEqual(tokenInfo.email, 'test@example.com');

  const defaultTokenInfo = await authService.verifyGoogleToken(null);
  assert.strictEqual(defaultTokenInfo.email, 'googleuser@example.com');
});

test('verifyGoogleToken real https.get success, error and network failure', async () => {
  const originalEnv = process.env.NODE_ENV;
  delete process.env.NODE_ENV;

  const originalGet = https.get;
  
  // Success mock
  https.get = (url, cb) => {
    const res = {
      on: (event, handler) => {
        if (event === 'data') handler(JSON.stringify({ sub: '12345', email: 'net@example.com', email_verified: true }));
        if (event === 'end') handler();
      }
    };
    cb(res);
    return { on: (e, h) => {} };
  };

  const result = await authService.verifyGoogleToken('some_token');
  assert.strictEqual(result.email, 'net@example.com');

  // Error response mock
  https.get = (url, cb) => {
    const res = {
      on: (event, handler) => {
        if (event === 'data') handler(JSON.stringify({ error: 'invalid_token' }));
        if (event === 'end') handler();
      }
    };
    cb(res);
    return { on: (e, h) => {} };
  };

  await assert.rejects(async () => {
    await authService.verifyGoogleToken('bad_token');
  }, /Invalid Google token/);

  // Invalid JSON response mock
  https.get = (url, cb) => {
    const res = {
      on: (event, handler) => {
        if (event === 'data') handler('invalid-json');
        if (event === 'end') handler();
      }
    };
    cb(res);
    return { on: (e, h) => {} };
  };

  await assert.rejects(async () => {
    await authService.verifyGoogleToken('json_token');
  }, /Failed to parse Google token response/);

  // Network error mock
  https.get = (url, cb) => {
    return {
      on: (event, handler) => {
        if (event === 'error') handler(new Error('Network error'));
      }
    };
  };

  await assert.rejects(async () => {
    await authService.verifyGoogleToken('err_token');
  }, /Network error/);

  https.get = originalGet;
  process.env.NODE_ENV = originalEnv;
});

test('linkGoogleAccount validation and error handling', async () => {
  const db = getDatabase(':memory:');
  await runMigrations(db);
  await db.query('TRUNCATE users, auth_providers RESTART IDENTITY CASCADE');

  const user1 = await authService.registerUser('user1@example.com', 'pass123', db);
  const user2 = await authService.registerUser('user2@example.com', 'pass123', db);

  const profile = { providerUserId: 'goog_999', email: 'user1@example.com', verified: true };

  await assert.rejects(async () => {
    await authService.linkGoogleAccount(null, profile, db);
  }, /Invalid linking request/);

  const res1 = await authService.linkGoogleAccount(user1.user.id, profile, db);
  assert.strictEqual(res1.message, 'Google account linked successfully');

  const res2 = await authService.linkGoogleAccount(user1.user.id, profile, db);
  assert.strictEqual(res2.message, 'Google account already linked');

  await assert.rejects(async () => {
    await authService.linkGoogleAccount(user2.user.id, profile, db);
  }, /Google account already linked to another user/);
});

test('googleSignIn validation and existing email error', async () => {
  const db = getDatabase(':memory:');
  await runMigrations(db);
  await db.query('TRUNCATE users, auth_providers RESTART IDENTITY CASCADE');
  
  await assert.rejects(async () => {
    await authService.googleSignIn(null, db);
  }, /Invalid Google profile/);

  await assert.rejects(async () => {
    await authService.googleSignIn({ providerUserId: '' }, db);
  }, /Invalid Google profile/);

  await authService.registerUser('existing@example.com', 'pass123', db);

  await assert.rejects(async () => {
    await authService.googleSignIn({ providerUserId: 'goog_888', email: 'existing@example.com', verified: true }, db);
  }, /Account with this email already exists/);
});

test('registerUser validation errors', async () => {
  const db = getDatabase(':memory:');
  await runMigrations(db);
  await db.query('TRUNCATE users, auth_providers RESTART IDENTITY CASCADE');

  await assert.rejects(async () => {
    await authService.registerUser('', 'pass', db);
  }, /Email and password are required/);

  await authService.registerUser('test@example.com', 'pass', db);
  await assert.rejects(async () => {
    await authService.registerUser('test@example.com', 'pass', db);
  }, /Email already registered/);
});

test('verifyPassword edge cases', () => {
  assert.strictEqual(authService.verifyPassword('pass', null), false);
  assert.strictEqual(authService.verifyPassword('pass', 'nosalt'), false);
  assert.strictEqual(authService.verifyPassword('pass', 'salt:'), false);
});

test('verifyGoogleToken string email_verified and missing sub', async () => {
  const originalEnv = process.env.NODE_ENV;
  delete process.env.NODE_ENV;
  const originalGet = https.get;

  https.get = (url, cb) => {
    const res = {
      on: (event, handler) => {
        if (event === 'data') handler(JSON.stringify({ sub: '999', email: 'str@example.com', email_verified: 'true' }));
        if (event === 'end') handler();
      }
    };
    cb(res);
    return { on: (e, h) => {} };
  };

  const res = await authService.verifyGoogleToken('token1');
  assert.strictEqual(res.verified, true);

  const mockShort = await authService.verifyGoogleToken('mock_token_');
  assert.strictEqual(mockShort.providerUserId, 'google_123');

  https.get = (url, cb) => {
    const res = {
      on: (event, handler) => {
        if (event === 'data') handler(JSON.stringify({ sub: '999', email: 'str@example.com' }));
        if (event === 'end') handler();
      }
    };
    cb(res);
    return { on: (e, h) => {} };
  };

  const res2 = await authService.verifyGoogleToken('token_unverified');
  assert.strictEqual(res2.verified, false);

  https.get = (url, cb) => {
    const res = {
      on: (event, handler) => {
        if (event === 'data') handler(JSON.stringify({ email: 'nosub@example.com' }));
        if (event === 'end') handler();
      }
    };
    cb(res);
    return { on: (e, h) => {} };
  };

  await assert.rejects(async () => {
    await authService.verifyGoogleToken('token2');
  }, /Invalid Google token/);

  https.get = originalGet;
  process.env.NODE_ENV = originalEnv;
});

test('googleSignIn and linkGoogleAccount with verified false', async () => {
  const db = getDatabase(':memory:');
  await runMigrations(db);
  await db.query('TRUNCATE users, auth_providers RESTART IDENTITY CASCADE');

  const profileUnverified = { providerUserId: 'goog_unverified', email: 'unverified@example.com', verified: false };
  const res = await authService.googleSignIn(profileUnverified, db);
  assert.strictEqual(res.message, 'Google sign-in successful');

  const user = await userRepo.findUserByEmail('unverified@example.com', db);
  const providers = await userRepo.getAuthProvidersForUser(user.id, db);
  assert.strictEqual(providers[0].verified, 0);

  const user2 = await authService.registerUser('linkunv@example.com', 'pass123', db);
  const profile2 = { providerUserId: 'goog_link_unv', email: 'linkunv@example.com', verified: false };
  const linkRes = await authService.linkGoogleAccount(user2.user.id, profile2, db);
  assert.strictEqual(linkRes.message, 'Google account linked successfully');
});
