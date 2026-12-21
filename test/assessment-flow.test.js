'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const Database = require('better-sqlite3');

const root = path.join(__dirname, '..');
const bank = require('../data/questions.json');
const config = require('../public/data/site-config.json');

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', error => error ? reject(error) : resolve()));
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return port;
}

async function waitForServer(child, baseUrl) {
  const deadline = Date.now() + 12000;
  let lastError;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Test server exited early (${child.exitCode}).`);
    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.ok) return;
    } catch (error) { lastError = error; }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`Test server did not become ready: ${lastError?.message || 'timeout'}`);
}

test('four separate students get dashboard access and a signed-in student can finish all 45 questions', { timeout: 30000 }, async t => {
  assert.equal(config.assessmentQuestionCount, 45);
  assert.equal(config.assessmentQuestionIds.length, 45);
  const questionById = new Map(bank.questions.map(question => [question.id, question]));
  const questions = config.assessmentQuestionIds.map(id => questionById.get(id));
  assert.equal(questions.filter(Boolean).length, 45, 'configured question IDs must resolve to the question bank');

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pathprism-assessment-'));
  const testDbPath = path.join(tempDir, 'test.sqlite');
  const relativeDb = path.relative(path.resolve(root, '..'), testDbPath);
  const port = await freePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: {
      ...process.env,
      PORT: String(port),
      APP_URL: baseUrl,
      DB_PATH: relativeDb,
      JWT_SECRET: 'test-only-secret-that-is-at-least-32-characters-long',
      COOKIE_SECURE: 'false',
      SMTP_HOST: 'smtp.invalid', SMTP_USER: 'test-only', SMTP_PASS: 'test-only-not-a-real-secret'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let serverOutput = '';
  let serverErrors = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', chunk => { serverOutput += chunk; });
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', chunk => { serverErrors += chunk; });
  t.after(async () => {
    if (child.exitCode === null) {
      child.kill();
      await Promise.race([
        new Promise(resolve => child.once('exit', resolve)),
        new Promise(resolve => setTimeout(resolve, 2000))
      ]);
      if (child.exitCode === null) child.kill('SIGKILL');
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  try {
    await waitForServer(child, baseUrl);
  } catch (error) {
    throw new Error(`${error.message} stdout: ${serverOutput} stderr: ${serverErrors}`);
  }

  const publicDataFiles = fs.readdirSync(path.join(root, 'public', 'data')).filter(file => file.endsWith('.json'));
  for (const file of publicDataFiles) {
    const response = await fetch(`${baseUrl}/data/${file}`);
    assert.equal(response.status, 200, `public data file ${file} remains available`);
    const payload = await response.json();
    for (const question of payload.questions || []) {
      assert.equal(Object.hasOwn(question, 'answer'), false, `${file} must not expose question answer keys`);
      assert.equal(Object.hasOwn(question, 'correctIndex'), false, `${file} must not expose question correctIndex keys`);
    }
  }
  const publicQuestions = await (await fetch(`${baseUrl}/data/questions.json`)).json();
  assert.equal(publicQuestions.questions.length, bank.questions.length, 'public question count remains unchanged');
  assert.deepEqual(publicQuestions.questions.map(question => question.id), bank.questions.map(question => question.id), 'stable question IDs remain unchanged');
  const guestAnswerPayload = Object.fromEntries(questions.map(question => [question.id, 0]));
  const guestScore = await fetch(`${baseUrl}/api/guest/score`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ answers: guestAnswerPayload })
  });
  assert.equal(guestScore.status, 200);
  const guestResult = (await guestScore.json()).result;
  assert.equal(guestResult.counts.total, 45, 'guest score keeps the active 45-question flow');
  assert.equal(Object.hasOwn(guestResult, 'answerChecks'), false, 'guest scoring never returns answer keys');

  const timestamp = Date.now();
  const sessions = [];
  for (let index = 0; index < 4; index++) {
    const username = `student_${timestamp}_${index}`;
    const password = 'test-password-123';
    const registered = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: `Assessment Student ${index + 1}`, email: `test-${timestamp}-${index}@example.com`, username,
        password, classLevel: 'Class 11 or 12', consent: true, ageGroup: '18_or_over'
      })
    });
    if (registered.status !== 201) throw new Error(`Student ${index + 1} registration failed (${registered.status}): ${await registered.text()}`);
    const cookie = registered.headers.get('set-cookie')?.split(';', 1)[0];
    assert.ok(cookie, `student ${index + 1} should receive a separate session`);
    assert.doesNotMatch(registered.headers.get('set-cookie') || '', /; Secure(?:;|$)/i, 'local HTTP development cookies remain usable');
    sessions.push({ cookie, username, password });
  }
  const dashboard = await fetch(`${baseUrl}/dashboard.html`);
  assert.equal(dashboard.status, 200, 'the dashboard route must load for every signed-in account');
  assert.match(await dashboard.text(), /assessment-chooser/);
  for (const session of sessions) {
    const login = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: session.username, password: session.password })
    });
    if (login.status !== 200) throw new Error(`Login failed for ${session.username} (${login.status}): ${await login.text()}`);
    session.cookie = login.headers.get('set-cookie')?.split(';', 1)[0];
    assert.ok(session.cookie, 'login should create an authenticated dashboard session');
    const me = await fetch(`${baseUrl}/api/me`, { headers: { cookie: session.cookie } });
    assert.equal(me.status, 200);
    assert.equal((await me.json()).user.username, session.username, 'login should load the correct person’s account');
  }
  const resetForKnownUser = await fetch(`${baseUrl}/api/auth/forgot-password`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: sessions[0].username })
  });
  const resetForUnknownUser = await fetch(`${baseUrl}/api/auth/forgot-password`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: `missing_${timestamp}` })
  });
  assert.equal(resetForKnownUser.status, 503);
  assert.equal(resetForUnknownUser.status, 503);
  const knownResetError = await resetForKnownUser.json();
  const unknownResetError = await resetForUnknownUser.json();
  assert.deepEqual(knownResetError, unknownResetError, 'reset errors must not disclose whether a username exists');
  assert.match(unknownResetError.error, /APP_URL/);
  const parentConsent = await fetch(`${baseUrl}/api/parental-consent/request`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ parentEmail: `parent-${timestamp}@example.com` })
  });
  assert.equal(parentConsent.status, 503, 'parent consent must not send a localhost link');
  assert.match((await parentConsent.json()).error, /APP_URL/);
  const otherStudents = await Promise.all(sessions.slice(1).map(async session => {
    const response = await fetch(`${baseUrl}/api/tests`, { headers: { cookie: session.cookie } });
    return { response, data: await response.json() };
  }));
  for (const { response, data } of otherStudents) {
    assert.equal(response.status, 200);
    assert.deepEqual(data.tests, [], 'each new user should see their own empty dashboard');
  }
  const cookie = sessions[0].cookie;
  assert.ok(cookie, 'registration should create an authenticated session');
  const authHeaders = { 'content-type': 'application/json', cookie };

  const created = await fetch(`${baseUrl}/api/tests`, {
    method: 'POST', headers: authHeaders, body: JSON.stringify({ questionBankVersion: config.assessmentVersion })
  });
  if (created.status !== 201) throw new Error(`Attempt creation failed (${created.status}): ${await created.text()}`);
  const { test: attempt } = await created.json();
  const started = await fetch(`${baseUrl}/api/tests/${attempt.id}/start`, { method: 'POST', headers: authHeaders });
  if (started.status !== 200) throw new Error(`Timer start failed (${started.status}): ${await started.text()}`);
  const timer = await started.json();
  assert.ok(timer.remainingSeconds > 0 && timer.remainingSeconds <= config.assessmentDurationMinutes * 60, 'timer should start within the configured 20-minute limit');

  const answers = {};
  for (const [index, question] of questions.entries()) {
    answers[question.id] = 0;
    const saved = await fetch(`${baseUrl}/api/tests/${attempt.id}`, {
      method: 'PATCH', headers: authHeaders,
      body: JSON.stringify({ answers, currentQuestionId: question.id })
    });
    if (saved.status !== 200) throw new Error(`Question ${index + 1} (${question.id}) failed to save (${saved.status}): ${await saved.text()}`);
    if (index === 0) {
      const outOfOrderAnswers = { ...answers, [questions[2].id]: 0 };
      const outOfOrder = await fetch(`${baseUrl}/api/tests/${attempt.id}`, {
        method: 'PATCH', headers: authHeaders,
        body: JSON.stringify({ answers: outOfOrderAnswers, currentQuestionId: questions[2].id })
      });
      assert.equal(outOfOrder.status, 409, 'strict mode should reject skipping forward');
    }
    if (index === 18) {
      const retried = await fetch(`${baseUrl}/api/tests/${attempt.id}`, {
        method: 'PATCH', headers: authHeaders,
        body: JSON.stringify({ answers, currentQuestionId: question.id })
      });
      if (retried.status !== 200) throw new Error(`Retry after a lost response failed (${retried.status}): ${await retried.text()}`);
      const changedAnswers = { ...answers, [question.id]: 1 };
      const changed = await fetch(`${baseUrl}/api/tests/${attempt.id}`, {
        method: 'PATCH', headers: authHeaders,
        body: JSON.stringify({ answers: changedAnswers, currentQuestionId: question.id })
      });
      assert.equal(changed.status, 409, 'strict mode should reject changing a saved answer');
    }
  }

  const submitted = await fetch(`${baseUrl}/api/tests/${attempt.id}`, {
    method: 'PATCH', headers: authHeaders,
    body: JSON.stringify({ answers, status: 'completed' })
  });
  if (submitted.status !== 200) throw new Error(`Final submission failed (${submitted.status}): ${await submitted.text()}`);
  const completed = (await submitted.json()).test;
  assert.equal(completed.status, 'completed');
  assert.equal(Object.keys(completed.answers).length, 45);
  assert.ok(Array.isArray(completed.result.answerChecks), 'authenticated results keep answer review for the report');
  const ownReport = await fetch(`${baseUrl}/api/tests/${attempt.id}`, { headers: { cookie } });
  assert.equal(ownReport.status, 200, 'a student can retrieve their completed report data');
  const otherReport = await fetch(`${baseUrl}/api/tests/${attempt.id}`, { headers: { cookie: sessions[1].cookie } });
  assert.equal(otherReport.status, 404, 'other students cannot access a saved report');
  const reportPage = await fetch(`${baseUrl}/report.html`);
  assert.equal(reportPage.status, 200);
  assert.match(await reportPage.text(), /name="robots" content="noindex"/);
  const reportWithoutConsent = await fetch(`${baseUrl}/api/tests/${attempt.id}/email-report`, {
    method: 'POST', headers: authHeaders, body: JSON.stringify({ reportConsent: false })
  });
  assert.equal(reportWithoutConsent.status, 403, 'report email requires separate, explicit consent');

  const secondAttempt = await fetch(`${baseUrl}/api/tests`, {
    method: 'POST', headers: authHeaders, body: JSON.stringify({ questionBankVersion: config.assessmentVersion })
  });
  const { test: unfinished } = await secondAttempt.json();
  const firstStart = await fetch(`${baseUrl}/api/tests/${unfinished.id}/start`, { method: 'POST', headers: authHeaders });
  assert.equal(firstStart.status, 200);
  const firstTime = (await firstStart.json()).remainingSeconds;
  const resumed = await fetch(`${baseUrl}/api/tests`, { headers: { cookie } });
  const history = await resumed.json();
  assert.ok(history.tests.some(item => item.id === unfinished.id && item.status === 'in_progress'), 'unfinished attempt appears in the saved history for resume');
  const secondStart = await fetch(`${baseUrl}/api/tests/${unfinished.id}/start`, { method: 'POST', headers: authHeaders });
  assert.equal(secondStart.status, 200);
  const resumedTime = (await secondStart.json()).remainingSeconds;
  assert.ok(resumedTime > 0 && resumedTime <= firstTime, 'resuming uses the original bounded timer');
  const db = new Database(testDbPath);
  db.prepare("UPDATE test_attempts SET expires_at=datetime('now','-1 minute') WHERE id=?").run(unfinished.id);
  db.close();
  const timedOutSave = await fetch(`${baseUrl}/api/tests/${unfinished.id}`, {
    method: 'PATCH', headers: authHeaders,
    body: JSON.stringify({ answers: { [questions[0].id]: 0 }, currentQuestionId: questions[0].id })
  });
  assert.equal(timedOutSave.status, 409, 'expired assessments reject new answers and preserve saved work');
  const timedOutSubmit = await fetch(`${baseUrl}/api/tests/${unfinished.id}`, {
    method: 'PATCH', headers: authHeaders, body: JSON.stringify({ status: 'completed' })
  });
  assert.equal(timedOutSubmit.status, 200, 'expired assessment submits only the answers saved before timeout');
  assert.equal((await timedOutSubmit.json()).test.status, 'completed');

  const wrongDeletePassword = await fetch(`${baseUrl}/api/me`, {
    method: 'DELETE', headers: { 'content-type': 'application/json', cookie: sessions[3].cookie },
    body: JSON.stringify({ password: 'incorrect-password' })
  });
  assert.equal(wrongDeletePassword.status, 401);
  const deleted = await fetch(`${baseUrl}/api/me`, {
    method: 'DELETE', headers: { 'content-type': 'application/json', cookie: sessions[3].cookie },
    body: JSON.stringify({ password: sessions[3].password })
  });
  assert.equal(deleted.status, 200);
  assert.equal((await fetch(`${baseUrl}/api/me`, { headers: { cookie: sessions[3].cookie } })).status, 401, 'account deletion invalidates its session');
});
