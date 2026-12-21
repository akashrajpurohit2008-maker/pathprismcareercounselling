'use strict';

const path = require('node:path');
const fs = require('node:fs');
const dotenv = require('dotenv');
dotenv.config({ path: process.env.PATHPRISM_ENV_FILE || path.join(__dirname, '.env') });

const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const crypto = require('node:crypto');
const nodemailer = require('nodemailer');
const { databasePersistenceWarning } = require('./lib/deployment-config');
const persistenceWarning = databasePersistenceWarning({ nodeEnv: process.env.NODE_ENV, dbPath: process.env.DB_PATH, appDir: __dirname });
if (persistenceWarning) console.warn(persistenceWarning);
const db = require('./db');
const { makePdf } = require('./lib/report-pdf');
const { verifyLoginPassword } = require('./lib/password-auth');
const questionBank = require('./data/questions.json');
const careerBank = require('./public/data/careers.json');
const siteConfig = require('./public/data/site-config.json');
const PathPrismScoring = require('./public/js/scoring.js');

function cleanupExpiredTokens() {
  db.prepare(`DELETE FROM password_resets WHERE expires_at<=CURRENT_TIMESTAMP OR used_at IS NOT NULL`).run();
  db.prepare(`DELETE FROM parental_consents WHERE expires_at<=CURRENT_TIMESTAMP OR (grant_expires_at IS NOT NULL AND grant_expires_at<=CURRENT_TIMESTAMP) OR consumed_at IS NOT NULL`).run();
}

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error('Set JWT_SECRET to a random secret of at least 32 characters in .env');
}

const app = express();
const configuredTrustProxy = process.env.TRUST_PROXY;
const trustProxyHops = configuredTrustProxy === undefined || configuredTrustProxy.trim() === ''
  ? (process.env.NODE_ENV === 'production' ? 1 : 0)
  : Number(configuredTrustProxy);
if (!Number.isSafeInteger(trustProxyHops) || trustProxyHops < 0) {
  throw new Error('TRUST_PROXY must be a non-negative integer hop count.');
}
app.set('trust proxy', trustProxyHops);
const PORT = Number(process.env.PORT) || 3000;
const APP_URL = (process.env.APP_URL || `http://localhost:${PORT}`).replace(/\/+$/, '');
const SMTP_CONFIGURED = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
const COOKIE_SECURE = process.env.NODE_ENV === 'production' || process.env.COOKIE_SECURE === 'true';
let parsedAppUrl;
try {
  parsedAppUrl = new URL(APP_URL);
  if (!['http:', 'https:'].includes(parsedAppUrl.protocol) || parsedAppUrl.pathname !== '/' || parsedAppUrl.search || parsedAppUrl.hash) throw new Error('unsupported URL shape');
} catch {
  throw new Error('Set APP_URL to a valid http:// or https:// base URL.');
}
if (process.env.NODE_ENV === 'production' && parsedAppUrl.protocol !== 'https:') {
  throw new Error('Production requires an https:// APP_URL.');
}
const APP_URL_IS_LOCAL = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(parsedAppUrl.hostname.toLowerCase());
if (SMTP_CONFIGURED && APP_URL_IS_LOCAL) {
  console.warn('SMTP is configured, but APP_URL points to localhost. Password-reset and parent-consent links will be blocked until APP_URL is reachable by the recipient.');
}
function requireReachableEmailUrl(res) {
  if (APP_URL_IS_LOCAL) {
    res.status(503).json({ error: 'Email links are disabled because APP_URL points to localhost. Set APP_URL to an address the recipient can open, then restart PathPrism.' });
    return false;
  }
  return true;
}
const levels = new Set(['Class 9 or 10', 'Class 11 or 12', 'Exploring after school']);
const questionById = new Map(questionBank.questions.map(question => [question.id, question]));
const configuredAssessmentIds = siteConfig.assessmentQuestionIds || [];
const assessmentIds = new Set(configuredAssessmentIds);
const assessmentQuestions = configuredAssessmentIds.map(id => questionById.get(id)).filter(Boolean);
if (assessmentQuestions.length !== siteConfig.assessmentQuestionCount || assessmentIds.size !== assessmentQuestions.length) {
  throw new Error('Assessment question IDs must be unique and match assessmentQuestionCount.');
}
const assessmentVersion = siteConfig.assessmentVersion || 'v4';
const questionsForAttempt = row => row?.question_bank_version === assessmentVersion ? assessmentQuestions : questionBank.questions;
const knowledgeSkills = new Set(questionBank.knowledgeSkills);
const plainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const emailOk = value => typeof value === 'string' && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const validPassword = value => typeof value === 'string' && Buffer.byteLength(value, 'utf8') >= 8 && Buffer.byteLength(value, 'utf8') <= 72;
const hashToken = value => crypto.createHash('sha256').update(value).digest('hex');

