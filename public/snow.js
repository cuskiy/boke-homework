(() => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reduce.matches) return;

  const canvas = document.createElement('canvas');
  canvas.className = 'snow-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let width = 0;
  let height = 0;
  let flakes = [];
  let last = performance.now();

  const makeFlake = (randomY = true) => ({
    x: Math.random() * width,
    y: randomY ? Math.random() * height : -8,
    r: 0.8 + Math.random() * 1.8,
    vy: 0.22 + Math.random() * 0.65,
    vx: -0.18 + Math.random() * 0.36,
    sway: 0.2 + Math.random() * 0.5,
    phase: Math.random() * Math.PI * 2,
    alpha: 0.3 + Math.random() * 0.55,
  });

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.max(36, Math.min(110, Math.round((width * height) / 26000)));
    flakes = Array.from({ length: count }, () => makeFlake(true));
  };

  const draw = (now) => {
    const dt = Math.min(2, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, width, height);
    for (const f of flakes) {
      f.phase += dt * 0.8;
      f.y += f.vy * dt * 60;
      f.x += (f.vx + Math.sin(f.phase) * f.sway) * dt * 60;
      if (f.y > height + 6) Object.assign(f, makeFlake(false));
      if (f.x < -6) f.x = width + 6;
      else if (f.x > width + 6) f.x = -6;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha})`;
      ctx.fill();
    }
    requestAnimationFrame(draw);
  };

  resize();
  window.addEventListener('resize', resize, { passive: true });
  requestAnimationFrame(draw);
})();
