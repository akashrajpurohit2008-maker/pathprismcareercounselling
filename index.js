'use strict';

const Database = require('better-sqlite3');
const path = require('node:path');
const fs = require('node:fs');
const file = process.env.DB_PATH || './db/pathprism.sqlite';
const dbPath = path.resolve(__dirname, '..', file);
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new Database(dbPath);
db.pragma('journal_mode=WAL');
db.pragma('foreign_keys=ON');
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    class_level TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);
const userColumns = new Set(db.prepare('PRAGMA table_info(users)').all().map(column => column.name));
if (!userColumns.has('username')) db.exec('ALTER TABLE users ADD COLUMN username TEXT');
if (!userColumns.has('report_email_consent')) db.exec('ALTER TABLE users ADD COLUMN report_email_consent INTEGER NOT NULL DEFAULT 0');
if (!userColumns.has('session_version')) db.exec('ALTER TABLE users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0');
if (!userColumns.has('parental_consent_at')) db.exec('ALTER TABLE users ADD COLUMN parental_consent_at TEXT');
if (!userColumns.has('privacy_consent_at')) db.exec('ALTER TABLE users ADD COLUMN privacy_consent_at TEXT');
db.exec(`
  UPDATE users SET username=lower(replace(name,' ',''))||id WHERE username IS NULL OR username='';
  CREATE UNIQUE INDEX IF NOT EXISTS users_username_unique ON users(username);
  CREATE TABLE IF NOT EXISTS password_resets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    used_at TEXT
  );
  CREATE TABLE IF NOT EXISTS parental_consents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    parent_email TEXT,
    token_hash TEXT UNIQUE,
    grant_code_hash TEXT UNIQUE,
    requested_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TEXT NOT NULL,
    confirmed_at TEXT,
    grant_expires_at TEXT,
    consumed_at TEXT,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL
  );
  CREATE INDEX IF NOT EXISTS parental_consent_expiry ON parental_consents(expires_at,grant_expires_at);
  CREATE TABLE IF NOT EXISTS test_attempts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    answers_json TEXT NOT NULL DEFAULT '{}',
    scores_json TEXT NOT NULL DEFAULT '{}',
    result_json TEXT,
    question_bank_version TEXT NOT NULL DEFAULT 'v1',
    status TEXT NOT NULL DEFAULT 'in_progress' CHECK(status IN ('in_progress','completed')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TEXT
  );
  CREATE INDEX IF NOT EXISTS attempts_user_updated ON test_attempts(user_id,updated_at DESC);
  CREATE TABLE IF NOT EXISTS saved_careers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    career_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id,career_id)
  );
`);
const attemptColumns = new Set(db.prepare('PRAGMA table_info(test_attempts)').all().map(column => column.name));
if (!attemptColumns.has('started_at')) db.exec('ALTER TABLE test_attempts ADD COLUMN started_at TEXT');
if (!attemptColumns.has('expires_at')) db.exec('ALTER TABLE test_attempts ADD COLUMN expires_at TEXT');
module.exports = db;
