// Motion engine: rAF number counters, WAAPI FLIP layout transitions, kinetic rotating text, & scroll reveals.

export function prefersReducedMotion() {
  return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

/**
 * Smoothly count an integer metric element from `from` to `to`.
 */
const activeCounters = new WeakMap();

export function animateCount(el, from, to, duration = 520, delay = 0) {
  if (!el) return;
  const prevRaf = activeCounters.get(el);
  if (prevRaf) cancelAnimationFrame(prevRaf);

  if (prefersReducedMotion() || from === to) {
    el.textContent = String(to);
    return;
  }

  el.textContent = String(from);
  const start = performance.now() + delay;
  const delta = to - from;

  function step(now) {
    if (now < start) {
      activeCounters.set(el, requestAnimationFrame(step));
      return;
    }
    const progress = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    el.textContent = String(Math.round(from + delta * eased));
    if (progress < 1) {
      activeCounters.set(el, requestAnimationFrame(step));
    } else {
      el.textContent = String(to);
      activeCounters.delete(el);
    }
  }

  activeCounters.set(el, requestAnimationFrame(step));
}

/**
 * Kinetic rotating headline phrase with smooth vertical + opacity + blur transition.
 * Automatically pauses on hover/focus, tab hidden, or prefers-reduced-motion.
 */
export function startRotatingPhrase(containerEl, phrases, intervalMs = 3400) {
  if (!containerEl || !phrases.length) return () => {};

  let index = 0;
  let paused = false;
  let timer = null;

  const currentSpan = document.createElement("span");
  currentSpan.className = "rotator__phrase is-visible";
  currentSpan.textContent = phrases[0];
  containerEl.innerHTML = "";
  containerEl.appendChild(currentSpan);

  if (prefersReducedMotion() || phrases.length < 2) {
    return () => {};
  }

  function advance() {
    if (paused || document.hidden) return;
    const nextIndex = (index + 1) % phrases.length;
    const oldEl = containerEl.querySelector(".rotator__phrase");
    const nextEl = document.createElement("span");
    nextEl.className = "rotator__phrase";
    nextEl.textContent = phrases[nextIndex];
    containerEl.appendChild(nextEl);

    if (oldEl) {
      const exitAnim = oldEl.animate(
        [
          { opacity: 1, transform: "translateY(0)", filter: "blur(0px)" },
          { opacity: 0, transform: "translateY(-18px)", filter: "blur(4px)" },
        ],
        { duration: 360, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)", fill: "forwards" }
      );
      exitAnim.onfinish = () => oldEl.remove();
    }

    nextEl.animate(
      [
        { opacity: 0, transform: "translateY(22px)", filter: "blur(5px)" },
        { opacity: 1, transform: "translateY(0)", filter: "blur(0px)" },
      ],
      { duration: 480, delay: 70, easing: "cubic-bezier(0.22, 1.18, 0.36, 1)", fill: "forwards" }
    );

    index = nextIndex;
  }

  function schedule() {
    clearInterval(timer);
    timer = setInterval(advance, intervalMs);
  }

  const pause = () => { paused = true; };
  const resume = () => { paused = false; };

  containerEl.addEventListener("mouseenter", pause);
  containerEl.addEventListener("mouseleave", resume);
  containerEl.addEventListener("focusin", pause);
  containerEl.addEventListener("focusout", resume);

  // Start cycling after the initial opening choreography finishes (~1.6s)
  const initialDelay = setTimeout(() => {
    schedule();
  }, 1600);

  return () => {
    clearTimeout(initialDelay);
    clearInterval(timer);
    containerEl.removeEventListener("mouseenter", pause);
    containerEl.removeEventListener("mouseleave", resume);
    containerEl.removeEventListener("focusin", pause);
    containerEl.removeEventListener("focusout", resume);
  };
}

/**
 * Scroll-triggered section reveal via IntersectionObserver.
 */
export function initScrollReveals(selector = ".scroll-reveal") {
  const els = [...document.querySelectorAll(selector)];
  if (!els.length) return;

  if (prefersReducedMotion() || typeof IntersectionObserver === "undefined") {
    els.forEach((el) => el.classList.add("is-revealed"));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-revealed");
          observer.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.06, rootMargin: "0px 0px -24px 0px" }
  );

  els.forEach((el) => observer.observe(el));
}