app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      formAction: ["'self'"],
      scriptSrc: ["'self'", 'https://cdnjs.cloudflare.com'],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      styleSrcAttr: ["'unsafe-inline'"],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"]
    }
  },
  crossOriginEmbedderPolicy: false
}));
app.use(express.json({ limit: '64kb' }));
app.use(cookieParser());
app.use((req, res, next) => {
  const privatePage = /^\/(dashboard|report|reset-password|parent-consent)\.html$/i.test(req.path);
  if (privatePage || req.path === '/api' || req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store, private, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  }
  next();
});

const registerLimit = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false });
const loginLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: true, legacyHeaders: false });
const resetLimit = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false });
const parentRequestLimit = rateLimit({ windowMs: 60 * 60 * 1000, limit: 3, standardHeaders: true, legacyHeaders: false });
const parentCodeLimit = rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false });
const guestScoreLimit = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false });

function mailTransport() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
    auth: {
      user: process.env.SMTP_USER,
      pass: (process.env.SMTP_PASS || '').replace(/\s+/g, '')
    }
  });
}

function clearAuthCookie(res) {
  return res.clearCookie('pp_token', { httpOnly: true, sameSite: 'lax', secure: COOKIE_SECURE, path: '/' });
}

function revokeCurrentSession(req) {
  const token = req.cookies?.pp_token;
  if (!token) return;
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const current = db.prepare('SELECT session_version FROM users WHERE id=?').get(payload.sub);
    if (current && Number(payload.sv || 0) === Number(current.session_version || 0)) {
      db.prepare('UPDATE users SET session_version=session_version+1 WHERE id=?').run(payload.sub);
    }
  } catch {
    // Expired or invalid tokens are still cleared from the browser on logout.
  }
}

function setCookie(res, user) {
  const sessionVersion = Number(user.session_version) || 0;
  const token = jwt.sign({ sub: user.id, sv: sessionVersion }, process.env.JWT_SECRET, { expiresIn: '7d' });
  res.cookie('pp_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: COOKIE_SECURE,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/'
  });
}

function requireAuth(req, res, next) {
  try {
    const token = req.cookies.pp_token;
    if (!token) return res.status(401).json({ error: 'Sign in required.' });
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = db.prepare('SELECT id,name,username,email,class_level,created_at,session_version FROM users WHERE id=?').get(payload.sub);
    if (!user || Number(payload.sv || 0) !== Number(user.session_version || 0)) {
      return res.status(401).json({ error: 'Session expired. Please sign in again.' });
    }
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }
}

function validateAnswers(value, questionSet = questionBank.questions) {
  if (!plainObject(value) || Object.keys(value).length > questionSet.length) return false;
  return Object.entries(value).every(([id, answer]) => {
    const question = questionById.get(id);
    return questionSet.includes(question) && Number.isInteger(answer) && answer >= 0 && answer < question.options.length;
  });
}

function validateSequentialAnswers(previous, next, questionSet, currentQuestionId) {
  const previousIds = Object.keys(previous);
  if (previousIds.some(id => !Object.hasOwn(next, id) || next[id] !== previous[id])) return false;
  const added = Object.keys(next).filter(id => !Object.hasOwn(previous, id));
  // Resumed attempts use their stored question order. Only their next unanswered
  // question may be added; repeating the exact same save remains safe to retry.
  const expected = questionSet.find(question => !Object.hasOwn(previous, question.id));
  return added.length === 0 || (added.length === 1 && added[0] === currentQuestionId && expected?.id === added[0]);
}

function validateScores(value) {
  return plainObject(value) && Object.keys(value).length <= 30 && Object.values(value).every(score => score === null || (Number.isFinite(score) && score >= 0 && score <= 100));
}

