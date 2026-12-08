// Seasonal snow over the public page (switched on in src/site/content.ts, `seasonal.snow`).
// One canvas that never takes clicks; a button stops or restarts it and the choice is remembered.
// Nothing runs for visitors who ask for reduced motion.
(() => {
  const button = document.getElementById('snowToggle');
  if (!button || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const KEY = 'snow-off';
  const canvas = document.createElement('canvas');
  canvas.className = 'snow-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');

  let flakes = [];
  let frame = 0;
  let running = false;
  let width = 0;
  let height = 0;

  function makeFlake(top) {
    return {
      x: Math.random() * width,
      y: top ? Math.random() * height : -10,
      r: 3.5 + Math.random() * 4.5,
      speed: 0.4 + Math.random() * 1.1,
      drift: Math.random() * Math.PI * 2,
      alpha: 0.55 + Math.random() * 0.4,
    };
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Fewer flakes on small screens.
    const count = Math.round(Math.min(120, Math.max(35, width / 12)));
    while (flakes.length < count) flakes.push(makeFlake(true));
    flakes.length = count;
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    for (const f of flakes) {
      f.y += f.speed;
      f.drift += 0.01;
      f.x += Math.sin(f.drift) * 0.4;
      if (f.y > height + 10) Object.assign(f, makeFlake(false));
      if (f.x > width + 10) f.x = -10;
      else if (f.x < -10) f.x = width + 10;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      // White flakes with a soft green edge, so they also show on the light parts of the page.
      ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha})`;
      ctx.shadowColor = 'rgba(78, 87, 65, 0.3)';
      ctx.shadowBlur = 6;
      ctx.fill();
    }
    frame = requestAnimationFrame(draw);
  }

  function start() {
    if (running) return;
    running = true;
    canvas.hidden = false;
    frame = requestAnimationFrame(draw);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(frame);
  }

  function setOff(off) {
    try { off ? localStorage.setItem(KEY, '1') : localStorage.removeItem(KEY); } catch { /* storage blocked: choice lasts this visit */ }
    button.setAttribute('aria-pressed', String(off));
    button.textContent = off ? 'Χιόνι' : 'Σταμάτημα χιονιού';
    if (off) { stop(); canvas.hidden = true; } else start();
  }

  let off = false;
  try { off = localStorage.getItem(KEY) === '1'; } catch { /* ignore */ }

  resize();
  window.addEventListener('resize', resize);
  // Pause while the tab is hidden.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else if (button.getAttribute('aria-pressed') !== 'true') start();
  });
  button.addEventListener('click', () => setOff(button.getAttribute('aria-pressed') !== 'true'));
  button.hidden = false;
  setOff(off);
})();
