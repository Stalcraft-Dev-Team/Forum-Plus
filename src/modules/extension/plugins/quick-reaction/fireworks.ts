let activeFireworksCleanup: (() => void) | null = null;

export function stopSnowmanFireworks(): void {
  if (typeof activeFireworksCleanup === 'function') {
    activeFireworksCleanup();
  }
}

export function launchSnowmanFireworks(): void {
  if (typeof activeFireworksCleanup === 'function') {
    activeFireworksCleanup();
  }

  const canvas = document.createElement('canvas');
  canvas.className = 'exbo-qr-fireworks-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);

  const banner = document.createElement('div');
  banner.className = 'exbo-qr-festive-banner';
  banner.setAttribute('role', 'status');
  banner.textContent = '⛄ Событие сработало! С наступающим! 🎄';
  document.body.appendChild(banner);
  window.requestAnimationFrame(() => banner.classList.add('is-visible'));

  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const colors = ['#fbbf24', '#38bdf8', '#ef4444', '#34d399', '#f8fafc', '#fb923c', '#fb7185'];
  const particles: Array<{ x: number; y: number; prevX: number; prevY: number; vx: number; vy: number; color: string; alpha: number; decay: number; radius: number }> = [];
  const rockets: Array<{ x: number; y: number; vx: number; vy: number; targetY: number; color: string; delayFrames: number }> = [];
  const snowflakes: Array<{ x: number; y: number; vx: number; vy: number; size: number; alpha: number }> = [];

  for (let s = 0; s < 68; s++) {
    snowflakes.push({
      x: Math.random() * width,
      y: Math.random() * height * 0.7 - 40,
      vx: (Math.random() - 0.5) * 1.1,
      vy: 1.1 + Math.random() * 2.0,
      size: 2.0 + Math.random() * 2.8,
      alpha: 0.4 + Math.random() * 0.48,
    });
  }

  for (let w = 0; w < 3; w++) {
    for (let r = 0; r < 6; r++) {
      rockets.push({
        x: width * (0.06 + Math.random() * 0.88),
        y: height + 16,
        vx: (Math.random() - 0.5) * 4.2,
        vy: -(10.5 + Math.random() * 5.8),
        targetY: height * (0.09 + Math.random() * 0.42),
        color: colors[(w * 5 + r) % colors.length],
        delayFrames: w * 52 + r * 7,
      });
    }
  }

  const explode = (x: number, y: number, baseColor: string) => {
    const outerCount = 52;
    const innerCount = 20;
    const scale = Math.min(1.45, Math.max(0.95, Math.min(width, height) / 760));
    for (let i = 0; i < outerCount; i++) {
      const angle = (Math.PI * 2 * i) / outerCount + (Math.random() - 0.5) * 0.14;
      const speed = (3.4 + Math.random() * 6.8) * scale;
      particles.push({
        x, y, prevX: x, prevY: y,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        color: i % 5 === 0 ? '#f8fafc' : baseColor,
        alpha: 1, decay: 0.009 + Math.random() * 0.009, radius: 2.8 + Math.random() * 2.8,
      });
    }
    for (let j = 0; j < innerCount; j++) {
      const angle = (Math.PI * 2 * j) / innerCount + (Math.random() - 0.5) * 0.2;
      const speed = (1.4 + Math.random() * 3.2) * scale;
      particles.push({
        x, y, prevX: x, prevY: y,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        color: j % 2 === 0 ? '#fef08a' : '#f8fafc',
        alpha: 1, decay: 0.011 + Math.random() * 0.01, radius: 2.2 + Math.random() * 2.1,
      });
    }
  };

  let rafId = 0;
  let stopped = false;
  const startTs = performance.now();

  const cleanup = () => {
    if (stopped) return;
    stopped = true;
    window.cancelAnimationFrame(rafId);
    window.clearTimeout(fadeTimer);
    window.clearTimeout(removeTimer);
    canvas.remove();
    banner.remove();
    if (activeFireworksCleanup === cleanup) activeFireworksCleanup = null;
  };

  const tick = (now: number) => {
    if (stopped || !ctx) return;
    const elapsed = now - startTs;
    ctx.clearRect(0, 0, width, height);

    ctx.fillStyle = '#e0f2fe';
    for (let i = 0; i < snowflakes.length; i++) {
      const sf = snowflakes[i];
      sf.x += sf.vx + Math.sin(elapsed * 0.002 + i) * 0.4;
      sf.y += sf.vy;
      if (sf.y > height + 10) {
        sf.y = -10;
        sf.x = Math.random() * width;
      }
      ctx.globalAlpha = sf.alpha;
      ctx.beginPath();
      ctx.arc(sf.x, sf.y, sf.size, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let j = rockets.length - 1; j >= 0; j--) {
      const rk = rockets[j];
      if (rk.delayFrames > 0) {
        rk.delayFrames -= 1;
        continue;
      }
      const oldX = rk.x;
      const oldY = rk.y;
      rk.x += rk.vx;
      rk.y += rk.vy;
      rk.vy += 0.145;

      ctx.globalAlpha = 0.7;
      ctx.strokeStyle = rk.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(oldX, oldY);
      ctx.lineTo(rk.x, rk.y);
      ctx.stroke();

      ctx.globalAlpha = 0.98;
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(rk.x, rk.y, 3.4, 0, Math.PI * 2);
      ctx.fill();

      if (rk.y <= rk.targetY || rk.vy >= -0.7) {
        explode(rk.x, rk.y, rk.color);
        rockets[j] = rockets[rockets.length - 1];
        rockets.pop();
      }
    }

    for (let p = particles.length - 1; p >= 0; p--) {
      const pt = particles[p];
      pt.prevX = pt.x;
      pt.prevY = pt.y;
      pt.vx *= 0.976;
      pt.vy = pt.vy * 0.976 + 0.068;
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.alpha -= pt.decay;
      if (pt.alpha <= 0.025) {
        particles[p] = particles[particles.length - 1];
        particles.pop();
        continue;
      }
      ctx.globalAlpha = pt.alpha * 0.45;
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = pt.radius * 0.9;
      ctx.beginPath();
      ctx.moveTo(pt.prevX, pt.prevY);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();

      ctx.globalAlpha = pt.alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    if (elapsed < 5400 || particles.length > 0 || rockets.length > 0) {
      rafId = window.requestAnimationFrame(tick);
    } else {
      cleanup();
    }
  };

  const fadeTimer = window.setTimeout(() => {
    canvas.classList.add('is-fading');
    banner.classList.remove('is-visible');
  }, 5100);
  const removeTimer = window.setTimeout(cleanup, 6100);

  activeFireworksCleanup = cleanup;
  rafId = window.requestAnimationFrame(tick);
}