function validateResult(value, questionSet = questionBank.questions) {
  if (!plainObject(value)) return false;
  let serialized;
  try { serialized = JSON.stringify(value); } catch { return false; }
  if (Buffer.byteLength(serialized, 'utf8') > 16000) return false;
  if (!plainObject(value.profile) || Object.keys(value.profile).length > 30) return false;
  if (!Object.values(value.profile).every(score => score === null || (Number.isFinite(score) && score >= 0 && score <= 100))) return false;
  if (!Array.isArray(value.topCareers) || value.topCareers.length > 5) return false;
  if (!value.topCareers.every((career, index) => plainObject(career) && typeof career.id === 'string' && career.id.length <= 80 && typeof career.title === 'string' && career.title.length <= 100 && typeof career.field === 'string' && career.field.length <= 100 && typeof career.why === 'string' && career.why.length <= 500 && career.rank === index + 1 && typeof career.match === 'string' && career.match.length <= 40)) return false;
  if (!Array.isArray(value.topFields) || value.topFields.length > 3 || !value.topFields.every(field => typeof field === 'string' && field.length <= 100)) return false;
  if (!plainObject(value.knowledge) || Object.keys(value.knowledge).some(skill => !knowledgeSkills.has(skill))) return false;
  if (!Object.values(value.knowledge).every(item => plainObject(item) && Number.isInteger(item.correct) && Number.isInteger(item.total) && item.correct >= 0 && item.total >= item.correct && (item.accuracy === null || (Number.isFinite(item.accuracy) && item.accuracy >= 0 && item.accuracy <= 100)))) return false;
  if (value.answerChecks !== undefined) {
    if (!Array.isArray(value.answerChecks) || value.answerChecks.length > questionSet.length) return false;
    const seen = new Set();
    for (const check of value.answerChecks) {
      if (!plainObject(check) || typeof check.id !== 'string' || seen.has(check.id)) return false;
      const question = questionById.get(check.id);
      const expected = Number.isInteger(question?.correctIndex) ? question.correctIndex : question?.answer;
      if (!questionSet.includes(question) || question.format !== 'single_choice' || check.skill !== question.skill || !knowledgeSkills.has(check.skill)) return false;
      if (!Number.isInteger(check.answer) || check.answer < 0 || check.answer >= question.options.length || !Number.isInteger(check.expected) || check.expected !== expected) return false;
      if (typeof check.correct !== 'boolean' || check.correct !== (check.answer === check.expected)) return false;
      seen.add(check.id);
    }
  }
  if (!plainObject(value.counts) || !Number.isInteger(value.counts.answered) || !Number.isInteger(value.counts.total) || value.counts.answered < 0 || value.counts.answered > questionSet.length || value.counts.total !== questionSet.length) return false;
  return typeof value.disclaimer === 'string' && value.disclaimer.length <= 500;
}

function jsonRow(row) {
  const questionSet = questionsForAttempt(row);
  const answers = JSON.parse(row.answers_json || '{}');
  return {
    ...row,
    answers,
    scores: JSON.parse(row.scores_json || '{}'),
    result: row.result_json ? JSON.parse(row.result_json) : null,
    counts: {
      answered: Object.keys(answers).filter(id => questionSet.some(question => question.id === id)).length,
      total: questionSet.length
    }
  };
}

