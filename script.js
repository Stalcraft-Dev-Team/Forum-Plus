function detectBrowser(userAgent) {
  if (/Android|Mobile|Tablet|iPhone|iPad|iPod/i.test(userAgent)) {
    return null;
  }

  if (/\bFirefox\//i.test(userAgent)) {
    return "firefox";
  }

  if (/\b(?:Chrome|Chromium|HeadlessChrome|Edg|OPR|Opera|Brave|YaBrowser)\//i.test(userAgent)) {
    return "chromium";
  }

  return null;
}

function recommendStores(browser) {
  if (!browser) return;

  for (const group of document.querySelectorAll("[data-stores]")) {
    const button = group.querySelector(`[data-browser="${browser}"]`);
    const recommendation = group.querySelector(".recommendation");

    button.classList.add("is-recommended");
    button.setAttribute("aria-describedby", recommendation.id);
    button.after(recommendation);
    recommendation.hidden = false;
  }
}

function setupDemo() {
  const panel = document.querySelector("#settings-demo");
  const themeSwitch = document.querySelector("#demo-theme");
  const previewSwitch = document.querySelector("#demo-preview");
  const ignoreSwitch = document.querySelector("#demo-ignore");
  const samplePreview = document.querySelector("#sample-preview");
  const ignoredTopic = document.querySelector("#sample-ignored");
  const status = document.querySelector("#demo-status");

  function updateTheme() {
    panel.dataset.theme = themeSwitch.checked ? "light" : "dark";
  }

  function updatePreview() {
    samplePreview.hidden = !previewSwitch.checked;
  }

  function updateIgnored() {
    ignoredTopic.hidden = ignoreSwitch.checked;
    status.textContent = ignoreSwitch.checked ? "1 тема скрыта" : "";
  }

  themeSwitch.addEventListener("change", updateTheme);
  previewSwitch.addEventListener("change", updatePreview);
  ignoreSwitch.addEventListener("change", updateIgnored);

  updateTheme();
  updatePreview();
  updateIgnored();

  for (const control of [themeSwitch, previewSwitch, ignoreSwitch]) {
    control.disabled = false;
  }
}

function revealOnScroll(reducedMotion) {
  if (reducedMotion.matches || !("IntersectionObserver" in window)) return;

  const threshold = 0.15;
  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting, intersectionRatio } of entries) {
      if (isIntersecting && intersectionRatio >= threshold) {
        target.classList.replace("reveal-pending", "reveal-visible");
        observer.unobserve(target);
      }
    }
  }, { threshold });

  for (const element of document.querySelectorAll("[data-reveal]")) {
    element.classList.add("reveal-pending");
    observer.observe(element);
  }
}

function startDust(reducedMotion) {
  const canvas = document.querySelector("#dust");
  const context = canvas.getContext("2d");
  if (!context) return;

  const dots = Array.from({ length: 34 }, () => ({
    x: Math.random(),
    y: Math.random(),
    driftX: Math.random() * 12 - 6,
    driftY: Math.random() * 8 + 4,
    size: Math.random() * 0.7 + 0.45,
    opacity: Math.random() * 0.18 + 0.1,
    shiftX: 0,
    shiftY: 0,
  }));
  const pointer = { x: 0, y: 0, active: false };
  let width = 0;
  let height = 0;
  let dotCount = 0;
  let frame = 0;
  let lastTime = 0;

  function resize() {
    if (reducedMotion.matches || document.hidden) return;
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    const scale = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(2300000 / (width * height)));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.fillStyle = "#decab0";
    dotCount = Math.min(dots.length, Math.max(12, Math.round(width * height / 42000)));
  }

  function draw(time) {
    const elapsed = lastTime ? Math.min((time - lastTime) / 1000, 0.04) : 0;
    lastTime = time;
    const easing = 1 - Math.exp(-elapsed * 5);
    context.clearRect(0, 0, width, height);

    for (let index = 0; index < dotCount; index += 1) {
      const dot = dots[index];
      dot.x = (dot.x + dot.driftX * elapsed / width + 1) % 1;
      dot.y = (dot.y - dot.driftY * elapsed / height + 1) % 1;

      const x = dot.x * width;
      const y = dot.y * height;
      const dx = pointer.x - x;
      const dy = pointer.y - y;
      const influence = pointer.active ? Math.max(0, 1 - Math.hypot(dx, dy) / 150) : 0;
      dot.shiftX += (dx * influence * 0.12 - dot.shiftX) * easing;
      dot.shiftY += (dy * influence * 0.12 - dot.shiftY) * easing;

      context.globalAlpha = dot.opacity + influence * 0.11;
      context.beginPath();
      context.arc(x + dot.shiftX, y + dot.shiftY, dot.size, 0, 2 * Math.PI);
      context.fill();
    }

    frame = requestAnimationFrame(draw);
  }

  function syncMotion() {
    cancelAnimationFrame(frame);
    frame = 0;
    lastTime = 0;
    pointer.active = false;
    if (reducedMotion.matches || document.hidden) return;

    resize();
    frame = requestAnimationFrame(draw);
  }

  window.addEventListener("pointermove", (event) => {
    if (!frame || event.pointerType !== "mouse") return;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.active = true;
  }, { passive: true });

  window.addEventListener("pointerout", (event) => {
    if (!event.relatedTarget) pointer.active = false;
  });
  window.addEventListener("blur", () => { pointer.active = false; });
  window.addEventListener("resize", resize, { passive: true });
  document.addEventListener("visibilitychange", syncMotion);
  reducedMotion.addEventListener("change", syncMotion);
  syncMotion();
}

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
recommendStores(detectBrowser(navigator.userAgent));
setupDemo();
revealOnScroll(reducedMotion);
startDust(reducedMotion);
