const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

const configuredPath = process.env.DB_PATH || path.join(__dirname, 'pathprism.sqlite');
const databasePath = configuredPath === ':memory:' ? configuredPath : path.resolve(configuredPath);
if (databasePath !== ':memory:') fs.mkdirSync(path.dirname(databasePath), { recursive: true });

const db = new Database(databasePath);
db.pragma('foreign_keys = ON');
if (databasePath !== ':memory:') db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    class_level TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    username TEXT,
    report_email_consent INTEGER NOT NULL DEFAULT 0,
    session_version INTEGER NOT NULL DEFAULT 0,
    parental_consent_at TEXT,
    privacy_consent_at TEXT
  );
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
    completed_at TEXT,
    started_at TEXT,
    expires_at TEXT
  );
  CREATE TABLE IF NOT EXISTS saved_careers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    career_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, career_id)
  );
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
`);

// Older installations may already have tables without newer columns.
function addMissingColumns(table, columns) {
  const existing = new Set(db.prepare(`PRAGMA table_info(${table})`).all().map(row => row.name));
  for (const [name, definition] of Object.entries(columns)) {
    if (!existing.has(name)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
  }
}

addMissingColumns('users', {
  username: 'TEXT',
  report_email_consent: 'INTEGER NOT NULL DEFAULT 0',
  session_version: 'INTEGER NOT NULL DEFAULT 0',
  parental_consent_at: 'TEXT',
  privacy_consent_at: 'TEXT'
});
addMissingColumns('test_attempts', {
  question_bank_version: "TEXT NOT NULL DEFAULT 'v1'",
  started_at: 'TEXT',
  expires_at: 'TEXT'
});

db.exec(`
  CREATE UNIQUE INDEX IF NOT EXISTS users_username_unique ON users(username);
  CREATE INDEX IF NOT EXISTS attempts_user_updated ON test_attempts(user_id, updated_at DESC);
  CREATE INDEX IF NOT EXISTS parental_consent_expiry ON parental_consents(expires_at, grant_expires_at);
`);

module.exports = db;
