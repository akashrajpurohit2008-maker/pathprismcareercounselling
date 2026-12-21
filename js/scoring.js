(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PathPrismScoring = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const RIASEC = ['realistic', 'investigative', 'artistic', 'social', 'enterprising', 'conventional'];
  const APTITUDE = ['reasoning', 'numerical', 'verbal', 'spatial'];
  const clamp = value => Math.max(0, Math.min(100, value));
  const answerKey = question => (Number.isInteger(question.correctIndex) ? question.correctIndex : question.answer);

  function score(questions, answers, bank) {
    const dimensions = bank.dimensions || [];
    const raw = Object.fromEntries(dimensions.map(key => [key, { sum: 0, count: 0 }]));
    const knowledge = Object.fromEntries((bank.knowledgeSkills || []).map(key => [key, { correct: 0, total: 0, accuracy: null }]));
    const preferences = {};
    const answerChecks = [];

    for (const question of questions) {
      const answer = answers[question.id];
      if (answer === undefined || answer === null) continue;

      if (question.format === 'single_choice') {
        const skill = question.skill;
        const expected = answerKey(question);
        if (!Number.isInteger(expected) || !knowledge[skill]) continue;
        const correct = answer === expected;
        knowledge[skill].total += 1;
        if (correct) knowledge[skill].correct += 1;
        answerChecks.push({ id: question.id, skill, correct, answer, expected });
        continue;
      }

      if (question.format === 'preference') {
        const group = question.group || 'preferences';
        (preferences[group] ||= []).push({ id: question.id, answer });
        continue;
      }

      if (question.format !== 'likert' && question.format !== 'scenario') continue;
      let value;
      if (question.format === 'scenario') {
        value = Array.isArray(question.optionScores) ? question.optionScores[answer] : undefined;
      } else {
        value = answer;
        if (question.reverse) value = 4 - value;
      }
      if (!Number.isFinite(value)) continue;
      const weights = question.weights || (question.dimension ? { [question.dimension]: 1 } : {});
      for (const [dimension, weight] of Object.entries(weights)) {
        if (!raw[dimension] || !Number.isFinite(weight) || weight <= 0) continue;
        raw[dimension].sum += value * weight;
        raw[dimension].count += weight;
      }
    }

    const profile = Object.fromEntries(dimensions.map(key => [
      key,
      raw[key].count ? Math.round(clamp(raw[key].sum / raw[key].count * 25)) : null
    ]));
    for (const skill of Object.keys(knowledge)) {
      const item = knowledge[skill];
      item.accuracy = item.total ? Math.round(item.correct / item.total * 100) : null;
    }

    const available = RIASEC.filter(key => Number.isFinite(profile[key]));
    const availableAptitude = APTITUDE.filter(key => Number.isFinite(knowledge[key]?.accuracy));
    const careers = bank.careers || [];
    let topCareers = [];
    if (available.length >= 2) {
      const observedMean = available.reduce((sum, key) => sum + profile[key], 0) / available.length;
      const interestLabels = {
        realistic: 'hands-on problem solving',
        investigative: 'curiosity and analysis',
        artistic: 'creative expression',
        social: 'supporting and teaching others',
        enterprising: 'initiative and influence',
        conventional: 'organising information and detail'
      };
      const aptitudeLabels = {
        reasoning: 'logical reasoning',
        numerical: 'numerical thinking',
        verbal: 'verbal comprehension',
        spatial: 'spatial thinking'
      };

      topCareers = careers.map(career => {
        const code = String(career.riasecCode || '').toUpperCase();
        const targets = [...new Set(code.split('').map(letter => ({
          R: 'realistic', I: 'investigative', A: 'artistic', S: 'social', E: 'enterprising', C: 'conventional'
        }[letter])).filter(Boolean))];
        if (!targets.length) return null;
        const matched = targets.filter(key => Number.isFinite(profile[key]));
        if (!matched.length) return null;

        // Combine RIASEC high-point alignment with full 6-dimension profile similarity when available.
        const avg = matched.reduce((sum, key) => sum + profile[key], 0) / matched.length;
        const highPointFit = 100 - Math.abs(avg - observedMean) * 0.65 + matched.reduce((sum, key) => sum + Math.max(0, profile[key] - observedMean), 0) / matched.length * 0.35;
        let interestFit = highPointFit;
        if (career.profile && available.every(key => Number.isFinite(career.profile[key]))) {
          const distance = available.reduce((sum, key) => sum + Math.abs(profile[key] - career.profile[key]), 0) / available.length;
          const profileFit = clamp(100 - distance * 1.15);
          interestFit = highPointFit * 0.55 + profileFit * 0.45;
        }

        let combinedFit = interestFit;
        let topAptitudes = [];
        if (availableAptitude.length > 0 && career.aptitudeProfile) {
          const aptKeys = availableAptitude.filter(key => Number.isFinite(career.aptitudeProfile[key]));
          if (aptKeys.length > 0) {
            const aptScores = aptKeys.map(key => {
              const userScore = knowledge[key].accuracy;
              const targetScore = career.aptitudeProfile[key];
              // Reward meeting/exceeding target aptitude; penalize large gaps gently.
              const gap = Math.max(0, targetScore - userScore);
              return clamp(100 - gap * 0.85);
            });
            const aptFit = aptScores.reduce((sum, val) => sum + val, 0) / aptScores.length;
            combinedFit = interestFit * 0.72 + aptFit * 0.28;
            topAptitudes = aptKeys
              .filter(key => knowledge[key].accuracy >= 50)
              .sort((a, b) => (knowledge[b].accuracy - knowledge[a].accuracy) || (career.aptitudeProfile[b] - career.aptitudeProfile[a]))
              .slice(0, 2);
          }
        }

        const fit = clamp(Math.round(combinedFit));
        const strengths = matched.slice().sort((a, b) => profile[b] - profile[a]).slice(0, 2);
        let why = strengths.length === 2
          ? `Your strongest relevant interests are ${interestLabels[strengths[0]]} and ${interestLabels[strengths[1]]}.`
          : `Your relevant interest in ${interestLabels[strengths[0]]} connects with this field.`;
        if (topAptitudes.length) {
          why += ` Supported by your ${topAptitudes.map(key => aptitudeLabels[key]).join(' and ')} checks.`;
        }
        return {
          ...career,
          matchScore: fit,
          match: fit >= 72 ? 'Strong match' : fit >= 55 ? 'Worth exploring' : 'Possible match',
          why
        };
      }).filter(Boolean).sort((a, b) => b.matchScore - a.matchScore).slice(0, 5).map((career, index) => {
        const { matchScore, ...item } = career;
        return { ...item, rank: index + 1 };
      });
    }
    const topFields = [...new Set(topCareers.map(career => career.field))].slice(0, 3);
    const counts = {
      answered: Object.keys(answers).filter(id => questions.some(question => question.id === id)).length,
      total: questions.length,
      knowledgeTotal: Object.values(knowledge).reduce((sum, item) => sum + item.total, 0),
      correct: Object.values(knowledge).reduce((sum, item) => sum + item.correct, 0)
    };
    return {
      profile,
      knowledge,
      preferences,
      topCareers,
      topFields,
      counts,
      answerChecks,
      notEnoughData: available.length < 2,
      disclaimer: 'This is an informal guidance tool, not a validated psychometric diagnosis. Discuss choices with a qualified counsellor.'
    };
  }

  return { score, answerKey };
});
