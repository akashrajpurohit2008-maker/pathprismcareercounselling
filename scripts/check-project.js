'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const sourceDirectories = ['data', 'db', 'lib', 'public', 'routes', 'scripts', 'test'];
const javascript = [path.join(root, 'server.js')];
const json = [path.join(root, 'package.json'), path.join(root, 'package-lock.json')];

function collect(directory) {
  if (!fs.existsSync(directory)) return;
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) collect(file);
    else if (entry.isFile() && file.endsWith('.js')) javascript.push(file);
    else if (entry.isFile() && file.endsWith('.json')) json.push(file);
  }
}

for (const directory of sourceDirectories) collect(path.join(root, directory));
const uniqueJavaScript = [...new Set(javascript)];
const uniqueJson = [...new Set(json)];

for (const file of uniqueJavaScript) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) {
    process.stderr.write(`${path.relative(root, file)}\n${result.stderr || result.stdout}`);
    process.exitCode = 1;
  }
}
if (process.exitCode) process.exit();

for (const file of uniqueJson) {
  try { JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (error) {
    console.error(`${path.relative(root, file)}: invalid JSON: ${error.message}`);
    process.exitCode = 1;
  }
}
if (process.exitCode) process.exit();
console.log(`Syntax OK: ${uniqueJavaScript.length} JavaScript files`);
console.log(`JSON OK: ${uniqueJson.length} JSON files`);