app.post('/api/auth/register', registerLimit, async (req, res) => {
  const { name, email, username, password, classLevel, consent, ageGroup, parentConsentCode, usernameEmailConsent } = req.body || {};
  if (typeof name !== 'string' || name.trim().length < 1 || name.trim().length > 100 || !emailOk(email) || typeof username !== 'string' || !/^[a-zA-Z0-9_.-]{3,30}$/.test(username) || !validPassword(password) || !levels.has(classLevel) || consent !== true || !['18_or_over', 'under18'].includes(ageGroup)) {
    return res.status(400).json({ error: 'Enter a name, valid email, username (3–30 letters/numbers/._-), password (8–72 bytes), class level, age group, and privacy acknowledgement.' });
  }
  let consentRow = null;
  if (ageGroup === 'under18') {
    if (typeof parentConsentCode !== 'string' || !/^[A-Za-z0-9_-]{12,32}$/.test(parentConsentCode)) return res.status(400).json({ error: 'A parent or guardian must complete the consent step first.' });
    consentRow = db.prepare(`SELECT id FROM parental_consents WHERE grant_code_hash=? AND confirmed_at IS NOT NULL AND consumed_at IS NULL AND grant_expires_at>CURRENT_TIMESTAMP`).get(hashToken(parentConsentCode));
    if (!consentRow) return res.status(400).json({ error: 'The parent consent code is invalid or expired. Ask your parent or guardian for a new one.' });
  }

  try {
    const passwordHash = await bcrypt.hash(password, 12);
    const create = db.transaction(() => {
      if (consentRow) {
        const current = db.prepare(`SELECT id FROM parental_consents WHERE id=? AND consumed_at IS NULL AND grant_expires_at>CURRENT_TIMESTAMP`).get(consentRow.id);
        if (!current) throw new Error('PARENT_CONSENT_EXPIRED');
      }
      const result = db.prepare('INSERT INTO users(name,username,email,password_hash,class_level,report_email_consent,session_version,parental_consent_at,privacy_consent_at) VALUES(?,?,?,?,?,0,0,?,?)')
        .run(name.trim(), username.trim(), email.toLowerCase(), passwordHash, classLevel, consentRow ? new Date().toISOString() : null, new Date().toISOString());
      if (consentRow) db.prepare('UPDATE parental_consents SET consumed_at=CURRENT_TIMESTAMP,user_id=?,parent_email=NULL,grant_code_hash=NULL,token_hash=NULL WHERE id=?')
        .run(result.lastInsertRowid, consentRow.id);
      return db.prepare('SELECT id,name,username,email,class_level,created_at,session_version FROM users WHERE id=?').get(result.lastInsertRowid);
    });
    const user = create();
    revokeCurrentSession(req);
    setCookie(res, user);
    let usernameEmailSent = false;
    if (usernameEmailConsent === true && process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
      try {
        await mailTransport().sendMail({
          from: process.env.MAIL_FROM || process.env.SMTP_USER,
          to: user.email,
          subject: 'Your PathPrism username',
          text: `Your PathPrism username is: ${user.username}\n\nFor your security, your password is never sent by email. Use Forgot password if you need to reset it.`
        });
        usernameEmailSent = true;
      } catch (error) { console.error('Username email failed:', error.code || error.message); }
    }
    res.status(201).json({ user, usernameEmailSent });
  } catch (error) {
    if (String(error.code).includes('SQLITE_CONSTRAINT_UNIQUE')) return res.status(409).json({ error: 'That email or username is already in use.' });
    if (error.message === 'PARENT_CONSENT_EXPIRED') return res.status(409).json({ error: 'That parent consent code was already used or expired.' });
    res.status(500).json({ error: 'Could not create account.' });
  }
});

app.post('/api/auth/login', loginLimit, async (req, res) => {
  // A login attempt is an account switch: revoke any prior browser session first.
  revokeCurrentSession(req);
  const { username, password } = req.body || {};
  if (typeof username !== 'string' || typeof password !== 'string' || Buffer.byteLength(password, 'utf8') > 72) {
    clearAuthCookie(res);
    return res.status(400).json({ error: 'Enter your username and password.' });
  }
  const row = db.prepare('SELECT * FROM users WHERE username=? COLLATE NOCASE').get(username.trim());
  if (!(await verifyLoginPassword(row, password, bcrypt))) {
    clearAuthCookie(res);
    return res.status(401).json({ error: 'Username or password is incorrect.' });
  }
  setCookie(res, row);
  res.json({ user: { id: row.id, name: row.name, username: row.username, email: row.email, class_level: row.class_level, created_at: row.created_at } });
});

app.post('/api/auth/forgot-password', resetLimit, async (req, res) => {
  const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  if (!SMTP_CONFIGURED) return res.status(202).json({ message: 'If the username is registered and email is configured, reset instructions can be sent. Check the mail setup if no message arrives.' });
  if (!requireReachableEmailUrl(res)) return;
  try {
    if (username) {
      const row = db.prepare('SELECT id,email FROM users WHERE username=? COLLATE NOCASE').get(username);
      if (row) {
        const token = crypto.randomBytes(32).toString('hex');
        const tokenHash = hashToken(token);
        const insert = db.transaction(() => {
          db.prepare(`UPDATE password_resets SET used_at=CURRENT_TIMESTAMP WHERE user_id=? AND used_at IS NULL`).run(row.id);
          db.prepare(`INSERT INTO password_resets(user_id,token_hash,expires_at) VALUES(?,?,datetime('now','+30 minutes'))`).run(row.id, tokenHash);
        });
        insert();
        const email = {
          from: process.env.MAIL_FROM || process.env.SMTP_USER,
          to: row.email,
          subject: 'Reset your PathPrism password',
          text: `Use this one-time link within 30 minutes to set a new password: ${APP_URL}/reset-password.html?token=${token}\nIf you did not request this, ignore the email.`
        };
        Promise.resolve().then(() => mailTransport().sendMail(email)).catch(error => {
          console.error('Password reset email failed:', error.code || error.message);
        });
      }
    }
  } catch (error) { console.error('Password reset request failed:', error.code || error.message); }
  res.status(202).json({ message: 'If the username is registered, reset instructions can be sent to its account address. Check the mail setup if no message arrives.' });
});

