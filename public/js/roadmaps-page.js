(() => {
  'use strict';
  const root = document.querySelector('#roadmapsRoot');
  const status = document.querySelector('#status');
  const params = new URLSearchParams(location.search);
  const initialSectionId = params.get('section') || undefined;
  const initialCareerId = params.get('career') || undefined;
  fetch('/data/roadmaps.json', { credentials: 'same-origin', headers: { Accept: 'application/json' } })
    .then(response => {
      if (!response.ok) throw Error('Could not load career roadmaps.');
      return response.json();
    })
    .then(data => {
      status.textContent = 'Select a pathway section and career option below to inspect colleges, entrance exams, core concepts, domains, and Do’s & Don’ts.';
      window.PathPrismRoadmaps?.renderRoadmapExplorer(root, data, {
        initialSectionId,
        initialCareerId,
        heading: 'Explore all four career roadmap sections',
        subtitle: 'Choose a section tab and any career to see top Indian colleges, illustrative packages, entrance exams, core concepts, subdomains, and counsellor Do’s & Don’ts.'
      });
    })
    .catch(error => {
      status.textContent = error.message || 'Could not load career roadmaps.';
    });
})();
