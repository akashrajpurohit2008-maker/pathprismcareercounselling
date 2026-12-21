'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');

const root = path.join(__dirname, '..');
const config = require('../public/data/site-config.json');
const questionBank = require('../data/questions.json');

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', error => error ? reject(error) : resolve()));
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return port;
}

function startMockSmtp({ delayAfterDataMs = 0 } = {}) {
  const messages = [];
  const server = net.createServer(socket => {
    socket.setEncoding('utf8');
    let pending = '';
    let dataMode = false;
    let body = [];
    let authStep = 0;
    socket.write('220 pathprism-test.local ESMTP\r\n');
    socket.on('data', chunk => {
      pending += chunk;
      const lines = pending.split(/\r?\n/);
      pending = lines.pop() || '';
      for (const line of lines) {
        if (dataMode) {
          if (line === '.') {
            dataMode = false;
            const acceptedMessage = body.join('\r\n');
            body = [];
            setTimeout(() => {
              messages.push(acceptedMessage);
              if (!socket.destroyed) socket.write('250 2.0.0 accepted by local test mailbox\r\n');
            }, delayAfterDataMs);
          } else body.push(line.startsWith('..') ? line.slice(1) : line);
          continue;
        }
        const command = line.split(' ', 1)[0].toUpperCase();
        if (command === 'EHLO' || command === 'HELO') socket.write('250-pathprism-test.local\r\n250 AUTH PLAIN LOGIN\r\n');
        else if (command === 'AUTH') {
          if (/^AUTH\s+PLAIN\s+\S+/i.test(line)) socket.write('235 2.7.0 authenticated\r\n');
          else { authStep = 1; socket.write('334 VXNlcm5hbWU6\r\n'); }
        } else if (authStep === 1) { authStep = 2; socket.write('334 UGFzc3dvcmQ6\r\n'); }
        else if (authStep === 2) { authStep = 0; socket.write('235 2.7.0 authenticated\r\n'); }
        else if (command === 'MAIL' || command === 'RCPT' || command === 'RSET' || command === 'NOOP') socket.write('250 2.1.0 ok\r\n');
        else if (command === 'DATA') { dataMode = true; socket.write('354 end with <CRLF>.<CRLF>\r\n'); }
        else if (command === 'QUIT') { socket.write('221 2.0.0 bye\r\n'); socket.end(); }
        else socket.write('250 2.0.0 ok\r\n');
      }
    });
  });
  return { server, messages };
}

async function waitForMessages(messages, count) {
  const deadline = Date.now() + 5000;
  while (messages.length < count && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 25));
  assert.ok(messages.length >= count, `expected ${count} mock emails, received ${messages.length}`);
}

