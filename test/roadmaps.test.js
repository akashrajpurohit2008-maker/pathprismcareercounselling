'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const careers = require('../public/data/careers.json').careers;
const roadmaps = require('../public/data/roadmaps.json');

test('roadmaps.json defines all 4 required sections with colleges, packages, exams, timeline, and dos/donts', () => {
  const expectedIds = ['science-tech', 'army-civil', 'commerce-finance', 'medical-healthcare'];
  assert.deepEqual(roadmaps.sections.map(s => s.id), expectedIds);
  for (const section of roadmaps.sections) {
    assert.ok(Array.isArray(section.bestColleges) && section.bestColleges.length >= 4, `${section.id} has bestColleges`);
    for (const col of section.bestColleges) {
      assert.ok(col.name && col.avgPackage && col.location, `${section.id} college has name, avgPackage, location`);
    }
    assert.ok(Array.isArray(section.entranceExams) && section.entranceExams.length >= 4, `${section.id} has entranceExams`);
    assert.ok(Array.isArray(section.timeline) && section.timeline.length === 4, `${section.id} has 4-stage timeline`);
    assert.ok(Array.isArray(section.dos) && section.dos.length >= 3, `${section.id} has dos`);
    assert.ok(Array.isArray(section.donts) && section.donts.length >= 3, `${section.id} has donts`);
    assert.ok(section.counsellorInsights?.planB && section.counsellorInsights?.scholarships);
  }
});

test('every career in careers.json has a complete roadmap with core concepts, domains/subdomains, and dos/donts', () => {
  const sectionIds = new Set(roadmaps.sections.map(s => s.id));
  for (const career of careers) {
    const rm = roadmaps.careerRoadmaps[career.id];
    assert.ok(rm, `missing roadmap for ${career.id} (${career.title})`);
    assert.ok(sectionIds.has(rm.sectionId), `${career.id} has valid sectionId`);
    assert.ok(Array.isArray(rm.coreConcepts) && rm.coreConcepts.length >= 3, `${career.id} has coreConcepts`);
    assert.ok(Array.isArray(rm.domains) && rm.domains.length >= 2, `${career.id} has domains`);
    for (const dom of rm.domains) {
      assert.ok(dom.name && Array.isArray(dom.subdomains) && dom.subdomains.length >= 2, `${career.id} domain has subdomains`);
    }
    assert.ok(Array.isArray(rm.dos) && rm.dos.length >= 2, `${career.id} has dos`);
    assert.ok(Array.isArray(rm.donts) && rm.donts.length >= 2, `${career.id} has donts`);
    assert.ok(typeof rm.starterProject === 'string' && rm.starterProject.length > 10, `${career.id} has starterProject`);
  }
});

test('report.html and roadmaps.html load the interactive roadmap module and styles', () => {
  for (const file of ['public/report.html', 'public/roadmaps.html']) {
    const html = fs.readFileSync(path.join(root, file), 'utf8');
    assert.match(html, /\/css\/roadmaps\.css/);
    assert.match(html, /\/js\/roadmaps\.js/);
  }
  const roadmapsCss = fs.readFileSync(path.join(root, 'public/css/roadmaps.css'), 'utf8');
  assert.match(roadmapsCss, /\.roadmap-section\s*\{[^}]*--ink:\s*#10213f/);
});