app.post('/api/auth/reset-password', resetLimit, (req, res) => {
  const { token, password, passwordConfirm } = req.body || {};
  if (typeof token !== 'string' || token.length > 128 || !validPassword(password) || password !== passwordConfirm) {
    return res.status(400).json({ error: 'Enter a valid reset link and matching passwords of at least 8 characters.' });
  }
  const tokenHash = hashToken(token);
  const reset = db.prepare(`SELECT id,user_id FROM password_resets WHERE token_hash=? AND used_at IS NULL AND expires_at>CURRENT_TIMESTAMP`).get(tokenHash);
  if (!reset) return res.status(400).json({ error: 'Reset link is invalid or expired. Request a new link.' });
  try {
    const passwordHash = bcrypt.hashSync(password, 12);
    const commit = db.transaction(() => {
      const current = db.prepare(`SELECT id FROM password_resets WHERE id=? AND used_at IS NULL AND expires_at>CURRENT_TIMESTAMP`).get(reset.id);
      if (!current) throw new Error('RESET_USED');
      db.prepare('UPDATE users SET password_hash=?,session_version=session_version+1 WHERE id=?').run(passwordHash, reset.user_id);
      db.prepare('UPDATE password_resets SET used_at=CURRENT_TIMESTAMP WHERE user_id=? AND used_at IS NULL').run(reset.user_id);
    });
    commit();
    res.json({ ok: true });
  } catch (error) {
    if (error.message === 'RESET_USED') return res.status(400).json({ error: 'Reset link is invalid or expired. Request a new link.' });
    res.status(500).json({ error: 'Could not reset the password.' });
  }
});

app.post('/api/parental-consent/request', parentRequestLimit, async (req, res) => {
  const parentEmail = req.body?.parentEmail;
  if (!emailOk(parentEmail)) return res.status(400).json({ error: 'Enter a valid parent or guardian email address.' });
  if (!SMTP_CONFIGURED) return res.status(503).json({ error: 'Parent consent email is not configured.' });
  if (!requireReachableEmailUrl(res)) return;
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  try {
    db.prepare(`INSERT INTO parental_consents(parent_email,token_hash,expires_at) VALUES(?,?,datetime('now','+24 hours'))`).run(parentEmail.toLowerCase(), tokenHash);
    const url = `${APP_URL}/parent-consent.html?token=${encodeURIComponent(token)}`;
    await mailTransport().sendMail({
      from: process.env.MAIL_FROM || process.env.SMTP_USER,
      to: parentEmail,
      subject: 'Review a PathPrism parental consent request',
      text: `A student would like to create a PathPrism account for career exploration. No student name, account email, or assessment answers have been collected yet. If you are their parent or legal guardian, review the privacy notice and confirm here: ${url}\n\nThis email-link step confirms access to this mailbox and a declaration; it does not independently verify identity or relationship.`
    });
    res.json({ sent: true, message: 'Request sent. A parent or guardian must open the email and confirm before account details are collected.' });
  } catch (error) {
    console.error('Parental consent email failed:', error.code || error.message);
    res.status(502).json({ error: 'Could not send the consent email. Check the mail connection and try again.' });
  }
});

app.post('/api/parental-consent/confirm', parentCodeLimit, (req, res) => {
  const token = req.body?.token;
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/i.test(token) || req.body?.guardianDeclaration !== true) {
    return res.status(400).json({ error: 'Open the valid consent link and confirm that you are the student’s parent or legal guardian.' });
  }
  const tokenHash = hashToken(token);
  const row = db.prepare(`SELECT id FROM parental_consents WHERE token_hash=? AND confirmed_at IS NULL AND expires_at>CURRENT_TIMESTAMP`).get(tokenHash);
  if (!row) return res.status(400).json({ error: 'This consent link is invalid, expired, or already used.' });
  const grantCode = crypto.randomBytes(9).toString('base64url');
  db.prepare(`UPDATE parental_consents SET confirmed_at=CURRENT_TIMESTAMP,grant_code_hash=?,grant_expires_at=datetime('now','+24 hours'),token_hash=NULL WHERE id=? AND confirmed_at IS NULL`).run(hashToken(grantCode), row.id);
  res.json({ ok: true, grantCode, message: 'Share this one-time code with the student. It expires in 24 hours.' });
});

app.post('/api/parental-consent/verify', parentCodeLimit, (req, res) => {
  const code = req.body?.code;
  if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{12,32}$/.test(code)) return res.status(400).json({ error: 'Enter the code from the parent or guardian.' });
  const row = db.prepare(`SELECT id FROM parental_consents WHERE grant_code_hash=? AND confirmed_at IS NOT NULL AND consumed_at IS NULL AND grant_expires_at>CURRENT_TIMESTAMP`).get(hashToken(code));
  if (!row) return res.status(400).json({ error: 'That consent code is invalid, expired, or already used.' });
  res.json({ valid: true });
});

