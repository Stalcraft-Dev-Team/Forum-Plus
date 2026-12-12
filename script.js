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

const browser = detectBrowser(navigator.userAgent);

if (browser) {
  const button = document.querySelector(`[data-browser="${browser}"]`);
  const recommendation = document.querySelector("#browser-recommendation");

  button.classList.add("is-recommended");
  button.setAttribute("aria-describedby", recommendation.id);
  recommendation.hidden = false;
}

if ("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const threshold = 0.15;
  const cards = document.querySelectorAll(".feature-reveal");
  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting, intersectionRatio } of entries) {
      if (isIntersecting && intersectionRatio >= threshold) {
        target.classList.replace("is-pending", "is-visible");
        observer.unobserve(target);
      }
    }
  }, { threshold });

  cards.forEach((card, index) => {
    card.style.setProperty("--reveal-delay", `${index * 60}ms`);
    card.classList.add("is-pending");
    observer.observe(card);
  });
}
