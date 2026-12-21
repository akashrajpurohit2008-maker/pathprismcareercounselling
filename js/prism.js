(() => {
  const host = document.querySelector('#prismHero');
  const canvas = document.querySelector('#prismCanvas');
  const menu = document.querySelector('.beam-links');
  if (!host || !canvas || !menu) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fields = [['Science & technology', '#science'], ['Commerce & finance', '#commerce'], ['Army & public service', '#army'], ['MBBS & medical research', '#medicine']];
  fields.forEach(([label, target]) => {
    const link = document.createElement('button');
    link.type = 'button'; link.textContent = label; link.setAttribute('aria-label', `Go to ${label} pathway`);
    link.addEventListener('click', () => document.querySelector(target)?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' }));
    menu.appendChild(link);
  });
  if (!window.THREE || reduced) return;

  let renderer, frame = 0, inView = false, pageVisible = !document.hidden;
  const motion = { scroll: 0, scrollTarget: 0, x: 0, y: 0, targetX: 0, targetY: 0 };
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(host.clientWidth, host.clientHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    host.classList.add('prism-ready');

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(37, host.clientWidth / host.clientHeight, 0.1, 100);
    camera.position.set(0, 0, 8.4);
    scene.add(new THREE.AmbientLight(0xb4ecf1, 1.55));
    const key = new THREE.PointLight(0xffffff, 42, 16); key.position.set(-2.8, 3, 5); scene.add(key);
    const rim = new THREE.PointLight(0x46d4cf, 24, 12); rim.position.set(2, -1.5, 3.5); scene.add(rim);

    const shape = new THREE.Shape();
    shape.moveTo(-1.12, -0.88); shape.lineTo(1.08, -0.88); shape.lineTo(0.05, 1.12); shape.closePath();
    const prismGeometry = new THREE.ExtrudeGeometry(shape, { depth: 0.58, bevelEnabled: true, bevelSegments: 3, steps: 1, bevelSize: 0.045, bevelThickness: 0.045 });
    prismGeometry.translate(0, 0, -0.29);
    const prism = new THREE.Mesh(prismGeometry, new THREE.MeshPhysicalMaterial({ color: 0xb4f4f1, metalness: 0, roughness: 0.12, transmission: 0.92, thickness: 1.1, ior: 1.28, clearcoat: 1, clearcoatRoughness: 0.08, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
    prism.scale.setScalar(0.82);
    prism.position.x = -0.34;
    scene.add(prism);
    prism.add(new THREE.LineSegments(new THREE.EdgesGeometry(prismGeometry), new THREE.LineBasicMaterial({ color: 0xe0ffff, transparent: true, opacity: 0.6 })));

    function lightBand(start, end, color, startWidth, endWidth, opacity) {
      const direction = new THREE.Vector2(end.x - start.x, end.y - start.y).normalize();
      const normal = new THREE.Vector2(-direction.y, direction.x);
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
        start.x + normal.x * startWidth, start.y + normal.y * startWidth, 0.04,
        start.x - normal.x * startWidth, start.y - normal.y * startWidth, 0.04,
        end.x - normal.x * endWidth, end.y - normal.y * endWidth, 0.04,
        end.x + normal.x * endWidth, end.y + normal.y * endWidth, 0.04
      ]), 3));
      geometry.setIndex([0, 1, 2, 0, 2, 3]); geometry.computeVertexNormals();
      const band = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      scene.add(band); return band;
    }
    lightBand({ x: -2.12, y: 0.08 }, { x: -1.23, y: 0.08 }, 0xf8ffff, 0.025, 0.03, 0.88);
    const beams = [0x53d2cc, 0xf6c86b, 0xfa7656, 0x9ebeff].map((color, i) => lightBand({ x: 0.48, y: 0.1 + (i - 1.5) * 0.025 }, { x: 1.05, y: 0.62 - i * 0.41 }, color, 0.018, 0.055, 0.52));

    const particlePositions = new Float32Array(88 * 3);
    for (let i = 0; i < 88; i += 1) {
      particlePositions[i * 3] = (Math.random() - 0.5) * 8;
      particlePositions[i * 3 + 1] = (Math.random() - 0.5) * 4.4;
      particlePositions[i * 3 + 2] = (Math.random() - 0.5) * 1.6;
    }
    const particleGeometry = new THREE.BufferGeometry();
    particleGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    const particles = new THREE.Points(particleGeometry, new THREE.PointsMaterial({ color: 0xc9ffff, size: 0.025, transparent: true, opacity: 0.65, depthWrite: false }));
    scene.add(particles);

    new ResizeObserver(() => {
      if (!renderer) return;
      renderer.setSize(host.clientWidth, host.clientHeight, false);
      camera.aspect = host.clientWidth / host.clientHeight;
      camera.updateProjectionMatrix();
      schedule();
    }).observe(host);
    host.addEventListener('pointermove', event => {
      const rect = host.getBoundingClientRect();
      motion.targetX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      motion.targetY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
      schedule();
    }, { passive: true });
    host.addEventListener('pointerleave', () => { motion.targetX = 0; motion.targetY = 0; schedule(); }, { passive: true });
    function readScroll() {
      const rect = host.getBoundingClientRect();
      motion.scrollTarget = Math.min(1, Math.max(0, -rect.top / Math.max(rect.height, 1)));
      schedule();
    }
    window.addEventListener('scroll', readScroll, { passive: true });
    window.addEventListener('resize', readScroll, { passive: true });
    document.addEventListener('visibilitychange', () => {
      pageVisible = !document.hidden;
      if (pageVisible) schedule();
      else if (frame) { cancelAnimationFrame(frame); frame = 0; }
    });
    const observer = new IntersectionObserver(entries => {
      inView = entries[0].isIntersecting;
      if (inView) schedule();
      else if (frame) { cancelAnimationFrame(frame); frame = 0; }
    }, { threshold: 0.01 });
    observer.observe(host);

    function schedule() {
      if (!frame && inView && pageVisible) frame = requestAnimationFrame(render);
    }
    function render(now) {
      frame = 0;
      if (!inView || !pageVisible) return;
      motion.scroll += (motion.scrollTarget - motion.scroll) * 0.035;
      motion.x += (motion.targetX - motion.x) * 0.035;
      motion.y += (motion.targetY - motion.y) * 0.035;
      const progress = motion.scroll;
      const orbit = Math.sin(progress * Math.PI * 0.72);
      camera.position.set(orbit * 0.48 + motion.x * 0.08, -0.05 + motion.y * 0.08, 8.4 - progress * 0.65);
      camera.lookAt(orbit * 0.12, 0, 0);
      prism.rotation.y = 0.04 + motion.x * 0.08;
      prism.rotation.x = -motion.y * 0.06;
      prism.rotation.z = progress * 0.045;
      particles.rotation.y = now * 0.000025;
      beams.forEach((beam, i) => { beam.material.opacity = 0.39 + 0.07 * Math.sin(now * 0.0012 + i * 0.9); });
      renderer.render(scene, camera);
      frame = requestAnimationFrame(render);
    }
    readScroll();
  } catch (error) {
    if (renderer) renderer.dispose();
    canvas.hidden = true;
    host.classList.remove('prism-ready');
  }
})();