app.post('/api/auth/logout', (req, res) => { revokeCurrentSession(req); clearAuthCookie(res); return res.json({ ok: true }); });
app.get('/api/me', requireAuth, (req, res) => res.json({ user: req.user }));
app.get('/api/me/export', requireAuth, (req, res) => {
  const user = db.prepare('SELECT id,name,username,email,class_level,created_at,report_email_consent,parental_consent_at,privacy_consent_at FROM users WHERE id=?').get(req.user.id);
  const tests = db.prepare('SELECT * FROM test_attempts WHERE user_id=? ORDER BY updated_at DESC').all(req.user.id).map(jsonRow);
  const savedCareers = db.prepare('SELECT career_id,created_at FROM saved_careers WHERE user_id=? ORDER BY created_at DESC').all(req.user.id);
  res.setHeader('Content-Disposition', 'attachment; filename="pathprism-data-export.json"');
  res.json({ exportedAt: new Date().toISOString(), user, savedCareers, tests });
});
app.delete('/api/me', requireAuth, async (req, res) => {
  const password = req.body?.password;
  const row = db.prepare('SELECT password_hash FROM users WHERE id=?').get(req.user.id);
  if (typeof password !== 'string' || !row || !(await bcrypt.compare(password, row.password_hash))) return res.status(401).json({ error: 'Password confirmation failed.' });
  db.prepare('DELETE FROM users WHERE id=?').run(req.user.id);
  res.clearCookie('pp_token', { httpOnly: true, sameSite: 'lax', secure: COOKIE_SECURE, path: '/' }).json({ ok: true });
});

app.post('/api/tests', requireAuth, (req, res) => {
  const version = req.body?.questionBankVersion;
  const acceptedVersions = new Set([assessmentVersion]);
  if (version !== undefined && (typeof version !== 'string' || !acceptedVersions.has(version))) return res.status(400).json({ error: 'Unsupported assessment version. Reload the page and try again.' });
  const result = db.prepare('INSERT INTO test_attempts(user_id,question_bank_version) VALUES(?,?)').run(req.user.id, version || assessmentVersion);
  res.status(201).json({ test: jsonRow(db.prepare('SELECT * FROM test_attempts WHERE id=?').get(result.lastInsertRowid)) });
});

app.post('/api/tests/:id/start', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  let row = db.prepare('SELECT * FROM test_attempts WHERE id=? AND user_id=?').get(id, req.user.id);
  if (!row) return res.status(404).json({ error: 'Test not found.' });
  if (row.status !== 'in_progress') return res.status(409).json({ error: 'This assessment has already been submitted.' });
  if (!row.started_at) {
    const minutes = row.question_bank_version === assessmentVersion ? siteConfig.assessmentDurationMinutes : 90;
    db.prepare("UPDATE test_attempts SET started_at=CURRENT_TIMESTAMP,expires_at=datetime('now',?),updated_at=CURRENT_TIMESTAMP WHERE id=? AND user_id=? AND started_at IS NULL").run(`+${minutes} minutes`, id, req.user.id);
    row = db.prepare('SELECT * FROM test_attempts WHERE id=? AND user_id=?').get(id, req.user.id);
  }
  const remaining = db.prepare("SELECT MAX(0,CAST(strftime('%s',expires_at)-strftime('%s','now') AS INTEGER)) AS seconds FROM test_attempts WHERE id=?").get(id).seconds;
  res.json({ startedAt: row.started_at, expiresAt: row.expires_at, remainingSeconds: remaining });
});

app.post('/api/guest/score', guestScoreLimit, (req, res) => {
  const answers = req.body?.answers;
  if (!validateAnswers(answers, assessmentQuestions) || Object.keys(answers).length !== assessmentQuestions.length) {
    return res.status(400).json({ error: 'Submit one valid answer for every assessment question.' });
  }
  const result = PathPrismScoring.score(assessmentQuestions, answers, { ...questionBank, careers: careerBank.careers });
  // Guests get their result, but do not receive an answer-key map from the API.
  delete result.answerChecks;
  return res.json({ result });
});

