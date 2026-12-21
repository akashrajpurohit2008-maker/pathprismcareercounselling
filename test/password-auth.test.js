'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { DUMMY_LOGIN_HASH, verifyLoginPassword } = require('../lib/password-auth');

test('unknown usernames still run bcrypt compare against the fixed cost-12 dummy hash', async () => {
  assert.match(DUMMY_LOGIN_HASH, /^\$2[aby]\$12\$/);
  let compared;
  const bcrypt = { compare: async (password, hash) => { compared = { password, hash }; return true; } };
  assert.equal(await verifyLoginPassword(null, 'submitted-password', bcrypt), false);
  assert.deepEqual(compared, { password: 'submitted-password', hash: DUMMY_LOGIN_HASH });
});

test('known usernames compare against their stored hash and return the match result', async () => {
  let compared;
  const bcrypt = { compare: async (password, hash) => { compared = { password, hash }; return true; } };
  assert.equal(await verifyLoginPassword({ password_hash: 'stored-hash' }, 'submitted-password', bcrypt), true);
  assert.deepEqual(compared, { password: 'submitted-password', hash: 'stored-hash' });
});