/**
 * Capture bounding boxes of visible keyed items before a filter/sort DOM update.
 */
export function capturePositions(container, selector = "[data-job-id]") {
  const map = new Map();
  if (!container || prefersReducedMotion()) return map;

  const nodes = container.querySelectorAll(selector);
  const limit = Math.min(nodes.length, 50);
  for (let i = 0; i < limit; i += 1) {
    const node = nodes[i];
    const key = node.getAttribute("data-job-id") || node.getAttribute("data-job-row");
    if (key) {
      map.set(key, node.getBoundingClientRect());
    }
  }
  return map;
}

/**
 * Play FLIP layout transitions via Web Animations API after DOM update.
 */
export function playFlip(container, prevRects, selector = "[data-job-id]") {
  if (!container || prefersReducedMotion() || !prevRects || prevRects.size === 0) return;

  const nodes = container.querySelectorAll(selector);
  const limit = Math.min(nodes.length, 50);

  for (let i = 0; i < limit; i += 1) {
    const node = nodes[i];
    const key = node.getAttribute("data-job-id") || node.getAttribute("data-job-row");
    if (!key) continue;

    const oldRect = prevRects.get(key);
    const newRect = node.getBoundingClientRect();

    if (oldRect) {
      const dx = oldRect.left - newRect.left;
      const dy = oldRect.top - newRect.top;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
        node.animate(
          [
            { transform: `translate(${dx}px, ${dy}px)` },
            { transform: "translate(0, 0)" },
          ],
          {
            duration: 300,
            easing: "cubic-bezier(0.16, 1, 0.3, 1)",
          }
        );
      }
    } else {
      node.animate(
        [
          { opacity: 0, transform: "translateY(8px)" },
          { opacity: 1, transform: "translateY(0)" },
        ],
        {
          duration: 240,
          delay: Math.min(i * 14, 150),
          easing: "cubic-bezier(0.16, 1, 0.3, 1)",
          fill: "backwards",
        }
      );
    }
  }
}

/**
 * Position the gliding active indicator inside the sidebar navigation.
 */
export function updateNavIndicator(navContainer, indicatorEl) {
  if (!navContainer || !indicatorEl) return;
  const active = navContainer.querySelector(".nav-link.is-active");
  if (!active) {
    indicatorEl.style.opacity = "0";
    return;
  }

  const navRect = navContainer.getBoundingClientRect();
  const activeRect = active.getBoundingClientRect();
  const top = activeRect.top - navRect.top + navContainer.scrollTop;

  indicatorEl.style.opacity = "1";
  indicatorEl.style.height = `${activeRect.height}px`;
  indicatorEl.style.transform = `translateY(${top}px)`;
}

/**
 * Lightweight 3D micro-tilt on hover for priority cards (desktop pointer only).
 */
export function attachCardTilt(container, selector) {
  if (!container || prefersReducedMotion()) return;

  container.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    const card = e.target.closest(selector);
    if (!card) return;
    const rect = card.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    card.style.setProperty("--rx", `${(-py * 2.6).toFixed(2)}deg`);
    card.style.setProperty("--ry", `${(px * 3.0).toFixed(2)}deg`);
  });

  container.addEventListener("pointerout", (e) => {
    const card = e.target.closest(selector);
    if (!card) return;
    if (!card.contains(e.relatedTarget)) {
      card.style.setProperty("--rx", "0deg");
      card.style.setProperty("--ry", "0deg");
    }
  });
}
