'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { databasePersistenceWarning } = require('../lib/deployment-config');

const root = path.join(__dirname, '..');

test('production warns for relative or app-local SQLite paths and accepts external persistent paths', () => {
  assert.match(databasePersistenceWarning({ nodeEnv: 'production', dbPath: './db/pathprism.sqlite', appDir: root }), /persistent disk\/volume.*lost on redeploy/i);
  assert.match(databasePersistenceWarning({ nodeEnv: 'production', dbPath: path.join(root, 'data', 'db.sqlite'), appDir: root }), /persistent disk\/volume/i);
  assert.equal(databasePersistenceWarning({ nodeEnv: 'production', dbPath: path.join(os.tmpdir(), 'pathprism.sqlite'), appDir: root }), null);
  assert.equal(databasePersistenceWarning({ nodeEnv: 'development', dbPath: './db/pathprism.sqlite', appDir: root }), null);
});

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', error => error ? reject(error) : resolve()));
  const port = server.address().port;
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return port;
}

async function waitForServer(child, url) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Server exited before health check (${child.exitCode}).`);
    try { if ((await fetch(`${url}/api/health`)).ok) return; } catch {}
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error('Server did not become ready.');
}

test('production rejects HTTP APP_URL and marks auth cookies Secure over configured HTTPS', { timeout: 25000 }, async t => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pathprism-security-'));
  let child;
  t.after(async () => {
    if (child && child.exitCode === null) {
      child.kill();
      await Promise.race([new Promise(resolve => child.once('exit', resolve)), new Promise(resolve => setTimeout(resolve, 1500))]);
      if (child.exitCode === null) child.kill('SIGKILL');
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  const invalid = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: { ...process.env, PORT: String(await freePort()), DB_PATH: path.join(tempDir, 'invalid.sqlite'), NODE_ENV: 'production', APP_URL: 'http://pathprism.example', JWT_SECRET: 'test-only-secret-with-at-least-32-characters' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let invalidOutput = '';
  invalid.stdout.setEncoding('utf8'); invalid.stderr.setEncoding('utf8');
  invalid.stdout.on('data', chunk => { invalidOutput += chunk; });
  invalid.stderr.on('data', chunk => { invalidOutput += chunk; });
  await Promise.race([new Promise(resolve => invalid.once('exit', resolve)), new Promise((_, reject) => setTimeout(() => reject(new Error('Invalid production URL was not rejected.')), 5000))]);
  assert.notEqual(invalid.exitCode, 0);
  assert.match(invalidOutput, /Production requires an https:\/\/ APP_URL/);

  const port = await freePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: { ...process.env, PORT: String(port), DB_PATH: path.join(tempDir, 'production.sqlite'), NODE_ENV: 'production', APP_URL: 'https://pathprism.example', JWT_SECRET: 'test-only-secret-with-at-least-32-characters', SMTP_HOST: '', SMTP_USER: '', SMTP_PASS: '' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  await waitForServer(child, baseUrl);
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Secure Cookie Check', email: 'secure-cookie@example.test', username: 'secure_cookie_check', password: 'test-password-123', classLevel: 'Class 11 or 12', consent: true, ageGroup: '18_or_over' })
  });
  assert.equal(response.status, 201);
  assert.match(response.headers.get('set-cookie') || '', /; Secure(?:;|$)/i, 'production auth cookie carries Secure');
  assert.match(response.headers.get('set-cookie') || '', /HttpOnly/i);

  let genericLoginMessage;
  for (let index = 0; index < 8; index += 1) {
    const attempt = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: index % 2 ? 'secure_cookie_check' : 'unknown_user', password: 'wrong-password' })
    });
    assert.equal(attempt.status, 401);
    const payload = await attempt.json();
    if (genericLoginMessage === undefined) genericLoginMessage = payload.error;
    assert.equal(payload.error, genericLoginMessage, 'login errors do not reveal account existence');
  }
  const limitedLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'secure_cookie_check', password: 'wrong-password' })
  });
  assert.equal(limitedLogin.status, 429, 'login attempts are rate limited');

  let genericResetMessage;
  for (let index = 0; index < 5; index += 1) {
    const attempt = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'unknown_user' })
    });
    assert.equal(attempt.status, 202);
    const payload = await attempt.json();
    if (genericResetMessage === undefined) genericResetMessage = payload.message;
    assert.equal(payload.message, genericResetMessage);
  }
  const limitedReset = await fetch(`${baseUrl}/api/auth/forgot-password`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'unknown_user' })
  });
  assert.equal(limitedReset.status, 429, 'reset requests are rate limited');
});

test('TRUST_PROXY=1 rate limits by the forwarded client IP', { timeout: 25000 }, async t => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pathprism-proxy-'));
  const port = await freePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: {
      ...process.env,
      PORT: String(port),
      NODE_ENV: 'development',
      TRUST_PROXY: '1',
      APP_URL: baseUrl,
      DB_PATH: path.relative(root, path.join(tempDir, 'proxy.sqlite')),
      JWT_SECRET: 'test-only-secret-with-at-least-32-characters',
      SMTP_HOST: '', SMTP_USER: '', SMTP_PASS: ''
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  t.after(async () => {
    if (child.exitCode === null) {
      child.kill();
      await Promise.race([new Promise(resolve => child.once('exit', resolve)), new Promise(resolve => setTimeout(resolve, 1500))]);
      if (child.exitCode === null) child.kill('SIGKILL');
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });
  await waitForServer(child, baseUrl);
  const attempt = clientIp => fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': clientIp },
    body: JSON.stringify({ username: 'unknown_user', password: 'wrong-password' })
  });
  for (let index = 0; index < 8; index += 1) assert.equal((await attempt('198.51.100.10')).status, 401);
  assert.equal((await attempt('198.51.100.10')).status, 429, 'same forwarded address reaches the login limit');
  assert.equal((await attempt('198.51.100.11')).status, 401, 'a different forwarded address has an independent limit');
});
