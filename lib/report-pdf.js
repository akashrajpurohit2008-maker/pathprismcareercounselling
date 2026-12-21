'use strict';

const path = require('node:path');
const fs = require('node:fs');

let roadmapsCache = null;
function loadRoadmaps() {
  if (roadmapsCache) return roadmapsCache;
  try {
    roadmapsCache = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'public', 'data', 'roadmaps.json'), 'utf8'));
  } catch { roadmapsCache = { sections: [], careerRoadmaps: {} }; }
  return roadmapsCache;
}

// Field-accurate college/exam overrides when a section spans multiple distinct fields (e.g. Science & Tech).
const FIELD_COLLEGE_OVERRIDES = {
  'Design & Creative': {
    colleges: 'NID Ahmedabad / IIT Bombay IDC / NIFT Delhi [INR 8-16 LPA]; Pearl / MIT-ID [INR 6-11 LPA]',
    exams: 'UCEED, NID DAT, NIFT Entrance, CUET-UG'
  },
  'Pure Sciences & Research': {
    colleges: 'IISc Bengaluru / IISER Pune & Kolkata [Research stipends + INR 10-18 LPA]; NISER / DU [INR 7-13 LPA]',
    exams: 'IISER Aptitude Test (IAT), NEST, CUET-UG'
  },
  'Vocational & Skill Courses': {
    colleges: 'NCVT Govt ITIs / State Polytechnics / NCHMCT IHMs [Apprenticeships + INR 3-8 LPA starting; higher with specialisation]',
    exams: 'State ITI / Polytechnic CET, NCHMCT JEE (Hospitality), NAPS Apprenticeships'
  },
  'Law': {
    colleges: 'NLSIU Bengaluru / NALSAR Hyderabad / NLU Delhi [INR 14-19 LPA law firms; judicial & policy routes]',
    exams: 'CLAT, AILET, SLAT, MH-CET Law'
  }
};

const WIN_ANSI_EXTRA = new Map([
  ['€', 0x80], ['‚', 0x82], ['ƒ', 0x83], ['„', 0x84], ['…', 0x85], ['†', 0x86], ['‡', 0x87],
  ['ˆ', 0x88], ['‰', 0x89], ['Š', 0x8a], ['‹', 0x8b], ['Œ', 0x8c], ['Ž', 0x8e], ['‘', 0x91],
  ['’', 0x92], ['“', 0x93], ['”', 0x94], ['•', 0x95], ['–', 0x96], ['—', 0x97], ['˜', 0x98],
  ['™', 0x99], ['š', 0x9a], ['›', 0x9b], ['œ', 0x9c], ['ž', 0x9e], ['Ÿ', 0x9f]
]);

function winAnsiByte(character) {
  const code = character.codePointAt(0);
  if (WIN_ANSI_EXTRA.has(character)) return WIN_ANSI_EXTRA.get(character);
  if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff)) return code;
  return null;
}

