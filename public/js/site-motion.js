/*
  PathPrism motion system
  Reusable hooks: .reveal for one element, .stagger for a group of direct children.
  Uses only opacity and transform; each element reveals once.
*/
(() => {
  // Motion remains available if an older local server misses the config route.
  const siteConfig = window.PathPrismConfig || {
    previewQuestionCount: 5,
    assessmentQuestionCount: 45,
    pathwayCount: 4
  };
  const root = document.documentElement;
  const header = document.querySelector("#siteNav");
  const toggle = document.querySelector("#menuToggle");
  const menu = document.querySelector("#mobileMenu");
  const hero = document.querySelector(".hero");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let scrollFrame = 0;

  // Route roadmap links explicitly on an unmodified primary click. This keeps
  // the in-page roadmap transition reliable while preserving open-in-new-tab.
  document.addEventListener("click", event => {
    const link = event.target instanceof Element ? event.target.closest(".path-roadmap-link") : null;
    if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    window.location.assign(link.href);
  }, true);

  const motionCss = [
    ".reveal{transition:opacity .58s cubic-bezier(.22,.88,.24,1),transform .58s cubic-bezier(.22,.88,.24,1);transition-delay:calc(var(--stagger-index,0)*55ms)}",
    ".reveal:not(.is-visible){opacity:0;transform:translate3d(0,24px,0)}.reveal.is-visible{opacity:1;transform:translate3d(0,0,0)}.path-card.reveal:not(.is-visible){transform:translate3d(-24px,0,0)}.quiz.reveal:not(.is-visible){transform:translate3d(24px,0,0)}.template-card.reveal:not(.is-visible){transform:translate3d(0,20px,0) scale(.985)}",
    ".section-reveal{transition:opacity .58s cubic-bezier(.22,.88,.24,1),transform .58s cubic-bezier(.22,.88,.24,1)}.section-reveal:not(.is-visible){opacity:0;transform:translate3d(0,20px,0)}.section-reveal.is-visible{opacity:1;transform:translate3d(0,0,0)}",
    ".journey{position:relative;display:grid;grid-template-columns:minmax(0,.72fr) minmax(0,1.28fr);gap:clamp(28px,7vw,100px);align-items:start;margin-top:82px;padding:clamp(28px,5vw,50px);border:1px solid var(--line);border-radius:var(--radius-card);background:var(--surface);box-shadow:0 16px 42px rgba(7,26,53,.06)}.journey__intro p{max-width:34ch;margin:0;color:var(--ink-soft);font-size:14px;line-height:1.7}.journey__eyebrow{margin:0 0 12px;color:var(--teal);font-size:12px;font-weight:800;letter-spacing:.09em}.journey h3{max-width:9ch;margin:0 0 16px;color:var(--ink);font:400 clamp(31px,4vw,47px)/1.03 var(--serif);letter-spacing:-.04em}",
    ".journey-stats{display:flex;flex-wrap:wrap;gap:14px;margin-top:28px}.journey-stat{min-width:100px;padding:12px 13px;border-left:2px solid var(--gold);background:var(--surface-soft)}.journey-stat b{display:block;color:var(--ink);font:400 30px/1 var(--serif)}.journey-stat span{display:block;margin-top:5px;color:var(--ink-soft);font-size:11px;font-weight:800;line-height:1.35}",
    ".journey-list{position:relative;display:grid;gap:0;margin:0;padding:2px 0 2px 42px;list-style:none}.journey-list::before{position:absolute;z-index:0;top:12px;bottom:12px;left:13px;width:1px;background:var(--line);content:''}.journey-list::after{position:absolute;z-index:1;top:12px;bottom:12px;left:13px;width:2px;transform:scaleY(0);transform-origin:top;background:var(--teal);content:'';transition:transform .76s cubic-bezier(.22,.88,.24,1)}.journey.is-visible .journey-list::after{transform:scaleY(1)}",
    ".journey-step{position:relative;z-index:2;min-height:118px;padding:0 0 24px}.journey-step:last-child{min-height:0;padding-bottom:0}.journey-step::before{position:absolute;top:4px;left:-42px;display:grid;width:28px;height:28px;place-items:center;border:1px solid var(--line);border-radius:50%;background:var(--surface);color:var(--teal);font-size:11px;font-weight:800;content:attr(data-step)}.journey-step h4{margin:0 0 6px;color:var(--ink);font-size:18px;letter-spacing:-.025em}.journey-step p{max-width:47ch;margin:0;color:var(--ink-soft);font-size:13px;line-height:1.65}",
    "@media(max-width:760px){.journey{grid-template-columns:1fr;margin-top:54px;padding:26px 22px}.journey h3{max-width:12ch}.journey-list{padding-left:38px}.journey-list::before,.journey-list::after{left:12px}.journey-step::before{left:-38px}.journey-stat{flex:1;min-width:0}}@media(prefers-reduced-motion:reduce){.reveal,.reveal:not(.is-visible),.reveal.is-visible,.section-reveal,.section-reveal:not(.is-visible),.section-reveal.is-visible{opacity:1;transform:none;transition:none}.journey-list::after{transform:scaleY(1);transition:none}}"
  ].join("");

  function installMotionStyles() {
    if (document.querySelector("#pathprismMotionStyles")) return;
    const style = document.createElement("style");
    style.id = "pathprismMotionStyles";
    style.textContent = motionCss;
    document.head.append(style);
  }

  function buildVerticalTimeline() {
    const host = document.querySelector("#benefits .wrap");
    if (!host || document.querySelector("#journey")) return;
    const timeline = document.createElement("section");
    timeline.id = "journey";
    timeline.className = "journey reveal";
    timeline.setAttribute("aria-labelledby", "journeyTitle");
    timeline.innerHTML = [
      '<div class="journey__intro"><p class="journey__eyebrow">How PathPrism works</p><h3 id="journeyTitle">Four deliberate steps.</h3><p>A vertical route from first reflection to a practical next action. Move through it at your own pace.</p>',
      '<div class="journey-stats" aria-label="PathPrism at a glance"><div class="journey-stat"><b data-counter="' + siteConfig.previewQuestionCount + '">' + siteConfig.previewQuestionCount + '</b><span>preview questions</span></div><div class="journey-stat"><b data-counter="' + siteConfig.assessmentQuestionCount + '">' + siteConfig.assessmentQuestionCount + '</b><span>full assessment questions</span></div><div class="journey-stat"><b data-counter="' + siteConfig.pathwayCount + '">' + siteConfig.pathwayCount + '</b><span>pathways to explore</span></div></div></div>',
      '<ol class="journey-list stagger" aria-label="Career exploration steps">',
      '<li class="journey-step" data-step="01"><h4>Assess</h4><p>Start with a short, low-pressure reflection on how you approach challenges and learning.</p></li>',
      '<li class="journey-step" data-step="02"><h4>Explore</h4><p>Compare study areas and careers with the interests and strengths that may connect to them.</p></li>',
      '<li class="journey-step" data-step="03"><h4>Decide</h4><p>Use the report as a conversation starter—not a verdict—then choose which possibilities deserve attention.</p></li>',
      '<li class="journey-step" data-step="04"><h4>Apply</h4><p>Review official routes, preparation ideas, entrance information, and the next small action you can take.</p></li></ol>'
    ].join("");
    host.append(timeline);
  }

  function updateScrollState() {
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const progress = Math.min(1, window.scrollY / max);
    if (header) {
      header.classList.toggle("scrolled", window.scrollY > 32);
      header.style.setProperty("--scroll-progress", progress * 100 + "%");
    }
    if (hero) {
      const heroRange = Math.max(1, hero.offsetHeight - window.innerHeight);
      const heroProgress = Math.min(1, Math.max(0, -hero.getBoundingClientRect().top / heroRange));
      hero.style.setProperty("--hero-progress", heroProgress.toFixed(4));
    }
  }

  function scheduleScroll() {
    if (scrollFrame || reduced) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0;
      updateScrollState();
    });
  }

  function closeMenu({ restoreFocus = false } = {}) {
    if (!toggle || !menu) return;
    menu.hidden = true;
    header?.classList.remove("menu-open");
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "Open menu");
    if (restoreFocus) toggle.focus();
  }

  function animateCounter(node) {
    const total = Number(node.dataset.counter || 0);
    const started = performance.now();
    const duration = 680;
    const tick = now => {
      const progress = Math.min(1, (now - started) / duration);
      node.textContent = Math.round(total * (1 - Math.pow(1 - progress, 3))).toLocaleString("en-IN");
      if (progress < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function activateReveals() {
    document.querySelectorAll(".benefits,.path-list,.path-details,.stagger").forEach(group => {
      [...group.children].forEach((child, index) => {
        child.classList.add("reveal");
        child.style.setProperty("--stagger-index", index);
      });
    });
    document.querySelectorAll(".hero-copy,.pathway-stage,.section-head,.approach-row,.offer-panel,.assessment-copy,.quiz,.final-cta .wrap,.journey").forEach(item => item.classList.add("reveal"));
    const items = [...document.querySelectorAll(".reveal,.section-reveal")];
    if (reduced || !("IntersectionObserver" in window)) {
      items.forEach(item => item.classList.add("is-visible"));
      document.querySelectorAll("[data-counter]").forEach(node => { node.textContent = Number(node.dataset.counter).toLocaleString("en-IN"); });
      return;
    }
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        entry.target.querySelectorAll("[data-counter]").forEach(animateCounter);
        observer.unobserve(entry.target);
      });
    }, { threshold: .14, rootMargin: "0px 0px -7%" });
    items.forEach(item => observer.observe(item));
  }

  function setupPathwayIndicator() {
    const list = document.querySelector(".path-list");
    const rows = [...(list?.querySelectorAll(".path-card") || [])];
    if (!list || !rows.length) return;

    let activeRow = null;
    let interactionActive = false;
    let pathwayFrame = 0;
    const findRow = target => target instanceof Element ? target.closest(".path-card") : null;
    const hide = () => {
      activeRow?.classList.remove("is-path-active");
      activeRow = null;
      list.classList.remove("has-active-path");
    };
    const activate = row => {
      if (!row || !list.contains(row)) return;
      if (activeRow === row && list.classList.contains("has-active-path")) return;
      activeRow?.classList.remove("is-path-active");
      activeRow = row;
      row.classList.add("is-path-active");
      list.classList.add("has-active-path");
    };
    const focusedRow = () => list.querySelector(".path-card:focus-within");

    list.addEventListener("pointerover", event => {
      if (event.pointerType === "touch") return;
      const row = findRow(event.target);
      if (row) { interactionActive = true; activate(row); }
    });
    list.addEventListener("pointerleave", () => {
      const focused = focusedRow();
      interactionActive = Boolean(focused);
      if (focused) activate(focused);
      else schedulePathwaySync();
    });
    list.addEventListener("focusin", event => { interactionActive = true; activate(findRow(event.target)); });
    list.addEventListener("focusout", event => {
      const nextRow = findRow(event.relatedTarget);
      if (nextRow) { activate(nextRow); return; }
      requestAnimationFrame(() => {
        const focused = focusedRow();
        interactionActive = Boolean(focused || list.matches(":hover"));
        if (focused) activate(focused);
        else if (!interactionActive) schedulePathwaySync();
      });
    });
    function syncPathwayToViewport() {
      pathwayFrame = 0;
      if (interactionActive) return;
      const listRect = list.getBoundingClientRect();
      if (listRect.bottom <= 0 || listRect.top >= window.innerHeight) { hide(); return; }
      const center = window.innerHeight / 2;
      const visibleRows = rows.filter(row => {
        const rect = row.getBoundingClientRect();
        return rect.bottom > 0 && rect.top < window.innerHeight;
      });
      const current = visibleRows.sort((a, b) => {
        const distance = row => Math.abs(row.getBoundingClientRect().top + row.offsetHeight / 2 - center);
        return distance(a) - distance(b);
      })[0];
      if (current) activate(current);
      else hide();
    }
    function schedulePathwaySync() {
      if (!pathwayFrame) pathwayFrame = requestAnimationFrame(syncPathwayToViewport);
    }
    window.addEventListener("scroll", schedulePathwaySync, { passive: true });
    window.addEventListener("resize", schedulePathwaySync, { passive: true });
    schedulePathwaySync();
  }

  function setupScrollFlow() {
    const selectors = [
      [".hero", ".hero-inner"],
      ["#benefits", "#benefits > .wrap"],
      ["#pathways", "#pathways > .wrap"],
      ["#approach", "#approach > .wrap"],
      [".offer", ".offer > .wrap"],
      ["#assessment", "#assessment > .assessment-wrap"],
      [".final-cta", ".final-cta > .wrap"]
    ];
    const scenes = selectors.map(([sectionSelector, surfaceSelector]) => ({
      section: document.querySelector(sectionSelector),
      surface: document.querySelector(surfaceSelector)
    })).filter(scene => scene.section && scene.surface);
    if (reduced || scenes.length < 2) return;

    document.body.classList.add("scroll-flow");
    let activeIndex = -1;
    let frame = 0;
    const setActive = index => {
      if (index === activeIndex) return;
      activeIndex = index;
      scenes.forEach((scene, i) => {
        scene.surface.dataset.scrollState = i < index ? "exit" : i === index ? "active" : "enter";
      });
    };
    const syncActiveScene = () => {
      frame = 0;
      const center = window.innerHeight * 0.5;
      const nearest = scenes.map((scene, index) => ({
        index,
        distance: Math.abs(scene.section.getBoundingClientRect().top + scene.section.offsetHeight * 0.5 - center)
      })).sort((a, b) => a.distance - b.distance)[0];
      if (nearest) setActive(nearest.index);
    };
    const scheduleSync = () => {
      if (!frame) frame = requestAnimationFrame(syncActiveScene);
    };

    syncActiveScene();
    window.addEventListener("scroll", scheduleSync, { passive: true });
    window.addEventListener("resize", scheduleSync, { passive: true });
  }

  installMotionStyles();
  buildVerticalTimeline();
  activateReveals();
  setupPathwayIndicator();
  setupScrollFlow();
  toggle?.addEventListener("click", () => {
    if (!menu) return;
    const opening = menu.hidden;
    menu.hidden = !opening;
    header?.classList.toggle("menu-open", opening);
    toggle.setAttribute("aria-expanded", String(opening));
    toggle.setAttribute("aria-label", opening ? "Close menu" : "Open menu");
    if (opening) menu.querySelector("a")?.focus();
  });
  menu?.querySelectorAll("a").forEach(link => link.addEventListener("click", () => closeMenu()));
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && menu && !menu.hidden) closeMenu({ restoreFocus: true });
  });
  if (!reduced) {
    window.addEventListener("scroll", scheduleScroll, { passive: true });
    window.addEventListener("resize", scheduleScroll, { passive: true });
    hero?.addEventListener("pointermove", event => {
      const rect = hero.getBoundingClientRect();
      root.style.setProperty("--pointer-x", (((event.clientX - rect.left) / rect.width - .5) * 16).toFixed(1) + "px");
      root.style.setProperty("--pointer-y", (((event.clientY - rect.top) / rect.height - .5) * 12).toFixed(1) + "px");
    }, { passive: true });
    hero?.addEventListener("pointerleave", () => {
      root.style.setProperty("--pointer-x", "0px");
      root.style.setProperty("--pointer-y", "0px");
    });
  }
  updateScrollState();
})();
