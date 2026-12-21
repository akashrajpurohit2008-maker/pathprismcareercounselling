'use strict';

// Fixed cost-12 bcrypt hash of a non-user password for unknown usernames.
const DUMMY_LOGIN_HASH = '$2a$12$8ZzW5xUVuMyiBVSezjv42OADLJuaKlKQrFuV89vq4gUipn43OM0.O';

async function verifyLoginPassword(row, password, bcrypt) {
  const hash = row?.password_hash || DUMMY_LOGIN_HASH;
  const matches = await bcrypt.compare(password, hash);
  return Boolean(row && matches);
}

module.exports = { DUMMY_LOGIN_HASH, verifyLoginPassword };
