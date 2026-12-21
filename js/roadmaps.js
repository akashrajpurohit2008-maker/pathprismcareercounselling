(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PathPrismRoadmaps = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const CAREER_OVERRIDES = {
    'Data analyst': {
      colleges: [
        { name: 'ISI Kolkata / CMI Chennai', location: 'Kolkata, Chennai', avgPackage: '₹14–24 LPA', note: 'Premier Mathematics, Statistics, and Data Science institutes.' },
        { name: 'IIT Madras (BS Data Science) / IIT Kanpur / IIT Guwahati', location: 'Chennai, Kanpur, Guwahati', avgPackage: '₹15–24 LPA', note: 'Top quantitative, statistics, and AI/analytics programmes.' },
        { name: 'IIIT Hyderabad / BITS Pilani / DU (Statistics Hons)', location: 'Hyderabad, Pilani, Delhi', avgPackage: '₹10–20 LPA', note: 'Strong industry analytics, SQL, and ML placement pipelines.' }
      ],
      exams: [
        { name: 'ISI Admission Test / CMI Entrance', level: 'National (Stats & Data)', timeline: 'May' },
        { name: 'JEE Main & JEE Advanced / BITSAT', level: 'National (B.Tech / BS)', timeline: 'Jan–Jun' },
        { name: 'CUET-UG (B.Sc. Statistics / Mathematics / CS)', level: 'National', timeline: 'May–Jun' }
      ]
    },
    'Chartered Accountant (CA)': {
      colleges: [
        { name: 'ICAI (Chartered Accountancy) + SRCC / DU / St. Xavier’s B.Com', location: 'Pan-India', avgPackage: '₹9–14 LPA (fresh CA; ₹20–30+ LPA top rankers)', note: 'Low tuition cost with 2-year practical articleship.' },
        { name: 'Top CA Articleship Firms (Big 4 / Mid-Size)', location: 'Metro & Tier-1/2 Cities', avgPackage: 'Stipend during articleship + strong post-qualification offers', note: 'Hands-on audit, GST, income tax, and M&A training.' }
      ],
      exams: [
        { name: 'ICAI CA Foundation', level: 'National (After Class 12)', timeline: 'Jan / May / Sep' },
        { name: 'ICAI CA Intermediate & CA Final', level: 'National Professional', timeline: 'May / Nov (bi-annual)' },
        { name: 'CUET-UG (B.Com Hons alongside CA)', level: 'National', timeline: 'May–Jun' }
      ]
    },
    'Company Secretary (CS)': {
      colleges: [
        { name: 'ICSI (Company Secretary) + DU / Mumbai / Pune B.Com or LL.B.', location: 'Pan-India', avgPackage: '₹7–12 LPA (fresh CS; ₹15–22+ LPA with LL.B./experience)', note: 'High-demand corporate governance, SEBI & Board compliance track.' },
        { name: 'Top Law & Commerce Combos (GLC Mumbai / Symbiosis / DU)', location: 'Mumbai, Pune, Delhi', avgPackage: '₹8–15 LPA', note: 'CS + LL.B. is one of the strongest corporate governance combinations.' }
      ],
      exams: [
        { name: 'ICSI CSEET (CS Executive Entrance Test)', level: 'National (After Class 12)', timeline: 'Jan / May / Jul / Nov' },
        { name: 'ICSI CS Executive & CS Professional', level: 'National Professional', timeline: 'Jun & Dec' },
        { name: 'CUET-UG / MH-CET Law (optional degree pairing)', level: 'National / State', timeline: 'Apr–Jun' }
      ]
    },
    'Cost & Management Accountant (CMA)': {
      colleges: [
        { name: 'ICMAI (Cost & Management Accountancy) + B.Com', location: 'Pan-India', avgPackage: '₹7–12 LPA (PSUs & manufacturing finance)', note: 'Strong placement pipelines across PSUs (ONGC, IOCL, NTPC) and industry.' }
      ],
      exams: [
        { name: 'ICMAI CMA Foundation', level: 'National (After Class 12)', timeline: 'Jun & Dec' },
        { name: 'ICMAI CMA Intermediate & Final', level: 'National Professional', timeline: 'Jun & Dec' }
      ]
    },
    'Actuary & Risk Analyst': {
      colleges: [
        { name: 'IAI / IFoA Actuarial Track + DU / Mumbai / Christ B.Sc. Stats/Actuarial', location: 'Pan-India', avgPackage: '₹10–18 LPA (early papers; ₹30–50+ LPA Fellow Actuary)', note: 'One of the highest-paying quantitative careers in finance & insurance.' },
        { name: 'DSAct / Amity / Christ / Narsee Monjee Actuarial Programmes', location: 'Mumbai, Bengaluru, Delhi NCR', avgPackage: '₹8–14 LPA', note: 'Structured coaching for IAI / IFoA core papers.' }
      ],
      exams: [
        { name: 'ACET (Institute of Actuaries of India)', level: 'National', timeline: 'Multiple windows/year' },
        { name: 'CUET-UG (B.Sc. Statistics / Mathematics / Actuarial)', level: 'National', timeline: 'May–Jun' }
      ]
    },
    'Dentist (BDS / MDS)': {
      colleges: [
        { name: 'Maulana Azad Institute of Dental Sciences (MAIDS)', location: 'New Delhi', avgPackage: '₹7–12 LPA (hospital/clinic); higher post-MDS', note: 'Top government dental institute via NEET-UG.' },
        { name: 'Manipal College of Dental Sciences / KGMU / Nair Dental', location: 'Manipal, Lucknow, Mumbai', avgPackage: '₹6–11 LPA', note: 'Strong clinical case volume and MDS pipelines.' }
      ],
      exams: [
        { name: 'NEET-UG (NTA)', level: 'National (BDS)', timeline: 'May' },
        { name: 'NEET-MDS', level: 'Postgraduate', timeline: 'Post-BDS' }
      ]
    },
    'Pharmacist & Clinical Pharmacologist': {
      colleges: [
        { name: 'ICT Mumbai / NIPER Mohali & Hyderabad', location: 'Mumbai, Mohali, Hyderabad', avgPackage: '₹7–14 LPA (M.Pharm / MS Pharma)', note: 'Premier pharmaceutical sciences & formulation institutes.' },
        { name: 'Jamia Hamdard / Manipal COP / BITS Pilani (B.Pharm)', location: 'Delhi, Manipal, Pilani', avgPackage: '₹5–10 LPA', note: 'Top B.Pharm & Pharm.D programmes.' }
      ],
      exams: [
        { name: 'CUET-UG / State Pharmacy CETs / BITSAT', level: 'National / State (B.Pharm)', timeline: 'Apr–Jun' },
        { name: 'GPAT & NIPER JEE', level: 'Postgraduate (M.Pharm)', timeline: 'May–Jun' }
      ]
    },
    'Veterinary Doctor (BVSc & AH)': {
      colleges: [
        { name: 'IVRI Bareilly / GADVASU Ludhiana / TANUVAS Chennai', location: 'Bareilly, Ludhiana, Chennai', avgPackage: '₹6–11 LPA (Govt Vet / Pharma / Private Practice)', note: 'India’s leading veterinary & animal-sciences universities.' }
      ],
      exams: [
        { name: 'NEET-UG (15% VCI All-India Quota)', level: 'National', timeline: 'May' },
        { name: 'State Veterinary University Counselling / ICAR', level: 'State / National', timeline: 'Jun–Aug' }
      ]
    },
    'Clinical Psychologist & Counsellor': {
      colleges: [
        { name: 'NIMHANS Bengaluru / CIP Ranchi / IHBAS Delhi', location: 'Bengaluru, Ranchi, Delhi', avgPackage: '₹6–12 LPA (RCI-licensed Clinical Practice)', note: 'Premier clinical psychology & mental-health institutions.' },
        { name: 'DU (LSR/North Campus) / TISS Mumbai / Christ University', location: 'Delhi, Mumbai, Bengaluru', avgPackage: '₹5–10 LPA', note: 'Top undergraduate and counselling psychology foundations.' }
      ],
      exams: [
        { name: 'CUET-UG / CUET-PG (Psychology)', level: 'National', timeline: 'Mar–Jun' },
        { name: 'NIMHANS / CIP / RCI-Approved Entrance', level: 'Postgraduate Clinical', timeline: 'Post-MA/M.Sc.' }
      ]
    },
    'Biomedical Engineer': {
      colleges: [
        { name: 'IIT Bombay / IIT Madras / IIT Delhi / IIT Hyderabad', location: 'Mumbai, Chennai, Delhi, Hyderabad', avgPackage: '₹12–20 LPA (MedTech & R&D)', note: 'Leading bioengineering and medical-device research centres.' },
        { name: 'NIT Rourkela / VIT Vellore / Manipal MIT', location: 'Rourkela, Vellore, Manipal', avgPackage: '₹7–13 LPA', note: 'Strong B.Tech Biomedical Engineering programmes.' }
      ],
      exams: [
        { name: 'JEE Main & JEE Advanced / State CETs', level: 'National (B.Tech)', timeline: 'Jan–Jun' },
        { name: 'GATE (Biomedical Engineering — BM)', level: 'Postgraduate', timeline: 'Feb' }
      ]
    }
  };
  const FIELD_OVERRIDES = {
    'Design & Creative': {
      colleges: [
        { name: 'NID Ahmedabad / NID Bengaluru', location: 'Ahmedabad, Bengaluru', avgPackage: '₹10–16 LPA', note: 'Premier product, graphic, animation, and UX design institutes.' },
        { name: 'IIT Bombay (IDC) / IIT Delhi / IIT Guwahati', location: 'Mumbai, Delhi, Guwahati', avgPackage: '₹12–20 LPA', note: 'B.Des & M.Des via UCEED / CEED.' },
        { name: 'NIFT Delhi / Mumbai / Bengaluru', location: 'Pan-India', avgPackage: '₹6–12 LPA', note: 'Leading fashion, communication, and visual design campuses.' }
      ],
      exams: [
        { name: 'UCEED (IITs)', level: 'National (B.Des)', timeline: 'Jan' },
        { name: 'NID DAT (Prelims & Mains)', level: 'National (Design)', timeline: 'Dec–Apr' },
        { name: 'NIFT Entrance / CUET-UG', level: 'National', timeline: 'Feb–May' }
      ]
    },
    'Pure Sciences & Research': {
      colleges: [
        { name: 'IISc Bengaluru', location: 'Bengaluru', avgPackage: 'Research stipends + ₹12–20 LPA (R&D/PhD)', note: 'India’s #1 pure science and interdisciplinary research university.' },
        { name: 'IISER Pune / Kolkata / Mohali / Bhopal', location: 'Pan-India', avgPackage: 'BS-MS fellowships + ₹9–16 LPA', note: 'Premier 5-year BS-MS science research institutes.' },
        { name: 'NISER Bhubaneswar / UM-DAE CEBS', location: 'Bhubaneswar, Mumbai', avgPackage: 'DISHA scholarship + top PhD placements', note: 'Department of Atomic Energy autonomous science institutes.' }
      ],
      exams: [
        { name: 'IISER Aptitude Test (IAT)', level: 'National (BS-MS)', timeline: 'May–Jun' },
        { name: 'NEST (NISER & CEBS)', level: 'National', timeline: 'Jun' },
        { name: 'CUET-UG (B.Sc. Hons)', level: 'National', timeline: 'May–Jun' }
      ]
    },
    'Vocational & Skill Courses': {
      colleges: [
        { name: 'NCVT Government ITIs & NSTI Centres', location: 'Pan-India', avgPackage: 'Stipend apprenticeship + ₹3–6 LPA starting (higher with 6G/PLC)', note: 'Low-fee trade certification with NAPS apprenticeship pathways.' },
        { name: 'State Government Polytechnics', location: 'Pan-India', avgPackage: '₹3.5–7 LPA (or B.Tech lateral entry)', note: '3-year AICTE-approved engineering & technical diplomas.' },
        { name: 'IHM Pusa / IHM Mumbai / IHM Bengaluru (NCHMCT)', location: 'New Delhi, Mumbai, Bengaluru', avgPackage: '₹4.5–9 LPA (hotels & culinary)', note: 'Premier hospitality & culinary management institutes.' }
      ],
      exams: [
        { name: 'State ITI / Polytechnic Entrance (CET)', level: 'State', timeline: 'May–Jul' },
        { name: 'NCHMCT JEE (Hospitality & Culinary)', level: 'National', timeline: 'May' },
        { name: 'NAPS Paid Apprenticeship Portals', level: 'National Skill Track', timeline: 'Year-round' }
      ]
    },
    'Law': {
      colleges: [
        { name: 'NLSIU Bengaluru / NALSAR Hyderabad / NLU Delhi', location: 'Bengaluru, Hyderabad, Delhi', avgPackage: '₹14–19 LPA (law firms); judicial & policy pipelines', note: 'Premier 5-year integrated law universities.' },
        { name: 'WBNUJS Kolkata / NLU Jodhpur / GNLU', location: 'Kolkata, Jodhpur, Gandhinagar', avgPackage: '₹12–16 LPA', note: 'Top National Law Universities via CLAT.' },
        { name: 'Faculty of Law (DU) / GLC Mumbai / Symbiosis Law', location: 'Delhi, Mumbai, Pune', avgPackage: '₹7–13 LPA', note: 'Strong litigation, corporate, and judicial prep alumni.' }
      ],
      exams: [
        { name: 'CLAT (Consortium of NLUs)', level: 'National (5-Year LL.B.)', timeline: 'Dec' },
        { name: 'AILET (NLU Delhi)', level: 'National', timeline: 'Dec' },
        { name: 'SLAT / MH-CET Law / CUET-PG (3-Yr LL.B.)', level: 'University / State', timeline: 'Mar–May' }
      ]
    }
  };

  const el = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (text != null) node.textContent = String(text);
    if (cls) node.className = cls;
    return node;
  };

  function renderRoadmapExplorer(container, roadmapsData, options = {}) {
    if (!container || !roadmapsData || !Array.isArray(roadmapsData.sections)) return;
    const sections = roadmapsData.sections;
    const careerMap = roadmapsData.careerRoadmaps || {};
    const topCareers = Array.isArray(options.topCareers) ? options.topCareers : [];

    // Determine initial career and section from topCareers, options.initialCareerId, or options.initialSectionId.
    let activeCareerId = (options.initialCareerId && careerMap[options.initialCareerId])
      ? options.initialCareerId
      : (topCareers[0]?.id && careerMap[topCareers[0].id] ? topCareers[0].id : null);
    let activeSectionId = activeCareerId
      ? careerMap[activeCareerId].sectionId
      : (sections.some(s => s.id === options.initialSectionId) ? options.initialSectionId : sections[0].id);

    const card = el('section', undefined, 'card roadmap-section');
    const head = el('div', undefined, 'roadmap-section__head');
    head.append(
      el('h2', options.heading || 'Detailed career roadmaps & action plans'),
      el('p', options.subtitle || 'Explore colleges, illustrative packages, entrance exams, core concepts, domains & subdomains, and counsellor Do’s & Don’ts across all four pathways.', 'muted')
    );

    const tabBar = el('div', undefined, 'roadmap-tabs');
    tabBar.setAttribute('role', 'tablist');
    tabBar.setAttribute('aria-label', 'Career roadmap sections');

    const careerBar = el('div', undefined, 'roadmap-career-pills');
    const body = el('div', undefined, 'roadmap-body');

    function careersForSection(sectionId) {
      const matched = topCareers.filter(c => careerMap[c.id]?.sectionId === sectionId);
      if (matched.length) return matched.map(c => ({ id: c.id, title: `${c.rank}. ${c.title}`, matched: true }));
      return Object.values(careerMap)
        .filter(c => c.sectionId === sectionId)
        .map(c => ({ id: c.careerId, title: c.title, matched: false }));
    }

    function renderBody() {
      const section = sections.find(s => s.id === activeSectionId) || sections[0];
      const availableCareers = careersForSection(section.id);
      if (!activeCareerId || careerMap[activeCareerId]?.sectionId !== section.id) {
        activeCareerId = availableCareers[0]?.id || null;
      }
      const career = activeCareerId ? careerMap[activeCareerId] : null;

      // Update tabs in place to preserve focus
      if (!tabBar.childElementCount) {
        for (const sec of sections) {
          const tab = el('button', sec.title, 'roadmap-tab');
          tab.type = 'button';
          tab.dataset.sectionId = sec.id;
          tab.setAttribute('role', 'tab');
          tab.addEventListener('click', () => {
            activeSectionId = sec.id;
            const nextList = careersForSection(sec.id);
            activeCareerId = nextList[0]?.id || null;
            renderBody();
          });
          tabBar.append(tab);
        }
      }
      for (const tab of tabBar.children) {
        tab.setAttribute('aria-selected', String(tab.dataset.sectionId === section.id));
      }

      // Update career pills in place for the active section
      const currentSectionKey = `${section.id}:${availableCareers.map(c => c.id).join(',')}`;
      if (careerBar.dataset.sectionKey !== currentSectionKey) {
        careerBar.dataset.sectionKey = currentSectionKey;
        careerBar.replaceChildren();
        for (const item of availableCareers) {
          const pill = el('button', item.title, 'roadmap-career-pill');
          pill.type = 'button';
          pill.dataset.careerId = item.id;
          pill.addEventListener('click', () => {
            activeCareerId = item.id;
            renderBody();
          });
          careerBar.append(pill);
        }
      }
      for (const pill of careerBar.children) {
        pill.setAttribute('aria-pressed', String(pill.dataset.careerId === activeCareerId));
      }

      body.classList.remove('is-updating');
      void body.offsetWidth;
      body.classList.add('is-updating');
      body.replaceChildren();

      // Section + Career Banner
      const banner = el('div', undefined, 'roadmap-banner');
      banner.append(
        el('p', career ? `${career.field.toUpperCase()} · ${section.title.toUpperCase()}` : section.eyebrow, 'roadmap-banner__eyebrow'),
        el('h3', career ? `${career.title} — ${section.title}` : section.title),
        el('p', career?.starterProject ? `${section.summary} First step: ${career.starterProject}` : section.summary)
      );
      body.append(banner);

      // Class-by-Class Timeline
      const timeline = el('div', undefined, 'roadmap-timeline');
      for (const step of section.timeline || []) {
        const stage = el('div', undefined, 'roadmap-stage');
        stage.append(el('b', step.stage), el('p', step.focus));
        timeline.append(stage);
      }
      body.append(timeline);

      // Row 1: Best Colleges + Entrance Exams
      const row1 = el('div', undefined, 'roadmap-grid');
      const override = (career && CAREER_OVERRIDES[career.title]) || (career ? FIELD_OVERRIDES[career.field] : null);
      const collegesList = override?.colleges || section.bestColleges || [];
      const examsList = override?.exams || section.entranceExams || [];

      const collegeBox = el('div', undefined, 'roadmap-box');
      collegeBox.append(el('h4', 'Top colleges & illustrative packages'));
      const collegesWrap = el('div', undefined, 'roadmap-colleges');
      for (const col of collegesList) {
        const item = el('div', undefined, 'roadmap-college');
        const top = el('div', undefined, 'roadmap-college__top');
        top.append(el('strong', `${col.name} (${col.location})`), el('span', col.avgPackage, 'roadmap-college__pkg'));
        item.append(top, el('small', col.note));
        collegesWrap.append(item);
      }
      collegeBox.append(collegesWrap);

      const examBox = el('div', undefined, 'roadmap-box');
      examBox.append(el('h4', 'Key entrance exams & timelines'));
      const examList = el('ul', undefined, 'roadmap-list');
      for (const ex of examsList) {
        examList.append(el('li', `${ex.name} — ${ex.level} (${ex.timeline})`));
      }
      examBox.append(examList);

      if (career?.coreConcepts?.length) {
        const subhead = el('h4', `Core concepts to strengthen for ${career.title}`);
        subhead.style.marginTop = '18px';
        examBox.append(subhead);
        const conceptList = el('ul', undefined, 'roadmap-list');
        for (const concept of career.coreConcepts) conceptList.append(el('li', concept));
        examBox.append(conceptList);
      }

      row1.append(collegeBox, examBox);
      body.append(row1);

      // Domains & Subdomains
      if (career?.domains?.length) {
        const domainBox = el('div', undefined, 'roadmap-box');
        domainBox.style.marginBottom = '16px';
        domainBox.append(el('h4', `Domains & subdomains in ${career.title}`));
        const domainsWrap = el('div', undefined, 'roadmap-domains');
        for (const dom of career.domains) {
          const domEl = el('div', undefined, 'roadmap-domain');
          domEl.append(el('strong', dom.name));
          const chips = el('div', undefined, 'roadmap-chips');
          for (const sub of dom.subdomains || []) chips.append(el('span', sub, 'roadmap-chip'));
          domEl.append(chips);
          domainsWrap.append(domEl);
        }
        domainBox.append(domainsWrap);
        body.append(domainBox);
      }

      // Do's & Don'ts (combining career-specific + section-level)
      const dosDonts = el('div', undefined, 'roadmap-dos-donts');
      const doBox = el('div', undefined, 'roadmap-do');
      doBox.append(el('h4', 'Pathway Do’s'));
      const doList = el('ul', undefined, 'roadmap-list');
      for (const item of [...(career?.dos || []), ...(section.dos || [])]) doList.append(el('li', item));
      doBox.append(doList);

      const dontBox = el('div', undefined, 'roadmap-dont');
      dontBox.append(el('h4', 'Pathway Don’ts'));
      const dontList = el('ul', undefined, 'roadmap-list');
      for (const item of [...(career?.donts || []), ...(section.donts || [])]) dontList.append(el('li', item));
      dontBox.append(dontList);

      dosDonts.append(doBox, dontBox);
      body.append(dosDonts);

      // 10x Counsellor Extras: Starter Action, Plan B, Scholarships & Reality Check
      const extras = el('div', undefined, 'roadmap-extras');
      const starter = el('div', undefined, 'roadmap-extra');
      starter.append(el('b', '30-day starter action'), el('p', career?.starterProject || section.counsellorInsights?.realityCheck));
      const planB = el('div', undefined, 'roadmap-extra');
      planB.append(el('b', 'Smart Plan B (parallel backup)'), el('p', section.counsellorInsights?.planB || 'Keep a strong undergraduate backup alongside competitive exams.'));
      const aid = el('div', undefined, 'roadmap-extra');
      aid.append(el('b', 'Scholarships & reality check'), el('p', `${section.counsellorInsights?.scholarships || ''} ${section.counsellorInsights?.realityCheck || ''}`.trim()));
      extras.append(starter, planB, aid);
      body.append(extras);

      if (roadmapsData.disclaimer) {
        body.append(el('p', roadmapsData.disclaimer, 'roadmap-disclaimer'));
      }
    }

    card.append(head, tabBar, careerBar, body);
    container.append(card);
    renderBody();
    return card;
  }

  return { renderRoadmapExplorer };
});