app.patch('/api/tests/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT * FROM test_attempts WHERE id=? AND user_id=?').get(id, req.user.id);
  if (!row) return res.status(404).json({ error: 'Test not found.' });
  if (row.status === 'completed') return res.status(409).json({ error: 'Completed tests cannot be changed.' });
  const body = req.body || {};
  const questionSet = questionsForAttempt(row);
  const expired = row.expires_at && Date.parse(`${row.expires_at.replace(' ', 'T')}Z`) <= Date.now();
  if (expired && body.answers !== undefined) {
    const savedAnswers = JSON.parse(row.answers_json || '{}');
    const sameAnswers = Object.keys(body.answers || {}).length === Object.keys(savedAnswers).length && Object.entries(savedAnswers).every(([key, value]) => body.answers[key] === value);
    if (!sameAnswers) return res.status(409).json({ error: 'Time is up. Your last saved answers will be submitted.' });
  }
  for (const key of ['answers', 'scores', 'result']) {
    if (body[key] === undefined) continue;
    const valid = key === 'answers' ? validateAnswers(body[key], questionSet) : key === 'scores' ? validateScores(body[key]) : validateResult(body[key], questionSet);
    if (!valid) return res.status(400).json({ error: `Invalid ${key} object.` });
  }
  if (body.status !== undefined && !['in_progress', 'completed'].includes(body.status)) return res.status(400).json({ error: 'Invalid status.' });
  const answers = body.answers ?? JSON.parse(row.answers_json);
  const scores = body.scores ?? JSON.parse(row.scores_json);
  const completed = body.status === 'completed';
  if (row.question_bank_version === assessmentVersion && body.answers !== undefined && !validateSequentialAnswers(JSON.parse(row.answers_json || '{}'), body.answers, questionSet, body.currentQuestionId)) return res.status(409).json({ error: 'This is a one-way assessment. Save one new answer at a time; previous answers cannot be changed.' });
  if (completed && row.question_bank_version === assessmentVersion && !expired && Object.keys(answers).length !== questionSet.length) return res.status(400).json({ error: 'Answer all questions before submitting the assessment.' });
  if (completed && body.result !== undefined && !validateResult(body.result, questionSet)) return res.status(400).json({ error: 'Invalid result object.' });
  const result = completed
    ? PathPrismScoring.score(questionSet, answers, { ...questionBank, careers: careerBank.careers })
    : (body.result ?? (row.result_json ? JSON.parse(row.result_json) : null));
  const savedScores = completed ? result.profile : scores;
  db.prepare(`UPDATE test_attempts SET answers_json=?,scores_json=?,result_json=?,status=?,updated_at=CURRENT_TIMESTAMP,completed_at=CASE WHEN ? THEN CURRENT_TIMESTAMP ELSE completed_at END WHERE id=? AND user_id=?`)
    .run(JSON.stringify(answers), JSON.stringify(savedScores), result ? JSON.stringify(result) : null, completed ? 'completed' : 'in_progress', completed ? 1 : 0, id, req.user.id);
  res.json({ test: jsonRow(db.prepare('SELECT * FROM test_attempts WHERE id=?').get(id)) });
});

app.get('/api/tests', requireAuth, (req, res) => res.json({ tests: db.prepare('SELECT * FROM test_attempts WHERE user_id=? ORDER BY updated_at DESC').all(req.user.id).map(jsonRow) }));
app.get('/api/tests/:id', requireAuth, (req, res) => {
  const row = db.prepare('SELECT * FROM test_attempts WHERE id=? AND user_id=?').get(Number(req.params.id), req.user.id);
  if (!row) return res.status(404).json({ error: 'Test not found.' });
  const test = jsonRow(row);
  if (row.status === 'completed' && test.result && !Array.isArray(test.result.answerChecks)) {
    test.result.answerChecks = PathPrismScoring.score(questionsForAttempt(row), test.answers, { ...questionBank, careers: careerBank.careers }).answerChecks;
  }
  return res.json({ test });
});
app.delete('/api/tests/:id', requireAuth, (req, res) => {
  const result = db.prepare('DELETE FROM test_attempts WHERE id=? AND user_id=?').run(Number(req.params.id), req.user.id);
  return result.changes ? res.json({ ok: true }) : res.status(404).json({ error: 'Test not found.' });
});

