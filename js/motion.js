// Lightweight, GPU-friendly motion helpers using requestAnimationFrame and the Web Animations API.

export function prefersReducedMotion() {
  return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

/**
 * Smoothly count an integer metric element from `from` to `to`.
 */
const activeCounters = new WeakMap();

export function animateCount(el, from, to, duration = 420) {
  if (!el) return;
  const prevRaf = activeCounters.get(el);
  if (prevRaf) cancelAnimationFrame(prevRaf);

  if (prefersReducedMotion() || from === to) {
    el.textContent = String(to);
    return;
  }

  const start = performance.now();
  const delta = to - from;

  function step(now) {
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
 * Capture bounding boxes of visible keyed items before a filter/sort DOM update.
 */
export function capturePositions(container, selector = "[data-job-id]") {
  const map = new Map();
  if (!container || prefersReducedMotion()) return map;

  const nodes = container.querySelectorAll(selector);
  const limit = Math.min(nodes.length, 50);
  for (let i = 0; i < limit; i += 1) {
    const node = nodes[i];
    const key = node.getAttribute("data-job-id");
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
    const key = node.getAttribute("data-job-id");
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
            duration: 280,
            easing: "cubic-bezier(0.16, 1, 0.3, 1)",
          }
        );
      }
    } else {
      node.animate(
        [
          { opacity: 0, transform: "translateY(6px)" },
          { opacity: 1, transform: "translateY(0)" },
        ],
        {
          duration: 220,
          delay: Math.min(i * 14, 160),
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
