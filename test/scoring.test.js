'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { score, answerKey } = require('../public/js/scoring');

const root = path.join(__dirname, '..');
const bank = require('../data/questions.json');
const siteConfig = JSON.parse(fs.readFileSync(path.join(root, 'public/data/site-config.json'), 'utf8'));
const careers = JSON.parse(fs.readFileSync(path.join(root, 'public/data/careers.json'), 'utf8')).careers;

test('question library has 90 unique items while the active assessment selects 45 and allows 20 minutes', () => {
  assert.equal(bank.count, 90);
  assert.equal(bank.questions.length, 90);
  assert.equal(new Set(bank.questions.map(question => question.id)).size, 90);
  assert.equal(siteConfig.assessmentQuestionCount, 45);
  assert.equal(siteConfig.assessmentQuestionIds.length, 45);
  assert.equal(siteConfig.assessmentDurationMinutes, 20);
  assert.equal(siteConfig.pathwayCount, 9);
});

test('single choice knowledge answers do not change any personality dimension', () => {
  const question = { id: 'k1', format: 'single_choice', skill: 'reasoning', answer: 0, options: ['yes', 'no'] };
  const result = score([question], { k1: 0 }, { dimensions: ['social', 'investigative'], knowledgeSkills: ['reasoning'], careers: [] });
  assert.deepEqual(result.profile, { social: null, investigative: null });
  assert.deepEqual(result.knowledge.reasoning, { correct: 1, total: 1, accuracy: 100 });
});

test('each personality dimension has at least five scored questions', () => {
  const counts = Object.fromEntries(bank.dimensions.map(dimension => [dimension, 0]));
  for (const question of bank.questions) {
    if (!['likert', 'scenario'].includes(question.format)) continue;
    for (const dimension of Object.keys(question.weights || (question.dimension ? { [question.dimension]: 1 } : {}))) {
      if (dimension in counts) counts[dimension] += 1;
    }
  }
  for (const [dimension, count] of Object.entries(counts)) assert.ok(count >= 5, `${dimension} only has ${count} questions`);
  assert.equal(counts.leadership >= 5, true);
});

test('each scored knowledge question has an answer key and each skill has at least five items', () => {
  const counts = Object.fromEntries(bank.knowledgeSkills.map(skill => [skill, 0]));
  const scored = bank.questions.filter(question => question.format === 'single_choice');
  assert.ok(scored.every(question => Number.isInteger(answerKey(question))));
  for (const question of scored) counts[question.skill] += 1;
  for (const [skill, count] of Object.entries(counts)) assert.ok(count >= 5, `${skill} only has ${count} questions`);
});

test('scenario option scores are applied directly with no unexplained inversion', () => {
  const question = { id: 's1', format: 'scenario', options: ['best', 'low', 'none'], optionScores: [4, 1, 0], weights: { leadership: 1 } };
  const bankFixture = { dimensions: ['leadership'], knowledgeSkills: [], careers: [] };
  assert.equal(score([question], { s1: 0 }, bankFixture).profile.leadership, 100);
  assert.equal(score([question], { s1: 2 }, bankFixture).profile.leadership, 0);
});

test('unanswered dimensions are null and not defaulted to 50', () => {
  const result = score([], {}, { dimensions: ['leadership'], knowledgeSkills: [], careers: [] });
  assert.equal(result.profile.leadership, null);
  assert.equal(result.notEnoughData, true);
});

test('career matches are ranked with specific explanations and no percentage claim', () => {
  const questions = bank.questions.filter(question => question.format === 'likert' && ['investigative', 'social', 'conventional'].includes(question.dimension));
  const answers = Object.fromEntries(questions.map(question => [question.id, question.dimension === 'investigative' || question.dimension === 'social' ? 4 : 0]));
  const result = score(questions, answers, { ...bank, careers });
  assert.equal(result.topCareers.length, 5);
  assert.deepEqual(result.topCareers.map(career => career.rank), [1, 2, 3, 4, 5]);
  assert.ok(result.topCareers.every(career => typeof career.why === 'string' && career.why.length > 15));
  assert.ok(result.topCareers.every(career => !('fit' in career) && !('matchScore' in career)));
});

test('key guidance careers have sensible RIASEC profiles and aptitude profiles', () => {
  const expected = { 'Software developer': 'ICR', Doctor: 'ISR', Accountant: 'CEI', 'Graphic designer': 'ARE', Teacher: 'SAE' };
  for (const [title, code] of Object.entries(expected)) {
    const career = careers.find(item => item.title === title);
    assert.ok(career, `missing ${title}`);
    assert.equal(career.riasecCode, code);
  }
  const uniqueProfiles = new Set(careers.map(career => JSON.stringify(career.profile)));
  assert.equal(uniqueProfiles.size, careers.length, 'each career has a distinct RIASEC profile');
  for (const career of careers) {
    assert.ok(career.aptitudeProfile, `${career.id} has an aptitudeProfile`);
    for (const skill of ['numerical', 'reasoning', 'verbal', 'spatial']) {
      assert.ok(Number.isFinite(career.aptitudeProfile[skill]), `${career.id} missing aptitudeProfile.${skill}`);
    }
  }
});

test('combined interest and aptitude scoring mentions aptitude checks when answered', () => {
  const questions = bank.questions.filter(question =>
    (question.format === 'likert' && ['investigative', 'realistic', 'conventional'].includes(question.dimension)) ||
    (question.format === 'single_choice' && ['reasoning', 'numerical'].includes(question.skill))
  );
  const answers = Object.fromEntries(questions.map(question => {
    if (question.format === 'single_choice') return [question.id, answerKey(question)];
    return [question.id, question.reverse ? 0 : 4];
  }));
  const result = score(questions, answers, { ...bank, careers });
  assert.equal(result.topCareers.length, 5);
  assert.match(result.topCareers[0].why, /Supported by your .* checks\./);
});

test('no invented communication weight or keyless multiple choice remains', () => {
  for (const question of bank.questions) {
    assert.ok(!Object.hasOwn(question.weights || {}, 'communication'));
    if (question.format === 'single_choice') assert.ok(Number.isInteger(answerKey(question)), `${question.id} has no key`);
  }
  assert.equal(bank.questions.filter(question => question.format === 'preference' && question.group === 'values').length, 3);
});
