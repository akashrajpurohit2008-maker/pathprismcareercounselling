'use strict';

const path = require('node:path');

function databasePersistenceWarning({ nodeEnv, dbPath, appDir }) {
  if (nodeEnv !== 'production') return null;
  const configuredPath = dbPath || './db/pathprism.sqlite';
  const resolvedPath = path.resolve(appDir, configuredPath);
  const relativePath = !path.isAbsolute(configuredPath);
  const relativeToApp = path.relative(path.resolve(appDir), resolvedPath);
  const insideApp = relativeToApp === '' || (!relativeToApp.startsWith(`..${path.sep}`) && relativeToApp !== '..' && !path.isAbsolute(relativeToApp));
  if (!relativePath && !insideApp) return null;
  return `WARNING: DB_PATH resolves to ${resolvedPath}. In production, SQLite must be stored on a persistent disk/volume outside the app directory or data can be lost on redeploy.`;
}

module.exports = { databasePersistenceWarning };
