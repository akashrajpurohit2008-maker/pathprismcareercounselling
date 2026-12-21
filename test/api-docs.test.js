'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const serverSource = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');

test('README API section lists every current API route and no removed API route', () => {
  const apiStart = readme.indexOf('## API');
  const apiSection = apiStart < 0 ? '' : readme.slice(apiStart).split('\n## ')[0];
  const actual = [...serverSource.matchAll(/app\.(?:get|post|patch|delete)\('([^']+)'/g)]
    .map(match => match[1]).filter(route => route.startsWith('/api/')).sort();
  const documented = [...apiSection.matchAll(/\/api\/[a-zA-Z0-9/:_-]+/g)].map(match => match[0]).sort();
  assert.deepEqual([...new Set(documented)], [...new Set(actual)]);
  assert.match(readme, /TRUST_PROXY/);
  assert.match(readme, /^## Deployment and persistence$/m);
});
