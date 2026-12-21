(() => {
  const host = document.querySelector(".next-card");
  const plane = document.querySelector(".dashboard-scene__plane");
  if (!host || !plane) return;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const values = { x: 0, y: 0, sy: 0 };
  const target = { x: 0, y: 0, sy: 0 };
  let visible = false;
  let frame = 0;
  let previous = 0;
  let tornDown = false;

  function tick(now) {
    frame = 0;
    if (tornDown || !visible || document.hidden || reduceMotion.matches) return;
    const dt = previous ? Math.min(48, now - previous) : 16;
    previous = now;
    const ease = 1 - Math.exp(-dt / 260);
    values.x += (target.x - values.x) * ease;
    values.y += (target.y - values.y) * ease;
    values.sy += (target.sy - values.sy) * ease;
    plane.style.setProperty("--scene-tilt-x", `${values.x.toFixed(2)}deg`);
    plane.style.setProperty("--scene-tilt-y", `${values.y.toFixed(2)}deg`);
    plane.style.setProperty("--scene-scroll-y", `${values.sy.toFixed(2)}px`);
    frame = requestAnimationFrame(tick);
  }

  function wake() {
    if (!frame && visible && !document.hidden && !reduceMotion.matches && !tornDown) {
      previous = 0;
      frame = requestAnimationFrame(tick);
    }
  }

  function onPointerMove(event) {
    const rect = host.getBoundingClientRect();
    const nx = (event.clientX - rect.left) / rect.width - 0.5;
    const ny = (event.clientY - rect.top) / rect.height - 0.5;
    target.x = Math.max(-4, Math.min(4, -ny * 8));
    target.y = Math.max(-5, Math.min(5, nx * 10));
  }

  function onPointerLeave() { target.x = 0; target.y = 0; }
  function onScroll() {
    const rect = host.getBoundingClientRect();
    const centerOffset = (rect.top + rect.height / 2 - window.innerHeight / 2) / Math.max(window.innerHeight, 1);
    target.sy = Math.max(-4, Math.min(4, -centerOffset * 3));
  }
  function onMotionChange() {
    if (reduceMotion.matches) {
      cancelAnimationFrame(frame);
      frame = 0;
      plane.style.removeProperty("--scene-tilt-x");
      plane.style.removeProperty("--scene-tilt-y");
      plane.style.removeProperty("--scene-scroll-y");
      target.x = target.y = target.sy = 0;
    } else wake();
  }
  function onVisibility() { if (document.hidden) { cancelAnimationFrame(frame); frame = 0; } else wake(); }
  function cleanup() {
    tornDown = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    host.removeEventListener("pointermove", onPointerMove);
    host.removeEventListener("pointerleave", onPointerLeave);
    window.removeEventListener("scroll", onScroll);
    document.removeEventListener("visibilitychange", onVisibility);
    reduceMotion.removeEventListener?.("change", onMotionChange);
  }

  const observer = new IntersectionObserver(entries => {
    visible = Boolean(entries[0]?.isIntersecting);
    if (visible) { onScroll(); wake(); }
    else { cancelAnimationFrame(frame); frame = 0; }
  }, { threshold: 0.08 });
  observer.observe(host);
  host.addEventListener("pointermove", onPointerMove, { passive: true });
  host.addEventListener("pointerleave", onPointerLeave, { passive: true });
  window.addEventListener("scroll", onScroll, { passive: true });
  document.addEventListener("visibilitychange", onVisibility);
  reduceMotion.addEventListener?.("change", onMotionChange);
  window.addEventListener("pagehide", cleanup, { once: true });
})();
