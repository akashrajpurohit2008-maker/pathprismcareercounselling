(() => {
  const names = {
    atlas: "Atlas",
    editorial: "Editorial",
    signal: "Signal",
    summit: "Summit"
  };
  const root = document.documentElement;
  const trigger = document.querySelector("#templateTrigger");
  const menu = document.querySelector("#templateMenu");
  const choices = [...document.querySelectorAll("[data-template-choice]")];
  const ambientVideo = document.querySelector("[data-summit-video]");
  const showreel = document.querySelector("[data-summit-dialog]");
  const player = showreel?.querySelector("[data-summit-player]");
  const watchButtons = [...document.querySelectorAll("[data-summit-watch]")];
  const closeButton = showreel?.querySelector("[data-summit-close]");
  const storageKey = "pathprism-template";
  const videoUrl = "https://strvid.nyc3.cdn.digitaloceanspaces.com/motionsite/summit-hero-1.mp4";
  const status = document.createElement("p");

  status.className = "sr-only";
  status.setAttribute("aria-live", "polite");
  document.body.append(status);

  const valid = value => Object.hasOwn(names, value);
  const current = () => valid(root.dataset.template) ? root.dataset.template : "atlas";

  function syncChoices(template) {
    choices.forEach(choice => {
      const selected = choice.dataset.templateChoice === template;
      choice.setAttribute("aria-checked", String(selected));
    });
  }

  function closeMenu({ restoreFocus = false } = {}) {
    if (!menu || menu.hidden) return;
    menu.hidden = true;
    trigger?.setAttribute("aria-expanded", "false");
    if (restoreFocus) trigger?.focus();
  }

  function apply(template, announce = true) {
    if (!valid(template)) return;
    root.dataset.template = template;
    syncChoices(template);
    try { localStorage.setItem(storageKey, template); } catch (_) {}
    setAmbientVideo(template === "summit");
    if (announce) status.textContent = names[template] + " visual direction selected.";
  }

  function setAmbientVideo(enabled) {
    if (!ambientVideo) return;
    if (!enabled || matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden) {
      ambientVideo.pause();
      return;
    }
    if (!ambientVideo.src) ambientVideo.src = videoUrl;
    ambientVideo.play().catch(() => {});
  }

  function closeShowreel() {
    if (!showreel?.open) return;
    showreel.close();
    player?.pause();
    if (player) player.removeAttribute("src");
    setAmbientVideo(root.dataset.template === "summit");
  }

  apply(current(), false);

  watchButtons.forEach(button => button.addEventListener("click", () => {
    if (!showreel || !player) return;
    player.src = videoUrl;
    showreel.showModal();
    player.play().catch(() => {});
  }));
  closeButton?.addEventListener("click", closeShowreel);
  showreel?.addEventListener("click", event => { if (event.target === showreel) closeShowreel(); });
  showreel?.addEventListener("close", () => {
    player?.pause();
    if (player) player.removeAttribute("src");
    setAmbientVideo(root.dataset.template === "summit");
    watchButtons[0]?.focus();
  });
  document.addEventListener("visibilitychange", () => setAmbientVideo(root.dataset.template === "summit"));

  trigger?.addEventListener("click", () => {
    const opening = menu?.hidden;
    if (!menu) return;
    menu.hidden = !opening;
    trigger.setAttribute("aria-expanded", String(opening));
    if (opening) menu.querySelector('[data-template-choice="' + current() + '"]')?.focus();
  });

  choices.forEach(choice => {
    choice.addEventListener("click", () => {
      apply(choice.dataset.templateChoice);
      closeMenu();
    });
  });

  document.addEventListener("click", event => {
    if (!menu || menu.hidden || menu.contains(event.target) || trigger?.contains(event.target)) return;
    closeMenu();
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && menu && !menu.hidden) closeMenu({ restoreFocus: true });
  });
})();
