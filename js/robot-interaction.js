(() => {
  const scene = document.querySelector("#pathprismBot");
  const speech = document.querySelector("#botSpeech");
  if (!scene || !speech) return;

  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const greetings = [
    "Hello! We can explore one small step at a time.",
    "Welcome! Curious about a subject or career? Let's look around.",
    "There's more than one good route. Want to see a few?"
  ];
  let greetingIndex = 0;

  function reply(message) {
    speech.textContent = message;
    scene.classList.remove("is-waving");
  }

  scene.querySelectorAll("[data-bot-reply]").forEach(button => {
    button.addEventListener("click", () => reply(button.dataset.botReply || "Let's explore together."));
  });

  scene.querySelector("[data-bot-greet]")?.addEventListener("click", () => {
    reply(greetings[greetingIndex % greetings.length]);
    greetingIndex += 1;
    if (!reducedMotion.matches) {
      scene.classList.remove("is-waving");
      void scene.offsetWidth;
      scene.classList.add("is-waving");
      window.setTimeout(() => scene.classList.remove("is-waving"), 2100);
    }
  });

  document.querySelectorAll(".pathway-links button").forEach(button => {
    const sayPath = () => reply(`${button.textContent.trim()} is one of four starting points. Select it to explore the route.`);
    button.addEventListener("pointerenter", sayPath);
    button.addEventListener("focus", sayPath);
    button.addEventListener("click", sayPath);
  });

  if (reducedMotion.matches) return;
  const bot = scene.querySelector(".guide-bot");
  scene.addEventListener("pointermove", event => {
    if (event.pointerType === "touch" || !bot) return;
    const rect = bot.getBoundingClientRect();
    const x = Math.max(-3, Math.min(3, ((event.clientX - rect.left) / rect.width - .5) * 7));
    const y = Math.max(-2, Math.min(2, ((event.clientY - rect.top) / rect.height - .36) * 4));
    scene.style.setProperty("--look-x", `${x.toFixed(1)}px`);
    scene.style.setProperty("--look-y", `${y.toFixed(1)}px`);
  }, { passive: true });
  scene.addEventListener("pointerleave", () => {
    scene.style.setProperty("--look-x", "0px");
    scene.style.setProperty("--look-y", "0px");
  });
})();