function encodeWinAnsiHex(value) {
  const bytes = [];
  for (const character of String(value ?? '').normalize('NFC')) {
    if (character === '₹') {
      bytes.push(0x49, 0x4e, 0x52, 0x20);
      continue;
    }
    const byte = winAnsiByte(character);
    if (byte !== null) bytes.push(byte);
    else {
      const code = character.codePointAt(0).toString(16).toUpperCase().padStart(4, '0');
      for (const fallback of `[U+${code}]`) bytes.push(fallback.charCodeAt(0));
    }
  }
  return bytes.map(byte => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
}

function wrap(value, width = 82) {
  const text = String(value ?? '').normalize('NFC').trim();
  if (!text) return [''];
  const words = text.split(/\s+/u);
  const lines = [];
  let line = '';
  for (const word of words) {
    if ([...word].length > width) {
      if (line) { lines.push(line); line = ''; }
      const characters = [...word];
      while (characters.length > width) lines.push(characters.splice(0, width).join(''));
      line = characters.join('');
      continue;
    }
    if ((line + ' ' + word).trim().length > width) {
      if (line) lines.push(line);
      line = word;
    } else line = (line + ' ' + word).trim();
  }
  if (line) lines.push(line);
  return lines;
}

function label(key) {
  return String(key || '').replace(/([A-Z])/g, ' $1').replace(/^./, value => value.toUpperCase());
}

const C = {
  navy: '0.027 0.102 0.208',
  teal: '0.086 0.490 0.471',
  gold: '0.847 0.655 0.251',
  coral: '0.784 0.251 0.122',
  ink: '0.063 0.129 0.243',
  muted: '0.294 0.365 0.459',
  white: '1 1 1',
  paper: '0.965 0.957 0.933',
  cardBg: '0.985 0.985 0.975',
  border: '0.847 0.878 0.902',
  track: '0.890 0.910 0.925',
  tealBg: '0.918 0.965 0.953',
  greenText: '0.071 0.365 0.286',
  coralBg: '0.992 0.945 0.933',
  coralText: '0.596 0.196 0.125'
};

class PdfDoc {
  constructor() {
    this.pages = [];
    this.margin = 40;
    this.width = 595;
    this.height = 842;
    this.contentWidth = this.width - this.margin * 2;
    this.bottom = 52;
    this.newPage(true);
  }

  newPage(isFirst = false) {
    this.current = [];
    this.pages.push(this.current);
    this.y = isFirst ? 804 : 792;
    if (!isFirst) {
      this.fillRect(0, 816, this.width, 26, C.navy);
      this.text(this.margin, 825, 'PATHPRISM CAREER DISCOVERY REPORT', { font: 'F2', size: 8.5, color: C.white });
      this.text(this.width - this.margin - 95, 825, 'EXPLORATION SUMMARY', { font: 'F2', size: 7.5, color: C.gold });
      this.y = 788;
    }
  }

  ensure(needed) {
    if (this.y - needed < this.bottom) {
      this.newPage(false);
      return true;
    }
    return false;
  }

  fillRect(x, y, w, h, rgb) {
    this.current.push(`q ${rgb} rg ${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re f Q`);
  }

  strokeRect(x, y, w, h, rgb, lw = 0.75) {
    this.current.push(`q ${rgb} RG ${lw} w ${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re S Q`);
  }

  line(x1, y1, x2, y2, rgb = C.border, lw = 0.75) {
    this.current.push(`q ${rgb} RG ${lw} w ${x1.toFixed(1)} ${y1.toFixed(1)} m ${x2.toFixed(1)} ${y2.toFixed(1)} l S Q`);
  }

  text(x, y, str, { font = 'F1', size = 9.5, color = C.ink } = {}) {
    this.current.push(`BT /${font} ${size} Tf ${color} rg ${x.toFixed(1)} ${y.toFixed(1)} Td <${encodeWinAnsiHex(str)}> Tj ET`);
  }

  sectionHeading(kicker, title) {
    this.ensure(46);
    this.y -= 8;
    this.text(this.margin, this.y, kicker.toUpperCase(), { font: 'F2', size: 7.5, color: C.teal });
    this.y -= 15;
    this.text(this.margin, this.y, title, { font: 'F2', size: 13.5, color: C.ink });
    this.y -= 6;
    this.line(this.margin, this.y, this.width - this.margin, this.y, C.border, 0.8);
    this.y -= 14;
  }

  progressRow(x, y, w, name, scoreValue, subtitle) {
    const hasScore = Number.isFinite(scoreValue);
    this.text(x, y, name, { font: 'F2', size: 9, color: C.ink });
    const rightLabel = hasScore ? `${scoreValue} / 100` : (subtitle || 'Not enough data');
    this.text(x + w - Math.min(90, rightLabel.length * 4.8), y, rightLabel, { font: 'F2', size: 8.5, color: hasScore ? C.teal : C.muted });
    const barY = y - 8;
    this.fillRect(x, barY, w, 4.5, C.track);
    if (hasScore) {
      const fillW = Math.max(2, (Math.max(0, Math.min(100, scoreValue)) / 100) * w);
      this.fillRect(x, barY, fillW, 4.5, scoreValue >= 70 ? C.teal : scoreValue >= 45 ? C.gold : C.coral);
    }
  }

  build() {
    const total = this.pages.length;
    const objects = [];
    const push = value => { objects.push(value); return objects.length; };
    const catalog = push('');
    const pagesObject = push('');
    const f1 = push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const f2 = push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    const pageIds = [];

    this.pages.forEach((cmds, idx) => {
      // Footer on every page
      cmds.push(`q ${C.border} RG 0.6 w ${this.margin} 38 m ${this.width - this.margin} 38 l S Q`);
      cmds.push(`BT /F1 7.5 Tf ${C.muted} rg ${this.margin} 25 Td <${encodeWinAnsiHex('PathPrism Career Discovery Report  ·  Informal guidance only; verify requirements officially')}> Tj ET`);
      cmds.push(`BT /F2 7.5 Tf ${C.navy} rg ${this.width - this.margin - 48} 25 Td <${encodeWinAnsiHex(`Page ${idx + 1} of ${total}`)}> Tj ET`);

      const stream = cmds.join('\n');
      const content = push(`<< /Length ${Buffer.byteLength(stream, 'ascii')} >>\nstream\n${stream}\nendstream`);
      pageIds.push(push(`<< /Type /Page /Parent ${pagesObject} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${content} 0 R >>`));
    });

    objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObject} 0 R >>`;
    objects[pagesObject - 1] = `<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
    let pdf = '%PDF-1.4\n%PathPrism\n';
    const offsets = [0];
    objects.forEach((object, index) => {
      offsets.push(Buffer.byteLength(pdf, 'binary'));
      pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    });
    const xref = Buffer.byteLength(pdf, 'binary');
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let index = 1; index < offsets.length; index++) pdf += `${String(offsets[index]).padStart(10, '0')} 00000 n \n`;
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF`;
    return Buffer.from(pdf, 'binary');
  }
}

function makePdf(report, answers, questions) {
  const doc = new PdfDoc();
  const profile = report.profile || {};
  const knowledge = report.knowledge || {};
  const topCareers = report.topCareers || [];
  const roadmaps = loadRoadmaps();

  // Hero Banner on Page 1
  const bannerH = 78;
  doc.fillRect(doc.margin, doc.y - bannerH, doc.contentWidth, bannerH, C.navy);
  doc.fillRect(doc.margin, doc.y - bannerH, 6, bannerH, C.gold);
  doc.text(doc.margin + 18, doc.y - 24, 'PATHPRISM CAREER DISCOVERY REPORT', { font: 'F2', size: 15, color: C.white });
  doc.text(doc.margin + 18, doc.y - 42, 'Personalized interest, aptitude, and career-roadmap summary', { font: 'F1', size: 9.5, color: C.gold });
  doc.text(doc.margin + 18, doc.y - 60, 'Informal student guidance for exploration — discuss choices with a parent or school counsellor.', { font: 'F1', size: 8.5, color: C.white });
  doc.y -= (bannerH + 16);

  // 1. Interest & Work-Style Profile (2-column progress bars)
  const profileEntries = Object.entries(profile).sort((a, b) => (b[1] ?? -1) - (a[1] ?? -1));
  if (profileEntries.length) {
    doc.sectionHeading('SELF-REPORTED PROFILE', 'Your Interest & Work-Style Profile');
    const colW = (doc.contentWidth - 24) / 2;
    for (let i = 0; i < profileEntries.length; i += 2) {
      doc.ensure(26);
      const [k1, v1] = profileEntries[i];
      doc.progressRow(doc.margin, doc.y, colW, label(k1), v1);
      if (profileEntries[i + 1]) {
        const [k2, v2] = profileEntries[i + 1];
        doc.progressRow(doc.margin + colW + 24, doc.y, colW, label(k2), v2);
      }
      doc.y -= 24;
    }
  }

  // 2. Knowledge Checks (2-column bars)
  const knowledgeEntries = Object.entries(knowledge);
  if (knowledgeEntries.length) {
    doc.sectionHeading('APTITUDE SNAPSHOT', 'Knowledge Checks (Separate from Interests)');
    const colW = (doc.contentWidth - 24) / 2;
    for (let i = 0; i < knowledgeEntries.length; i += 2) {
      doc.ensure(28);
      const drawKnowledge = (x, [skill, item]) => {
        const total = Number(item?.total) || 0;
        const correct = Number(item?.correct) || 0;
        const pct = total && Number.isFinite(item?.accuracy) ? item.accuracy : null;
        doc.text(x, doc.y, label(skill), { font: 'F2', size: 9, color: C.ink });
        const txt = total ? `${correct} / ${total} correct` : 'Not answered';
        doc.text(x + colW - Math.min(88, txt.length * 4.8), doc.y, txt, { font: 'F2', size: 8.5, color: C.teal });
        doc.fillRect(x, doc.y - 8, colW, 4.5, C.track);
        if (pct !== null) doc.fillRect(x, doc.y - 8, Math.max(2, (pct / 100) * colW), 4.5, C.teal);
      };
      drawKnowledge(doc.margin, knowledgeEntries[i]);
      if (knowledgeEntries[i + 1]) drawKnowledge(doc.margin + colW + 24, knowledgeEntries[i + 1]);
      doc.y -= 26;
    }
  }

  // 3. Ranked Career Options (Cards)
  if (topCareers.length) {
    doc.sectionHeading('CAREER MATCHES', 'Ranked Career Options to Explore');
    for (const career of topCareers) {
      const whyLines = wrap(career.why || '', 84);
      const courseLines = (career.courses || []).slice(0, 2).flatMap(c => wrap(`Course: ${c}`, 84));
      const eligLines = wrap(`Eligibility: ${career.eligibility || 'Verify requirements officially.'}`, 84);
      const examLines = wrap(`Admissions: ${career.exams || 'Verify exams officially.'}`, 84);
      const cardH = 30 + (whyLines.length + courseLines.length + eligLines.length + examLines.length) * 12 + 12;
      doc.ensure(cardH + 8);

      const topY = doc.y;
      doc.fillRect(doc.margin, topY - cardH, doc.contentWidth, cardH, C.cardBg);
      doc.strokeRect(doc.margin, topY - cardH, doc.contentWidth, cardH, C.border, 0.7);
      doc.fillRect(doc.margin, topY - cardH, 4, cardH, C.teal);

      let cy = topY - 16;
      doc.text(doc.margin + 14, cy, `${career.rank}. ${career.title}`, { font: 'F2', size: 11, color: C.ink });
      const matchText = career.match || 'Worth exploring';
      const badgeW = Math.max(76, matchText.length * 5.2 + 16);
      doc.fillRect(doc.width - doc.margin - badgeW - 10, cy - 3, badgeW, 14, C.tealBg);
      doc.text(doc.width - doc.margin - badgeW - 3, cy, matchText, { font: 'F2', size: 7.5, color: C.greenText });

      cy -= 13;
      doc.text(doc.margin + 14, cy, career.field || '', { font: 'F2', size: 8.5, color: C.teal });
      cy -= 13;

      for (const line of whyLines) { doc.text(doc.margin + 14, cy, line, { font: 'F1', size: 8.8, color: C.ink }); cy -= 12; }
      for (const line of courseLines) { doc.text(doc.margin + 14, cy, line, { font: 'F1', size: 8.3, color: C.muted }); cy -= 11.5; }
      for (const line of eligLines) { doc.text(doc.margin + 14, cy, line, { font: 'F1', size: 8.3, color: C.muted }); cy -= 11.5; }
      for (const line of examLines) { doc.text(doc.margin + 14, cy, line, { font: 'F1', size: 8.3, color: C.muted }); cy -= 11.5; }

      doc.y = topY - cardH - 10;
    }
  }

  // 4. Career Roadmap Highlights (Top 3 with field-accurate colleges/exams)
  const topWithRoadmaps = topCareers.slice(0, 3).filter(c => roadmaps.careerRoadmaps?.[c.id]);
  if (topWithRoadmaps.length) {
    doc.sectionHeading('ACTIONABLE ROADMAPS', 'Career Roadmap Highlights (Top Matches)');
    for (const career of topWithRoadmaps) {
      const rm = roadmaps.careerRoadmaps[career.id];
      const sec = (roadmaps.sections || []).find(s => s.id === rm.sectionId);
      const override = FIELD_COLLEGE_OVERRIDES[career.field];
      const collegesText = override
        ? override.colleges
        : (sec?.bestColleges || []).slice(0, 2).map(c => `${c.name} [${c.avgPackage}]`).join('; ');
      const examsText = override
        ? override.exams
        : (sec?.entranceExams || []).slice(0, 3).map(e => e.name).join(', ');

      const lines = [
        ...wrap(`Top colleges & packages: ${collegesText}`, 82),
        ...wrap(`Entrance exams: ${examsText}`, 82),
        ...wrap(`Core concepts: ${(rm.coreConcepts || []).slice(0, 3).join('; ')}`, 82),
        ...wrap(`Domains: ${(rm.domains || []).map(d => `${d.name} (${(d.subdomains || []).slice(0, 3).join(', ')})`).join(' | ')}`, 82),
        ...(rm.dos?.[0] ? wrap(`Do: ${rm.dos[0]}`, 82) : []),
        ...(rm.donts?.[0] ? wrap(`Don't: ${rm.donts[0]}`, 82) : []),
        ...(rm.starterProject ? wrap(`30-day starter: ${rm.starterProject}`, 82) : [])
      ];
      const cardH = 30 + lines.length * 11.8 + 10;
      doc.ensure(cardH + 8);

      const topY = doc.y;
      doc.fillRect(doc.margin, topY - cardH, doc.contentWidth, cardH, C.paper);
      doc.strokeRect(doc.margin, topY - cardH, doc.contentWidth, cardH, C.border, 0.7);
      doc.fillRect(doc.margin, topY - cardH, 4, cardH, C.gold);

      let cy = topY - 16;
      doc.text(doc.margin + 14, cy, `${career.rank}. ${career.title}  —  ${sec ? sec.title : career.field}`, { font: 'F2', size: 10.5, color: C.navy });
      cy -= 15;
      for (const line of lines) {
        const isHighlight = line.startsWith('Do:') || line.startsWith("Don't:") || line.startsWith('30-day starter:');
        doc.text(doc.margin + 14, cy, line, {
          font: isHighlight ? 'F2' : 'F1',
          size: 8.5,
          color: line.startsWith("Don't:") ? C.coralText : line.startsWith('Do:') ? C.greenText : C.ink
        });
        cy -= 11.8;
      }
      doc.y = topY - cardH - 10;
    }
  }

  // 5. Work-Style Reflection & Practice Ideas
  const practiceIdeas = {
    realistic: 'Try a small build, repair, lab activity, or hands-on project and note what you enjoy.',
    investigative: 'Compare two reliable explanations of a question you like and write what the evidence supports.',
    artistic: 'Make a poster, sketch, short video, or presentation that explains an idea in your own style.',
    social: 'Explain a topic to a classmate or help someone practise a skill.',
    enterprising: 'Plan a small school or community activity, set one goal, and invite others to take part.',
    conventional: 'Organise your notes or a study plan, then check whether the structure helps you use the information.',
    empathy: 'Practise listening without interrupting, then summarise what the other person said before responding.',
    teamwork: 'Take one defined role in a group task and ask teammates what helped the collaboration.',
    leadership: 'Help a group agree on a goal and next steps while making room for everyone’s ideas.',
    adaptability: 'When a first approach stalls, try one alternative and reflect on what changed.',
    timeManagement: 'Break one assignment into short steps, schedule the first step, and review your plan.',
    confidence: 'Share one idea in a low-pressure setting and ask for specific, kind feedback.',
    reasoning: 'Work through a short logic puzzle and explain each step you used.',
    numerical: 'Practise a few age-appropriate number problems and show your working clearly.',
    verbal: 'Read a short passage, summarise its main point, and identify the evidence for it.',
    spatial: 'Try a diagram, map, or shape activity and describe how you pictured the changes.'
  };
  const workStyleKeys = ['empathy', 'teamwork', 'leadership', 'adaptability', 'timeManagement', 'confidence'];
  const workStyle = workStyleKeys.filter(key => Number.isFinite(profile[key])).map(key => [key, profile[key]]);
  const highest = workStyle.filter(([, value]) => value >= 60).sort((a, b) => b[1] - a[1]).slice(0, 2);
  const growth = workStyle.slice().sort((a, b) => a[1] - b[1])[0];
  const knowledgePractice = Object.entries(knowledge).filter(([, item]) => Number(item.total) > 0 && Number.isFinite(item.accuracy)).sort((a, b) => a[1].accuracy - b[1].accuracy).slice(0, 2);

  const reflectionLines = [];
  if (highest.length) reflectionLines.push(...wrap(`Strengths rated highest: ${highest.map(([key]) => label(key)).join(' and ')}.`, 82));
  else if (workStyle.length) reflectionLines.push(...wrap('No single standout work-style habit yet; preferences become clearer with experience.', 82));
  if (growth && growth[1] < 60 && practiceIdeas[growth[0]]) reflectionLines.push(...wrap(`Habit to practise (${label(growth[0])}): ${practiceIdeas[growth[0]]}`, 82));
  for (const [key] of knowledgePractice) if (practiceIdeas[key]) reflectionLines.push(...wrap(`${label(key)} practice: ${practiceIdeas[key]}`, 82));

  if (reflectionLines.length) {
    doc.sectionHeading('HABITS & PRACTICE', 'Work-Style Reflection & Optional Practice Ideas');
    const boxH = reflectionLines.length * 12 + 18;
    doc.ensure(boxH + 6);
    const topY = doc.y;
    doc.fillRect(doc.margin, topY - boxH, doc.contentWidth, boxH, C.tealBg);
    doc.strokeRect(doc.margin, topY - boxH, doc.contentWidth, boxH, C.border, 0.6);
    let cy = topY - 14;
    for (const line of reflectionLines) {
      doc.text(doc.margin + 12, cy, line, { font: 'F1', size: 8.8, color: C.ink });
      cy -= 12;
    }
    doc.y = topY - boxH - 12;
  }

  // 6. Answer Check — Knowledge Questions Only
  const singleChoice = questions.filter(q => {
    const key = Number.isInteger(q.correctIndex) ? q.correctIndex : q.answer;
    return q.format === 'single_choice' && Number.isInteger(key);
  });
  if (singleChoice.length) {
    doc.sectionHeading('KNOWLEDGE REVIEW', 'Answer Check — Knowledge Questions Only');
    for (const question of singleChoice) {
      const key = Number.isInteger(question.correctIndex) ? question.correctIndex : question.answer;
      const answer = answers[question.id];
      const correct = answer === key;
      const qLines = wrap(`${question.id} ${correct ? 'CORRECT' : 'INCORRECT OR UNANSWERED'} — ${question.text}`, 82);
      const aLines = wrap(`Your answer: ${question.options[answer] ?? 'No answer'} | Key: ${question.options[key]}`, 82);
      const rowH = (qLines.length + aLines.length) * 11.5 + 10;
      doc.ensure(rowH + 6);

      const topY = doc.y;
      doc.fillRect(doc.margin, topY - rowH, doc.contentWidth, rowH, correct ? C.tealBg : C.coralBg);
      doc.fillRect(doc.margin, topY - rowH, 3, rowH, correct ? C.teal : C.coral);
      let cy = topY - 12;
      qLines.forEach((line, idx) => {
        doc.text(doc.margin + 10, cy, line, { font: idx === 0 ? 'F2' : 'F1', size: 8.3, color: correct ? C.greenText : C.coralText });
        cy -= 11.5;
      });
      aLines.forEach(line => {
        doc.text(doc.margin + 10, cy, line, { font: 'F1', size: 8.3, color: C.ink });
        cy -= 11.5;
      });
      doc.y = topY - rowH - 6;
    }
  }

  // 7. Next Steps & Disclaimer
  const nextLines = [
    ...wrap('Discuss options with a school counsellor. Verify subjects, eligibility, entrance requirements, and courses with the relevant official institutions.', 84),
    ...wrap(report.disclaimer || 'Informal guidance only; not a validated psychometric assessment or a diagnosis.', 84)
  ];
  doc.ensure(nextLines.length * 12 + 24);
  doc.y -= 6;
  doc.text(doc.margin, doc.y, 'NEXT STEPS', { font: 'F2', size: 9, color: C.navy });
  doc.y -= 13;
  for (const line of nextLines) {
    doc.text(doc.margin, doc.y, line, { font: 'F1', size: 8.5, color: C.muted });
    doc.y -= 12;
  }

  return doc.build();
}

module.exports = { makePdf, encodeWinAnsiHex };