app.post('/api/tests/:id/email-report', requireAuth, async (req, res) => {
  if (req.body?.reportConsent !== true) return res.status(403).json({ error: 'Choose the optional email consent before sending this report.' });
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) return res.status(503).json({ error: 'Report email is not configured.' });
  try {
    const row = db.prepare(`SELECT * FROM test_attempts WHERE id=? AND user_id=? AND status='completed'`).get(Number(req.params.id), req.user.id);
    if (!row) return res.status(404).json({ error: 'Completed report not found.' });
    const user = db.prepare('SELECT email,report_email_consent FROM users WHERE id=?').get(req.user.id);
    const report = JSON.parse(row.result_json || '{}');
    const answers = JSON.parse(row.answers_json || '{}');
    const pdf = makePdf(report, answers, questionsForAttempt(row));
    await mailTransport().sendMail({
      from: process.env.MAIL_FROM || process.env.SMTP_USER,
      to: user.email,
      subject: 'Your PathPrism career discovery report',
      text: 'Your requested career discovery report is attached as a PDF. It includes your ranked career matches, interest reflections, and correct/total knowledge checks by skill. Your password is never included. Discuss your choices with a school counsellor and verify requirements officially.',
      attachments: [{ filename: 'PathPrism-Career-Report.pdf', content: pdf, contentType: 'application/pdf' }]
    });
    db.prepare('UPDATE users SET report_email_consent=1 WHERE id=?').run(req.user.id);
    res.json({ accepted: true, message: 'The mail provider accepted the report email request. Delivery is not confirmed; check the account inbox and spam folder.' });
  } catch (error) {
    console.error('Report email failed:', error.code || 'ERROR', error.message);
    const timedOut = ['ESOCKET', 'ETIMEDOUT', 'ECONNECTION'].includes(error.code);
    res.status(502).json({ error: timedOut ? 'Could not connect to the mail provider. The result is saved; retry later or save the PDF locally.' : 'Could not send the report email. The result is saved; retry later or save the PDF locally.' });
  }
});

app.get('/api/saved-careers', requireAuth, (req, res) => res.json({ careers: db.prepare('SELECT career_id,created_at FROM saved_careers WHERE user_id=? ORDER BY created_at DESC').all(req.user.id) }));
app.post('/api/saved-careers', requireAuth, (req, res) => {
  const id = req.body?.careerId;
  if (typeof id !== 'string' || !/^[a-z0-9_-]{1,80}$/i.test(id)) return res.status(400).json({ error: 'Invalid career id.' });
  db.prepare('INSERT OR IGNORE INTO saved_careers(user_id,career_id) VALUES(?,?)').run(req.user.id, id);
  res.status(201).json({ ok: true, careerId: id });
});
app.delete('/api/saved-careers/:careerId', requireAuth, (req, res) => {
  db.prepare('DELETE FROM saved_careers WHERE user_id=? AND career_id=?').run(req.user.id, req.params.careerId);
  res.json({ ok: true });
});

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.get(['/', '/index.html'], (req, res, next) => {
  fs.readFile(path.join(__dirname, 'public', 'index.html'), 'utf8', (error, html) => {
    if (error) return next(error);
    const origin = APP_URL.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
    res.type('html').send(html.replaceAll('__PATHPRISM_ORIGIN__', origin));
  });
});
app.get('/pathprism-hero-preview.html', (req, res) => res.redirect(301, '/'));
app.get('/site-config.js', (req, res) => {
  const config = JSON.stringify(siteConfig).replace(/</g, '\\u003c');
  res.type('application/javascript').send(`
    window.PathPrismConfig=Object.freeze(${config});
    document.querySelectorAll('[data-site-config]').forEach((node) => {
      const key=node.dataset.siteConfig;
      const value=window.PathPrismConfig[key];
      if (key==='durationLabel') node.textContent=window.PathPrismConfig.assessmentDurationMinutes+'-minute';
      else if (key==='durationClock') node.textContent=String(window.PathPrismConfig.assessmentDurationMinutes).padStart(2,'0')+':00';
      else if (value!==undefined) node.textContent=String(value);
    });
  `);
});
app.use(express.static(path.join(__dirname, 'public'), { etag: true, lastModified: true, fallthrough: true, index: 'index.html' }));
app.use((req, res) => res.status(404).json({ error: 'Not found.' }));
app.use((error, req, res, next) => {
  console.error('Unhandled server error:', error.message);
  if (res.headersSent) return next(error);
  res.status(500).json({ error: 'Unexpected server error.' });
});

cleanupExpiredTokens();
const cleanupTimer = setInterval(cleanupExpiredTokens, 60 * 60 * 1000);
cleanupTimer.unref();
const HOST = process.env.HOST || '0.0.0.0';
const server = app.listen(PORT, HOST, () => console.log(`PathPrism API listening at ${APP_URL} (${HOST}:${PORT})`));
server.on('error', error => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. PathPrism may already be running at ${APP_URL}; reuse that server or stop it before starting another copy.`);
    process.exitCode = 1;
    return;
  }
  console.error('Could not start PathPrism:', error.message);
  process.exitCode = 1;
});
