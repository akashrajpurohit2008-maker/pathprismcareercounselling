const questions = [
  { text: 'When you meet a new challenge, what do you most enjoy doing?', answers: [['Break it into steps and look for a logical solution.', 'science'], ['Find the people, numbers, or opportunities behind it.', 'commerce'], ['Work with a team toward a shared goal.', 'army'], ['Understand how to help someone or solve a health question.', 'medicine']] },
  { text: 'Which school task would you choose first?', answers: [['Build a model, write code, or test an idea.', 'science'], ['Plan a small business or track a budget.', 'commerce'], ['Organise a group activity and keep everyone moving.', 'army'], ['Explore biology, health, or how the body works.', 'medicine']] },
  { text: 'What kind of problem would keep you curious?', answers: [['How can we make a device or system work better?', 'science'], ['Why do some ideas grow into successful businesses?', 'commerce'], ['How can people respond calmly under pressure?', 'army'], ['What helps people stay healthy and recover?', 'medicine']] },
  { text: 'Which setting sounds most interesting to learn about?', answers: [['A lab, workshop, or technology studio.', 'science'], ['A company, market, or finance team.', 'commerce'], ['A service team with clear roles and shared responsibility.', 'army'], ['A clinic, hospital, or life-sciences lab.', 'medicine']] },
  { text: 'What would you like your work to make possible?', answers: [['Create useful tools, structures, or new technology.', 'science'], ['Help organisations make thoughtful decisions with resources.', 'commerce'], ['Contribute to public service and team readiness.', 'army'], ['Support health, care, or medical discovery.', 'medicine']] }
];
const paths = {
  science: { label: 'Science & technology', detail: 'Your answers leaned toward solving, testing, and understanding how systems work. Explore engineering, computing, and related courses.' },
  commerce: { label: 'Commerce & finance', detail: 'Your answers leaned toward planning, resources, and how organisations grow. Explore accounting, economics, business, and finance.' },
  army: { label: 'Army & public service', detail: 'Your answers leaned toward teamwork, responsibility, and shared goals. Explore service roles and check official entry requirements carefully.' },
  medicine: { label: 'MBBS & doctorate routes', detail: 'Your answers leaned toward health, biology, and supporting people. Explore medical and life-science routes and verify current admissions rules.' }
};
let index = 0, choice = null;
const scores = { science: 0, commerce: 0, army: 0, medicine: 0 };
const question = document.querySelector('#question'), options = document.querySelector('#options'), next = document.querySelector('#next');
const progress = document.querySelector('.progress'), hint = document.querySelector('#previewHint');
function render() {
  question.textContent = questions[index].text;
  document.querySelector('#questionNo').textContent = String(index + 1);
  document.querySelector('#bar').style.width = `${((index + 1) / questions.length) * 100}%`;
  progress.setAttribute('aria-valuenow', String(index + 1)); options.replaceChildren(); choice = null; hint.textContent = '';
  next.disabled = true; next.textContent = 'Choose an answer';
  questions[index].answers.forEach(([label, path]) => {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'option'; button.textContent = label; button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => {
      options.querySelectorAll('.option').forEach(option => { option.classList.remove('selected'); option.setAttribute('aria-pressed', 'false'); });
      button.classList.add('selected'); button.setAttribute('aria-pressed', 'true'); choice = path; next.disabled = false;
      next.textContent = index === questions.length - 1 ? 'See my preview result' : 'Next question'; hint.textContent = 'Answer selected. Continue when you are ready.';
    });
    options.appendChild(button);
  });
}
function showResult() {
  index = questions.length;
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const matches = ranked.filter(([, score]) => score === ranked[0][1]).slice(0, 2);
  question.textContent = matches.length > 1 ? 'A couple of directions to explore' : 'A direction to explore';
  const result = document.createElement('div'); result.className = 'preview-result';
  const title = document.createElement('strong'); title.textContent = matches.map(([key]) => paths[key].label).join(' · '); result.appendChild(title);
  matches.forEach(([key]) => { const detail = document.createElement('p'); detail.textContent = paths[key].detail; result.appendChild(detail); });
  const note = document.createElement('p'); note.textContent = `This is a brief reflection based on ${window.PathPrismConfig?.previewQuestionCount ?? questions.length} choices, not a validated assessment or a recommendation to choose one career.`; result.appendChild(note);
  options.replaceChildren(result); document.querySelector('#questionNo').textContent = '5'; document.querySelector('#bar').style.width = '100%'; progress.setAttribute('aria-valuenow', '5'); hint.textContent = '';
  next.disabled = false; next.textContent = 'Start the full assessment'; next.onclick = () => window.startFullTest?.();
}
next.addEventListener('click', () => {
  if (index >= questions.length || !choice) return;
  scores[choice] += 1;
  if (index < questions.length - 1) { index += 1; render(); } else showResult();
});
render();




