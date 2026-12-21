(() => {
  const host = document.querySelector('#pathwayStage');
  const canvas = document.querySelector('#pathwayCanvas');
  const menu = document.querySelector('.pathway-links');
  if (!host || !canvas || !menu) return;

  const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const wideQuery = matchMedia('(min-width: 769px)');
  const fields = [
    { label: 'Science & technology', target: '#science', color: 0x60d8ca, y: 1.02, z: 0.04 },
    { label: 'Commerce & finance', target: '#commerce', color: 0xf4c661, y: 0.38, z: -0.08 },
    { label: 'Army & public service', target: '#army', color: 0xff8a6d, y: -0.38, z: 0.08 },
    { label: 'MBBS & medical research', target: '#medicine', color: 0xa4c3ff, y: -1.02, z: -0.04 }
  ];

  let focusedRoute = -1;
  let focusedAt = 0;
  let requestRender = () => {};
  fields.forEach(({ label, target }, index) => {
    const link = document.createElement('button');
    link.type = 'button';
    link.textContent = label;
    link.setAttribute('aria-label', `Go to ${label} pathway`);
    link.addEventListener('pointerenter', event => {
      if (event.pointerType === 'touch') return;
      focusedRoute = index;
      focusedAt = performance.now();
      requestRender();
    });
    link.addEventListener('pointerleave', () => {
      if (document.activeElement === link) return;
      focusedRoute = -1;
      requestRender();
    });
    link.addEventListener('focus', () => {
      focusedRoute = index;
      focusedAt = performance.now();
      requestRender();
    });
    link.addEventListener('blur', () => {
      if (link.matches(':hover')) return;
      focusedRoute = -1;
      requestRender();
    });
    link.addEventListener('click', () => {
      focusedRoute = index;
      focusedAt = performance.now();
      requestRender();
      document.querySelector(target)?.scrollIntoView({ behavior: reducedQuery.matches ? 'auto' : 'smooth', block: 'center' });
    });
    menu.appendChild(link);
  });
  let lazyObserver;
  let cleanupScene = () => {};
  let scriptRequested = false;
  const showFallback = () => {
    canvas.hidden = true;
    host.classList.remove('pathway-ready');
  };
  const motionAllowed = () => wideQuery.matches && !reducedQuery.matches;
  const observeForLoad = () => {
    lazyObserver?.disconnect();
    if (!motionAllowed() || host.classList.contains('pathway-ready')) { if (!motionAllowed()) showFallback(); return; }
    if ('IntersectionObserver' in window) {
      lazyObserver = new IntersectionObserver(entries => {
        if (!entries[0]?.isIntersecting) return;
        lazyObserver.disconnect();
        loadThreeWhenReady();
      }, { rootMargin: '120px 0px', threshold: 0.01 });
      lazyObserver.observe(host);
    } else {
      const rect = host.getBoundingClientRect();
      if (rect.top < innerHeight && rect.bottom > 0) loadThreeWhenReady();
      else showFallback();
    }
  };
  const onEligibilityChange = () => {
    if (!motionAllowed()) {
      lazyObserver?.disconnect();
      cleanupScene();
      cleanupScene = () => {};
      showFallback();
      return;
    }
    observeForLoad();
  };
  reducedQuery.addEventListener?.('change', onEligibilityChange);
  wideQuery.addEventListener?.('change', onEligibilityChange);
  function hasWebGL() {
    try {
      const probe = document.createElement('canvas');
      const context = probe.getContext('webgl2') || probe.getContext('webgl');
      if (!context) return false;
      context.getExtension('WEBGL_lose_context')?.loseContext();
      return true;
    } catch { return false; }
  }
  function loadThreeWhenReady() {
    if (!motionAllowed() || !hasWebGL()) { showFallback(); return; }
    if (window.THREE) { initScene(); return; }
    if (scriptRequested) return;
    scriptRequested = true;
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/0.160.0/three.min.js';
    script.async = true;
    script.onload = () => window.THREE && motionAllowed() ? initScene() : showFallback();
    script.onerror = showFallback;
    document.head.appendChild(script);
  }
  observeForLoad();

  function initScene() {
  if (!motionAllowed() || !window.THREE) { showFallback(); return; }
  canvas.hidden = false;
  let renderer;
  let scene;
  let frame = 0;
  let inView = false;
  let pageVisible = !document.hidden;
  const motion = { scroll: 0, scrollTarget: 0, x: 0, y: 0, targetX: 0, targetY: 0, route: 0, routeTarget: 0 };

  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(host.clientWidth, host.clientHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.classList.add('pathway-ready');

    scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, host.clientWidth / host.clientHeight, 0.1, 100);
    camera.position.set(-0.55, 0.05, 7.5);
    scene.add(new THREE.AmbientLight(0xb8e5ee, 1.2));
    const key = new THREE.PointLight(0xffffff, 18, 13);
    key.position.set(-2.8, 2.8, 4);
    scene.add(key);
    const coolFill = new THREE.PointLight(0x58d2c9, 13, 10);
    coolFill.position.set(1.8, -1.4, 3);
    scene.add(coolFill);

    const routePaths = [];
    const routeVisuals = [];
    const sparks = [];
    const introStarted = performance.now();
    const start = new THREE.Vector3(-2.15, 0, 0);
    const originGlow = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 16), new THREE.MeshBasicMaterial({ color: 0xf4c661, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false }));
    originGlow.position.copy(start);
    scene.add(originGlow);
    const originCore = new THREE.Mesh(new THREE.SphereGeometry(0.075, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffe4a0 }));
    originCore.position.copy(start);
    scene.add(originCore);

    fields.forEach((field, index) => {
      const curve = new THREE.CatmullRomCurve3([
        start,
        new THREE.Vector3(-1.42, 0.02, 0.18),
        new THREE.Vector3(-0.64, field.y * 0.18, 0.22 * (index % 2 ? -1 : 1)),
        new THREE.Vector3(-0.2, field.y, field.z)
      ], false, 'centripetal');
      routePaths.push(curve);

      const aura = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 72, 0.075, 8, false),
        new THREE.MeshBasicMaterial({ color: field.color, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      aura.material.opacity = 0;
      aura.geometry.setDrawRange(0, 0);
      scene.add(aura);
      const route = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 72, 0.022, 7, false),
        new THREE.MeshBasicMaterial({ color: field.color, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      route.material.opacity = 0;
      route.geometry.setDrawRange(0, 0);
      scene.add(route);

      const destinationGlow = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 14), new THREE.MeshBasicMaterial({ color: field.color, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
      destinationGlow.material.opacity = 0;
      destinationGlow.scale.setScalar(0.001);
      destinationGlow.position.copy(curve.getPoint(1));
      scene.add(destinationGlow);
      const destination = new THREE.Mesh(new THREE.SphereGeometry(0.045, 20, 14), new THREE.MeshBasicMaterial({ color: field.color, transparent: true, opacity: 0 }));
      destination.scale.setScalar(0.001);
      destination.position.copy(curve.getPoint(1));
      scene.add(destination);
      const spark = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 10), new THREE.MeshBasicMaterial({ color: 0xf7ffff, transparent: true, opacity: 0, depthWrite: false }));
      scene.add(spark);
      sparks.push(spark);
      routeVisuals.push({ aura, route, destinationGlow, destination, spark });
    });

    const particleCount = 64;
    const particlePositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i += 1) {
      particlePositions[i * 3] = (Math.random() - 0.5) * 6.2;
      particlePositions[i * 3 + 1] = (Math.random() - 0.5) * 3.7;
      particlePositions[i * 3 + 2] = (Math.random() - 0.5) * 1.8 - 0.4;
    }
    const particleGeometry = new THREE.BufferGeometry();
    particleGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    const particles = new THREE.Points(particleGeometry, new THREE.PointsMaterial({ color: 0xd5f6f4, size: 0.022, transparent: true, opacity: 0.52, depthWrite: false }));
    scene.add(particles);

    const resize = () => {
      if (!renderer) return;
      renderer.setSize(host.clientWidth, host.clientHeight, false);
      camera.aspect = host.clientWidth / host.clientHeight;
      camera.updateProjectionMatrix();
      schedule();
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
    const onPointerMove = event => {
      const rect = host.getBoundingClientRect();
      motion.targetX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      motion.targetY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
      schedule();
    };
    const onPointerLeave = () => { motion.targetX = 0; motion.targetY = 0; schedule(); };
    host.addEventListener('pointermove', onPointerMove, { passive: true });
    host.addEventListener('pointerleave', onPointerLeave, { passive: true });
    const readScroll = () => {
      const rect = host.getBoundingClientRect();
      motion.scrollTarget = Math.min(1, Math.max(0, -rect.top / Math.max(rect.height, 1)));
      schedule();
    };
    const onVisibilityChange = () => {
      pageVisible = !document.hidden;
      if (pageVisible) schedule();
      else if (frame) { cancelAnimationFrame(frame); frame = 0; }
    };
    window.addEventListener('scroll', readScroll, { passive: true });
    window.addEventListener('resize', readScroll, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);
    const sceneObserver = new IntersectionObserver(entries => {
      inView = entries[0].isIntersecting;
      if (inView) schedule();
      else if (frame) { cancelAnimationFrame(frame); frame = 0; }
    }, { threshold: 0.01 });
    sceneObserver.observe(host);

    function schedule() {
      if (!frame && inView && pageVisible) frame = requestAnimationFrame(render);
    }
    requestRender = schedule;
    function render(now) {
      frame = 0;
      if (!inView || !pageVisible) return;
      const elapsed = Math.max(0, (now - introStarted) / 1000);
      motion.scroll += (motion.scrollTarget - motion.scroll) * 0.035;
      motion.x += (motion.targetX - motion.x) * 0.035;
      motion.y += (motion.targetY - motion.y) * 0.035;
      motion.routeTarget = focusedRoute < 0 ? 0 : fields[focusedRoute].y;
      motion.route += (motion.routeTarget - motion.route) * 0.075;
      const orbit = Math.sin(motion.scroll * Math.PI * 0.72);
      camera.position.set(-0.55 + orbit * 0.3 + motion.x * 0.1, 0.05 + motion.y * 0.1 + motion.route * 0.08, 7.5 - motion.scroll * 0.5);
      camera.lookAt(-0.72 + orbit * 0.12, motion.route * 0.045, 0);
      routeVisuals.forEach((visual, index) => {
        const progress = Math.min(1, Math.max(0, (elapsed - index * 0.1) / 0.72));
        const eased = 1 - Math.pow(1 - progress, 3);
        visual.route.geometry.setDrawRange(0, Math.floor(eased * visual.route.geometry.index.count));
        visual.aura.geometry.setDrawRange(0, Math.floor(eased * visual.aura.geometry.index.count));
        const breathe = 0.92 + 0.08 * Math.sin(elapsed * 1.2 + index * 0.65);
        const focus = focusedRoute === index ? Math.max(0.62, 1 - (now - focusedAt) / 1800) : 0;
        visual.route.material.opacity = 0.9 * eased * breathe;
        visual.aura.material.opacity = eased * (0.15 * breathe + 0.24 * focus);
        visual.destination.material.opacity = eased;
        visual.destinationGlow.material.opacity = 0.22 * eased * breathe;
        visual.destination.scale.setScalar(0.001 + 0.999 * eased);
        visual.destinationGlow.scale.setScalar(0.001 + 0.999 * eased);
        visual.spark.material.opacity = 0.82 * eased;
        visual.spark.position.copy(routePaths[index].getPointAt((now * 0.000045 + index * 0.23) % 1));
      });
      const originPulse = 1 + Math.sin(Math.max(0, elapsed - 1.1) * 1.45) * 0.035;
      originCore.scale.setScalar(originPulse);
      originGlow.scale.setScalar(originPulse);
      particles.rotation.y = now * 0.000025;
      particles.position.y = Math.sin(now * 0.00032) * 0.025;
      renderer.render(scene, camera);
      frame = requestAnimationFrame(render);
    }
    const disposeScene = () => {
      if (!renderer) return;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      inView = false;
      requestRender = () => {};
      lazyObserver?.disconnect();
      sceneObserver.disconnect();
      resizeObserver.disconnect();
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('scroll', readScroll);
      window.removeEventListener('resize', readScroll);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', disposeScene);
      scene.traverse(object => {
        object.geometry?.dispose();
        if (Array.isArray(object.material)) object.material.forEach(material => material.dispose());
        else object.material?.dispose();
      });
      renderer.dispose();
      renderer.forceContextLoss();
      renderer = null;
      canvas.hidden = true;
      host.classList.remove('pathway-ready');
    };
    cleanupScene = disposeScene;
    window.addEventListener('pagehide', disposeScene, { once: true });
    readScroll();
  } catch (error) {
    if (scene) scene.traverse(object => {
      object.geometry?.dispose();
      if (Array.isArray(object.material)) object.material.forEach(material => material.dispose());
      else object.material?.dispose();
    });
    renderer?.dispose();
    showFallback();
  }
  }
})();