function decodeQuotedPrintable(message) {
  return message
    .replace(/=\r?\n/g, '')
    .replace(/=([0-9a-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

async function waitForServer(child, baseUrl, getLogs) {
  const deadline = Date.now() + 12000;
  let lastError;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Test server exited early (${child.exitCode}): ${getLogs()}`);
    try { if ((await fetch(`${baseUrl}/api/health`)).ok) return; }
    catch (error) { lastError = error; }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`Test server did not start: ${lastError?.message || 'timeout'} ${getLogs()}`);
}

test('reset, parent consent, username and PDF mail flows use only a local mock mailbox', { timeout: 45000 }, async t => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pathprism-mail-'));
  const dbPath = path.join(tempDir, 'mail-test.sqlite');
  const apiPort = await freePort();
  const mail = startMockSmtp({ delayAfterDataMs: 500 });
  await new Promise((resolve, reject) => mail.server.listen(0, '127.0.0.1', error => error ? reject(error) : resolve()));
  const smtpPort = mail.server.address().port;
  const baseUrl = `http://127.0.0.1:${apiPort}`;
  const appUrl = 'https://pathprism.example';
  const child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: {
      ...process.env,
      PORT: String(apiPort), APP_URL: appUrl, DB_PATH: dbPath,
      JWT_SECRET: 'mock-mail-only-secret-with-at-least-32-characters',
      NODE_ENV: 'development', COOKIE_SECURE: 'false',
      SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtpPort), SMTP_SECURE: 'false',
      SMTP_USER: 'mock-user', SMTP_PASS: 'mock-password', MAIL_FROM: 'PathPrism Test <test@pathprism.example>'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let output = '';
  child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
  child.stdout.on('data', chunk => { output += chunk; });
  child.stderr.on('data', chunk => { output += chunk; });
  t.after(async () => {
    mail.server.close();
    if (child.exitCode === null) {
      child.kill();
      await Promise.race([new Promise(resolve => child.once('exit', resolve)), new Promise(resolve => setTimeout(resolve, 2000))]);
      if (child.exitCode === null) child.kill('SIGKILL');
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });
  await waitForServer(child, baseUrl, () => output);

  const home = await fetch(`${baseUrl}/`);
  assert.equal(home.status, 200);
  const homeHtml = await home.text();
  assert.match(homeHtml, /rel="canonical" href="https:\/\/pathprism\.example\/"/);
  assert.match(homeHtml, /property="og:url" content="https:\/\/pathprism\.example\/"/);
  assert.match(homeHtml, /name="twitter:image" content="https:\/\/pathprism\.example\/og\/pathprism-social\.svg"/);
  assert.ok(!homeHtml.includes('__PATHPRISM_ORIGIN__'), 'homepage metadata has no unresolved origin placeholders');
  assert.match(homeHtml, /id="preview"/);
  assert.match(homeHtml, /id="registerTab"[^>]*role="tab"/);
  assert.match(homeHtml, /id="loginTab"[^>]*role="tab"/);
  const directIndex = await fetch(`${baseUrl}/index.html`);
  assert.match(await directIndex.text(), /rel="canonical" href="https:\/\/pathprism\.example\/"/);
  const stalePreview = await fetch(`${baseUrl}/pathprism-hero-preview.html`, { redirect: 'manual' });
  assert.equal(stalePreview.status, 301, 'the older preview page redirects without inline JavaScript');
  assert.equal(stalePreview.headers.get('location'), '/');
  for (const page of ['dashboard.html', 'report.html', 'reset-password.html', 'parent-consent.html']) {
    const response = await fetch(`${baseUrl}/${page}`);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /<meta name="robots" content="noindex">/i, `${page} must not be indexed`);
  }
  assert.match(await (await fetch(`${baseUrl}/reset-password.html`)).text(), /<meta name="referrer" content="no-referrer">/i);

  const password = 'first-test-passphrase';
  const registered = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Email Flow Student', email: 'student@example.test', username: 'mail_student', password, classLevel: 'Class 11 or 12', consent: true, ageGroup: '18_or_over', usernameEmailConsent: true })
  });
  assert.equal(registered.status, 201, await registered.text());
  const initialCookie = registered.headers.get('set-cookie')?.split(';', 1)[0];
  await waitForMessages(mail.messages, 1);
  assert.match(mail.messages[0], /student@example\.test/);
  assert.match(mail.messages[0], /mail_student/);
  assert.ok(!mail.messages[0].includes(password), 'credentials email never contains the password');

  const requestReset = async () => {
    const response = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'mail_student' })
    });
    assert.equal(response.status, 202);
    return (await response.json()).message;
  };
  const knownResetMessage = await requestReset();
  assert.equal(mail.messages.length, 1, 'reset response does not wait for SMTP delivery');
  await waitForMessages(mail.messages, 2);
  const firstResetToken = decodeQuotedPrintable(mail.messages[1]).match(/reset-password\.html\?token=([a-f0-9]{64})/i)?.[1];
  assert.ok(firstResetToken, 'reset message contains an APP_URL reset link');
  const unknownReset = await fetch(`${baseUrl}/api/auth/forgot-password`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'not_registered' })
  });
  assert.equal(unknownReset.status, 202);
  assert.equal((await unknownReset.json()).message, knownResetMessage, 'known and unknown usernames receive the same public response');
  await requestReset();
  await waitForMessages(mail.messages, 3);
  const currentResetToken = decodeQuotedPrintable(mail.messages[2]).match(/reset-password\.html\?token=([a-f0-9]{64})/i)?.[1];
  assert.ok(currentResetToken);
  const staleReset = await fetch(`${baseUrl}/api/auth/reset-password`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: firstResetToken, password: 'second-test-passphrase', passwordConfirm: 'second-test-passphrase' })
  });
  assert.equal(staleReset.status, 400, 'issuing a new token invalidates the earlier token');
  const reset = await fetch(`${baseUrl}/api/auth/reset-password`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: currentResetToken, password: 'second-test-passphrase', passwordConfirm: 'second-test-passphrase' })
  });
  assert.equal(reset.status, 200);
  assert.equal((await fetch(`${baseUrl}/api/me`, { headers: { cookie: initialCookie } })).status, 401, 'password reset ends existing sessions');
  const login = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'mail_student', password: 'second-test-passphrase' })
  });
  assert.equal(login.status, 200);
  const cookie = login.headers.get('set-cookie')?.split(';', 1)[0];

  const parentRequest = await fetch(`${baseUrl}/api/parental-consent/request`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ parentEmail: 'guardian@example.test' })
  });
  assert.equal(parentRequest.status, 200);
  await waitForMessages(mail.messages, 4);
  const parentToken = decodeQuotedPrintable(mail.messages[3]).match(/parent-consent\.html\?token=([a-f0-9]{64})/i)?.[1];
  assert.ok(parentToken, 'parent mail link uses configured APP_URL');
  assert.match(mail.messages[3], /does not independently verify identity or relationship/i);
  const confirmed = await fetch(`${baseUrl}/api/parental-consent/confirm`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: parentToken, guardianDeclaration: true })
  });
  assert.equal(confirmed.status, 200);
  const { grantCode: code } = await confirmed.json();
  const verified = await fetch(`${baseUrl}/api/parental-consent/verify`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code })
  });
  assert.equal(verified.status, 200);
  assert.equal((await verified.json()).valid, true);
  const minor = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Under 18 Student', email: 'minor@example.test', username: 'minor_student', password: 'minor-test-passphrase', classLevel: 'Class 9 or 10', consent: true, ageGroup: 'under18', parentConsentCode: code })
  });
  assert.equal(minor.status, 201);

  const newAttempt = await fetch(`${baseUrl}/api/tests`, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ questionBankVersion: config.assessmentVersion }) });
  const { test: attempt } = await newAttempt.json();
  const started = await fetch(`${baseUrl}/api/tests/${attempt.id}/start`, { method: 'POST', headers: { cookie } });
  assert.equal(started.status, 200);
  const questionsById = new Map(questionBank.questions.map(question => [question.id, question]));
  const questions = config.assessmentQuestionIds.map(id => questionsById.get(id));
  const answers = {};
  for (const question of questions) {
    answers[question.id] = 0;
    const saved = await fetch(`${baseUrl}/api/tests/${attempt.id}`, {
      method: 'PATCH', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ answers, currentQuestionId: question.id })
    });
    assert.equal(saved.status, 200, `failed to save ${question.id}`);
  }
  const submitted = await fetch(`${baseUrl}/api/tests/${attempt.id}`, {
    method: 'PATCH', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ answers, status: 'completed' })
  });
  assert.equal(submitted.status, 200);
  const noConsent = await fetch(`${baseUrl}/api/tests/${attempt.id}/email-report`, {
    method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ reportConsent: false })
  });
  assert.equal(noConsent.status, 403);
  const emailed = await fetch(`${baseUrl}/api/tests/${attempt.id}/email-report`, {
    method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ reportConsent: true })
  });
  assert.equal(emailed.status, 200);
  const emailResult = await emailed.json();
  assert.equal(emailResult.accepted, true);
  assert.match(emailResult.message, /delivery is not confirmed/i);
  await waitForMessages(mail.messages, 5);
  assert.match(mail.messages[4], /PathPrism-Career-Report\.pdf/);
  assert.ok(!mail.messages[4].includes('second-test-passphrase'), 'report email never contains the password');
});

