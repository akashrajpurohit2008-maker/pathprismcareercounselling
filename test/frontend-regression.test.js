'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const css = fs.readFileSync(path.join(root, 'public/css/cinematic.css'), 'utf8');
const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const motion = fs.readFileSync(path.join(root, 'public/js/site-motion.js'), 'utf8');

test('Summit background media never creates an Atlas hero spacer', () => {
  assert.match(html, /<html lang="en" data-type="software" data-template="atlas">/);
  assert.match(css, /\.summit-video,\s*\.summit-vignette\s*\{\s*display:\s*none;/);
  assert.match(css, /html\[data-template="summit"\]\s*\.summit-video\s*\{\s*display:\s*block;/);
  assert.match(css, /html\[data-template="summit"\]\s*\.summit-vignette\s*\{\s*display:\s*block;/);
  assert.match(html, /<video[^>]*width="1280"[^>]*height="720"/);
});

test('pathway accent lines remain independent and track scroll, pointer, and keyboard focus', () => {
  assert.match(css, /\.path-card:hover::before,\s*\.path-card:focus-within::before,\s*\.path-card\.is-path-active::before/);
  assert.match(motion, /list\.addEventListener\("pointerover"/);
  assert.match(motion, /list\.addEventListener\("focusin"/);
  assert.match(motion, /addEventListener\("scroll", schedulePathwaySync, \{ passive: true \}\)/);
  assert.match(motion, /prefers-reduced-motion/);
});

test('pathway decorative overlay never blocks links and each pathway card links to its roadmap section', () => {
  assert.match(css, /\.pathways::before\s*\{[^}]*pointer-events:\s*none/);
  assert.match(css, /\.pathways\s*>\s*\.wrap\s*\{\s*position:\s*relative;\s*z-index:\s*2;\s*\}/);
  for (const section of ['science-tech', 'commerce-finance', 'army-civil', 'medical-healthcare']) {
    assert.match(html, new RegExp(`href="/roadmaps\\.html\\?section=${section}"`));
  }
});

test('dashboard start and resume query params open the assessment guide without logging out', () => {
  const appJs = fs.readFileSync(path.join(root, 'public/js/app.js'), 'utf8');
  assert.match(appJs, /function showGuide\(\)\{savedAnswers=\{\.\.\.answers\};timeExpired=false;dialog\.hidden=false;/);
  assert.doesNotMatch(appJs, /if\(query\.has\('resume'\)\|\|query\.has\('login'\)\)\{beginAccountSwitch/);
  assert.match(appJs, /else if\(query\.has\('start'\)\|\|query\.has\('resume'\)\)/);
});
