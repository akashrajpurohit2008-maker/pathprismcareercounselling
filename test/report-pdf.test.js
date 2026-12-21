'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { makePdf } = require('../lib/report-pdf');

test('report PDFs keep WinAnsi accents and typographic punctuation', () => {
  const pdf = makePdf({
    profile: {}, knowledge: {}, topCareers: [{
      rank: 1, title: 'École — designer', field: 'Arts & design', why: 'A student’s creative interests may fit.', courses: [], eligibility: 'Verify officially.'
    }]
  }, {}, []);
  const source = pdf.toString('latin1');
  assert.match(source, /^%PDF-1\.4/);
  assert.match(source, /\/Encoding \/WinAnsiEncoding/);
  assert.ok(source.includes('C9636F6C6520972064657369676E6572'), 'accented title and em dash should be retained as WinAnsi bytes');
  assert.ok(source.includes('73747564656E749273206372656174697665'), 'curly apostrophe should be retained as WinAnsi byte');
});

test('unsupported PDF glyphs become visible Unicode code point markers instead of disappearing', () => {
  const pdf = makePdf({ profile: {}, knowledge: {}, topCareers: [{ rank: 1, title: 'Engineer 🚀', field: 'STEM', why: 'Explore this option.', courses: [] }] }, {}, []);
  const source = pdf.toString('latin1');
  assert.ok(source.includes('456E67696E656572205B552B31463638305D'));
});

test('Indian rupee amounts remain readable with a clear INR fallback', () => {
  const pdf = makePdf({ profile: {}, knowledge: {}, topCareers: [{ rank: 1, title: 'Budget', field: 'Finance', why: 'A ₹40 cost example.', courses: [] }] }, {}, []);
  assert.ok(pdf.toString('latin1').includes('4120494E5220343020636F7374206578616D706C65'));
});

test('report PDFs include v4 correctIndex knowledge answer checks', () => {
  const pdf = makePdf(
    { profile: {}, knowledge: { numerical: { correct: 1, total: 1, accuracy: 100 } }, topCareers: [] },
    { q16: 1 },
    [{ id: 'q16', format: 'single_choice', skill: 'numerical', text: 'Price check', options: ['760', '800'], correctIndex: 1 }]
  );
  const source = pdf.toString('latin1');
  assert.ok(source.includes('71313620434F5252454354'), 'q16 CORRECT should be encoded in PDF');
});

