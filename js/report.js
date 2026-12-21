(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const root = $('#report'), status = $('#status'), emailButton = $('#emailReport');
  const consent = $('#emailConsent'), consentLabel = $('#emailConsentLabel'), emailStatus = $('#emailStatus');
  const id = new URLSearchParams(location.search).get('id');
  const labels = { realistic:'Hands-on interests', investigative:'Curiosity & analysis', artistic:'Creative expression', social:'Helping & teaching', enterprising:'Initiative & influence', conventional:'Organisation & detail', reasoning:'Reasoning', numerical:'Numerical thinking', verbal:'Verbal reasoning', spatial:'Spatial thinking', empathy:'Empathy', teamwork:'Teamwork', leadership:'Leadership', adaptability:'Adaptability', timeManagement:'Planning & time management', confidence:'Confidence', values:'Values' };
  const workStyleKeys = ['empathy','teamwork','leadership','adaptability','timeManagement','confidence'];
  const ideas = {
    realistic:'Try a small build, repair, lab activity, or hands-on project and note what you enjoy.',
    investigative:'Choose a question you like, compare two reliable explanations, and write what the evidence supports.',
    artistic:'Make a poster, sketch, short video, or presentation that explains an idea in your own style.',
    social:'Explain a topic to a classmate or help someone practise a skill.',
    enterprising:'Plan a small school or community activity, set one goal, and invite others to take part.',
    conventional:'Organise your notes or a study plan, then check whether the structure helps you use the information.',
    empathy:'Practise listening without interrupting, then summarise what the other person said before responding.',
    teamwork:'Take one defined role in a group task and ask teammates what helped the collaboration.',
    leadership:'Help a group agree on a goal and next steps while making room for everyone’s ideas.',
    adaptability:'When a first approach stalls, try one alternative and reflect on what changed.',
    timeManagement:'Break one assignment into short steps, schedule the first step, and review your plan.',
    confidence:'Share one idea in a low-pressure setting and ask for specific, kind feedback.',
    reasoning:'Work through a short logic puzzle and explain each step you used.',
    numerical:'Practise a few age-appropriate number problems and show your working clearly.',
    verbal:'Read a short passage, summarise its main point, and identify the evidence for it.',
    spatial:'Try a diagram, map, or shape activity and describe how you pictured the changes.'
  };
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = String(text); if (cls) n.className = cls; return n; };
  const name = key => labels[key] || String(key || '').replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase());
  function card(title, copy) { const n = el('section', undefined, 'card'); n.append(el('h2', title)); if (copy) n.append(el('p', copy, 'muted')); return n; }
  function profileCard(profile) {
    const section = card('Your interest and work-style profile', 'Scores reflect your self-reported answers. They are not grades, ability measurements, or a fixed label.');
    const rows = Object.entries(profile || {}), available = rows.filter(([, v]) => Number.isFinite(v));
    if (!available.length) { section.append(el('p', 'Not enough profile answers were saved to show this snapshot.', 'muted')); return section; }
    available.sort((a,b) => b[1]-a[1]);
    for (const [key, value] of available) {
      const row = el('div', undefined, 'profile-row'), heading = el('div', undefined, 'trait-heading'), bar = el('div', undefined, 'bar'), fill = el('i');
      heading.append(el('b', name(key)), el('span', `${value} / 100`));
      fill.style.width = `${Math.max(0, Math.min(100, value))}%`; bar.setAttribute('role','img'); bar.setAttribute('aria-label',`${name(key)} reflection score ${value} out of 100`); bar.append(fill); row.append(heading,bar); section.append(row);
    }
    const missing = rows.filter(([,v]) => v === null).map(([k]) => name(k));
    if (missing.length) section.append(el('p', `Not enough data for: ${missing.join(', ')}.`, 'muted data-note'));
    return section;
  }
  function knowledgeCard(knowledge) {
    const section = card('Knowledge checks', 'These practice checks are shown separately from your interest profile. They are not an exam grade.');
    const entries = Object.entries(knowledge || {});
    if (!entries.length) { section.append(el('p','No knowledge-check scores were saved.','muted')); return section; }
    for (const [skill,item] of entries) {
      const row = el('div',undefined,'knowledge-row'), heading = el('div',undefined,'trait-heading');
      const total = Number(item?.total)||0, correct = Number(item?.correct)||0;
      heading.append(el('b',name(skill)),el('span',total?`${correct} of ${total} correct`:'Not enough data')); row.append(heading);
      if (total && Number.isFinite(item.accuracy)) { const bar=el('div',undefined,'bar'),fill=el('i'); fill.style.width=`${Math.max(0,Math.min(100,item.accuracy))}%`; bar.setAttribute('role','img'); bar.setAttribute('aria-label',`${name(skill)}: ${item.accuracy}% of answered questions correct`); bar.append(fill); row.append(bar); }
      section.append(row);
    }
    return section;
  }
  function workStyleCard(profile) {
    const section=card('A reflection on your working style','This is a reading of your answers, not a personality diagnosis. Keep what feels accurate; you know yourself best.');
    const measured=workStyleKeys.filter(key=>Number.isFinite(profile?.[key])).map(key=>[key,profile[key]]).sort((a,b)=>b[1]-a[1]);
    const columns=el('div',undefined,'workstyle-reading');
    const strengths=el('div',undefined,'workstyle-note');
    strengths.append(el('h3','What may come naturally'));
    const leading=measured.filter(([,score])=>score>=60).slice(0,2);
    if(leading.length){
      const names=leading.map(([key])=>name(key));
      strengths.append(el('p',`Your strongest self-ratings are ${names.join(' and ').toLowerCase()}. These may be habits you can draw on when studying, working with others, or choosing a project.`));
      strengths.append(el('p',leading.map(([key])=>`${name(key)}: ${ideas[key]}`).join(' '),'muted'));
    } else if(measured.length){
      strengths.append(el('p','Your answers do not show one clear standout in these work-style habits yet. That is normal; preferences often become clearer through experience.'));
    } else strengths.append(el('p','There is not enough data to reflect on your work-style answers yet.'));
    const growth=el('div',undefined,'workstyle-note');
    growth.append(el('h3','One area to practise'));
    const lowest=measured.slice().sort((a,b)=>a[1]-b[1])[0];
    if(lowest&&lowest[1]<60){
      const [key]=lowest;
      growth.append(el('p',`You gave ${name(key).toLowerCase()} a lower self-rating today. Treat that as a practice opportunity, not a flaw.`));
      growth.append(el('p',ideas[key]||'Choose one small, low-pressure activity and notice what helps.','muted'));
    } else if(measured.length && measured[0][1]-measured[measured.length-1][1] <= 15){
      growth.append(el('p','Your ratings across these habits sit in a similar range. Pick one you want to strengthen for a current goal, then practise it in a small way.'));
    } else if(lowest){
      growth.append(el('p','You rated each of these habits positively overall. Pick one you want to strengthen for a current goal, then practise it in a small way.'));
    } else growth.append(el('p','Complete more work-style questions to get a useful reflection here.'));
    columns.append(strengths,growth); section.append(columns);
    return section;
  }
  function practiceCard(profile,knowledge) {
    const section=card('A practical next step','Use one small activity to turn your reflection into something you can try this week.');
    const choices=workStyleKeys.filter(key=>Number.isFinite(profile?.[key])).map(key=>[key,profile[key]]).sort((a,b)=>a[1]-b[1]).filter(([,score])=>score<60).slice(0,2);
    const knowledgeChoices=Object.entries(knowledge||{}).filter(([,v])=>Number(v?.total)>0&&Number.isFinite(v?.accuracy)).sort((a,b)=>a[1].accuracy-b[1].accuracy).slice(0,2);
    const list=el('ul',undefined,'practice-list');
    for(const [key] of [...choices,...knowledgeChoices]) if(ideas[key]) list.append(el('li',`${name(key)} — ${ideas[key]}`));
    if(!list.childElementCount) section.append(el('p','Complete more questions to receive relevant practice ideas.','muted')); else section.append(list);
    return section;
  }
  function careersCard(careers, savedIds = new Set()) {
    const section=card('Career paths to explore','Ranked ideas based on how your interests connect with each path. Use them as starting points for research and discussion.');
    if(!careers?.length){section.append(el('p','Not enough interest answers were available for a ranked match. You can review this result after completing more questions.','muted'));return section;}
    for(const career of careers){
      const item=el('article',undefined,'career'),details=el('div');
      details.append(el('b',`${career.rank}. ${career.title}`),el('div',career.field,'muted'));
      if(career.why) details.append(el('p',career.why));
      for(const [heading,values] of [['Courses to investigate',career.courses],['Subjects to review',career.subjects],['Possible next steps',career.nextSteps]]) if(Array.isArray(values)&&values.length) details.append(el('small',`${heading}: ${values.slice(0,3).join(' · ')}`));
      if(career.eligibility) details.append(el('small',`Eligibility: ${career.eligibility}`));
      if(career.exams) details.append(el('small',`Admissions: ${career.exams}`));
      const side=el('div',undefined,'career-actions');
      side.append(el('span',career.match||'Worth exploring','match'));
      if(career.id){
        let isSaved=savedIds.has(career.id);
        const saveBtn=el('button',isSaved?'Saved ✓':'Save career','save-career-btn');
        saveBtn.type='button';
        saveBtn.setAttribute('aria-pressed',String(isSaved));
        saveBtn.addEventListener('click',async()=>{
          saveBtn.disabled=true;
          try{
            const res=await fetch(isSaved?`/api/saved-careers/${encodeURIComponent(career.id)}`:'/api/saved-careers',{
              method:isSaved?'DELETE':'POST',
              headers:{'Content-Type':'application/json'},
              credentials:'same-origin',
              body:isSaved?undefined:JSON.stringify({careerId:career.id})
            });
            if(res.ok){isSaved=!isSaved;saveBtn.textContent=isSaved?'Saved ✓':'Save career';saveBtn.setAttribute('aria-pressed',String(isSaved));}
          }finally{saveBtn.disabled=false;}
        });
        side.append(saveBtn);
      }
      item.append(details,side); section.append(item);
    }
    return section;
  }
  function answerReview(checks,questions) {
    const section=card('Knowledge answer review','Only questions with an answer key are marked correct or incorrect. Reflection questions do not have right or wrong answers.');
    if(!checks?.length){section.append(el('p','No answer-key questions were answered in this saved assessment.','muted'));return section;}
    const byId=new Map((questions||[]).map(q=>[q.id,q])), list=el('div',undefined,'answer-list');
    for(const check of checks){
      const q=byId.get(check.id); if(!q) continue;
      const item=el('article',undefined,`answer-item ${check.correct?'is-correct':'is-incorrect'}`), heading=el('div',undefined,'answer-heading');
      heading.append(el('b',`${name(check.skill)} · ${check.correct?'Correct':'Review this answer'}`));
      item.append(heading,el('p',q.text),el('p',`Your answer: ${q.options?.[check.answer]??'Not recorded'}`,'answer-response'));
      if(!check.correct) item.append(el('p',`Answer key: ${q.options?.[check.expected]??'Unavailable'}`,'answer-key'));
      list.append(item);
    }
    if(list.childElementCount) section.append(list); else section.append(el('p','The saved answer review does not match the current question bank. Your overall result remains saved.','muted'));
    return section;
  }
  async function load(){
    if(!id||!/^\d+$/.test(id)) throw Error('This report link is missing a valid assessment ID. Open the report from your dashboard.');
    const [response,qResponse,rResponse,sResponse]=await Promise.all([fetch(`/api/tests/${encodeURIComponent(id)}`,{credentials:'same-origin',headers:{Accept:'application/json'}}),fetch('/data/questions.json',{credentials:'same-origin',headers:{Accept:'application/json'}}),fetch('/data/roadmaps.json',{credentials:'same-origin',headers:{Accept:'application/json'}}),fetch('/api/saved-careers',{credentials:'same-origin',headers:{Accept:'application/json'}})]);
    const data=await response.json().catch(()=>({})); if(!response.ok) throw Error(data.error||'Could not load this report. Sign in and open it from your dashboard.');
    const test=data.test; if(!test||test.status!=='completed'||!test.result) throw Error('This assessment is not complete yet. Resume it from your dashboard to finish the report.');
    const qData=qResponse.ok?await qResponse.json().catch(()=>({})):{}; const rData=rResponse.ok?await rResponse.json().catch(()=>null):null; const sData=sResponse.ok?await sResponse.json().catch(()=>({})):{}; const savedIds=new Set((sData.careers||[]).map(c=>c.career_id)); const result=test.result,checks=Array.isArray(result.answerChecks)?result.answerChecks:[];
    root.replaceChildren(); const summary=el('section',undefined,'report-summary');
    const answered=test.counts?.answered??result.counts?.answered??0,total=result.counts?.total??window.PathPrismConfig?.assessmentQuestionCount;
    summary.append(el('span',`${answered} of ${total} questions answered`,'report-eyebrow'),el('h2','A clearer picture of how you learn and work'),el('p','Your answers can reveal patterns worth exploring: what draws your interest, how you approach tasks, and one practical habit to strengthen. Use this as a starting point, not a fixed label.'));
    const grid=el('div',undefined,'grid'); grid.append(profileCard(result.profile),knowledgeCard(result.knowledge));
    root.append(summary,workStyleCard(result.profile),practiceCard(result.profile,result.knowledge),grid,careersCard(result.topCareers,savedIds));
    if(rData && window.PathPrismRoadmaps){window.PathPrismRoadmaps.renderRoadmapExplorer(root,rData,{topCareers:result.topCareers,heading:'Your personalized career roadmaps',subtitle:'Jump between your matched career options or explore all four pathway sections for colleges, illustrative packages, entrance exams, core concepts, domains, and Do’s & Don’ts.'});}
    root.append(answerReview(checks,qData.questions));
    status.textContent='Your saved report is ready.'; consentLabel.hidden=false; emailButton.hidden=false; emailButton.disabled=true;
    consent.addEventListener('change',()=>{emailButton.disabled=!consent.checked;});
  }
  emailButton?.addEventListener('click',async()=>{
    if(!consent?.checked||!id)return; emailButton.disabled=true; emailButton.textContent='Sending report…'; emailStatus.textContent='';
    try{const response=await fetch(`/api/tests/${encodeURIComponent(id)}/email-report`,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},credentials:'same-origin',body:JSON.stringify({reportConsent:true})});const data=await response.json().catch(()=>({}));if(!response.ok)throw Error(data.error||'Could not send the report. Your saved result is still available.');emailStatus.textContent=data.message||'The mail provider accepted your report email request. Delivery is not confirmed; check your inbox and spam folder.';emailButton.textContent='Email request accepted';consent.disabled=true;}
    catch(error){emailStatus.textContent=error.message;emailButton.textContent='Try sending again';emailButton.disabled=false;}
  });
  $('#printReport')?.addEventListener('click',()=>window.print());
  $('#backHome')?.addEventListener('click',()=>{location.href='/';});
  load().then(()=>{if(new URLSearchParams(location.search).get('print')==='1')setTimeout(()=>window.print(),500)}).catch(error=>{status.textContent=error.message;root.replaceChildren();});
})();
