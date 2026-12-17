// Accessible Cmd/Ctrl + K Command Palette for fast navigation, filtering, theme & mode actions.

import { escapeHtml, renderStatusBadge } from "./render.js";

export function createCommandPalette({
  backdropEl,
  dialogEl,
  inputEl,
  listEl,
  getItems,
  getClients,
  onSelectJob,
  onRunAction,
}) {
  let isOpen = false;
  let activeIndex = 0;
  let currentResults = [];

  function buildResults(queryRaw) {
    const q = queryRaw.trim().toLowerCase();
    const items = getItems();
    const clients = getClients();

    const staticActions = [
      { id: "view:all", group: "Views", title: "Go to All work", meta: "Full prioritized queue", type: "action", action: { kind: "view", value: "all" } },
      { id: "view:attention", group: "Views", title: "Go to Needs attention", meta: "Overdue, blocked & urgent jobs", type: "action", action: { kind: "view", value: "attention" } },
      { id: "view:preprod", group: "Views", title: "Filter Pre-production", meta: "Shoot Prep, Script, Storyboard", type: "action", action: { kind: "view", value: "preprod" } },
      { id: "view:post", group: "Views", title: "Filter Post & delivery", meta: "Cuts, Grade, Sound, Thumbnails, Delivery", type: "action", action: { kind: "view", value: "post" } },
      { id: "quick:overdue", group: "Quick Filters", title: "Show Overdue jobs", meta: "Past due relative to Nov 20", type: "action", action: { kind: "quick", value: "overdue" } },
      { id: "quick:blocked", group: "Quick Filters", title: "Show Blocked jobs", meta: "Waiting on dependencies", type: "action", action: { kind: "quick", value: "blocked" } },
      { id: "action:clear", group: "Quick Filters", title: "Clear all active filters", meta: "Reset view & search", type: "action", action: { kind: "clear" } },
      { id: "mode:normal", group: "Dataset States", title: "Preview Normal state (50 jobs)", meta: "Original studio dataset", type: "action", action: { kind: "mode", value: "normal" } },
      { id: "mode:overloaded", group: "Dataset States", title: "Preview 5× Overloaded state (250 jobs)", meta: "High-volume stress view", type: "action", action: { kind: "mode", value: "overloaded" } },
      { id: "mode:empty", group: "Dataset States", title: "Preview Empty state (0 jobs)", meta: "Zero-data workspace state", type: "action", action: { kind: "mode", value: "empty" } },
      { id: "action:theme", group: "Preferences", title: "Toggle Light / Dark theme", meta: "Switch studio appearance", type: "action", action: { kind: "theme" } },
      ...clients.map((c) => ({
        id: `client:${c.name}`,
        group: "Clients",
        title: `Filter client: ${c.name}`,
        meta: `${c.atRisk} at risk · ${c.active} active`,
        type: "action",
        action: { kind: "client", value: c.name },
      })),
    ];

    const matchingActions = q
      ? staticActions.filter((a) => `${a.title} ${a.meta} ${a.group}`.toLowerCase().includes(q))
      : staticActions.slice(0, 7);

    const matchingJobs = items
      .filter((item) => {
        if (!q) return item.status === "blocked" || item.priority === "urgent";
        return `${item.id} ${item.title} ${item.client} ${item.brand} ${item.type}`.toLowerCase().includes(q);
      })
      .slice(0, q ? 8 : 4)
      .map((item) => ({
        id: `job:${item.id}`,
        group: q ? "Matching Jobs" : "Priority Jobs",
        title: item.title,
        meta: `${item.id} · ${item.client}`,
        status: item.status,
        type: "job",
        jobId: item.id,
      }));

    return [...matchingJobs, ...matchingActions];
  }

  function renderList() {
    currentResults = buildResults(inputEl.value);
    if (activeIndex >= currentResults.length) activeIndex = 0;
    if (activeIndex < 0) activeIndex = Math.max(0, currentResults.length - 1);

    if (!currentResults.length) {
      listEl.innerHTML = `<div class="cmdk-empty">No commands or jobs match "${escapeHtml(inputEl.value)}".</div>`;
      return;
    }

    let html = "";
    let lastGroup = "";

    currentResults.forEach((entry, idx) => {
      if (entry.group !== lastGroup) {
        lastGroup = entry.group;
        html += `<div class="cmdk-group">${escapeHtml(entry.group)}</div>`;
      }
      const isSelected = idx === activeIndex;
      html += `
        <button type="button" class="cmdk-item ${isSelected ? "is-active" : ""}" role="option" aria-selected="${isSelected}" data-cmdk-index="${idx}">
          <span class="cmdk-item__main">
            <span class="cmdk-item__title">${escapeHtml(entry.title)}</span>
            <span class="cmdk-item__meta">${escapeHtml(entry.meta)}</span>
          </span>
          ${entry.status ? renderStatusBadge(entry.status) : `<span class="cmdk-item__enter">↵</span>`}
        </button>`;
    });

    listEl.innerHTML = html;
    const activeEl = listEl.querySelector(".cmdk-item.is-active");
    if (activeEl) activeEl.scrollIntoView({ block: "nearest" });
  }

  function executeEntry(entry) {
    if (!entry) return;
    close();
    if (entry.type === "job") {
      onSelectJob(entry.jobId);
    } else if (entry.type === "action") {
      onRunAction(entry.action);
    }
  }

  function open() {
    if (isOpen) return;
    isOpen = true;
    activeIndex = 0;
    inputEl.value = "";
    backdropEl.classList.add("is-open");
    dialogEl.classList.add("is-open");
    backdropEl.setAttribute("aria-hidden", "false");
    dialogEl.setAttribute("aria-hidden", "false");
    renderList();
    requestAnimationFrame(() => inputEl.focus());
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    backdropEl.classList.remove("is-open");
    dialogEl.classList.remove("is-open");
    backdropEl.setAttribute("aria-hidden", "true");
    dialogEl.setAttribute("aria-hidden", "true");
  }

  inputEl.addEventListener("input", () => {
    activeIndex = 0;
    renderList();
  });

  inputEl.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (currentResults.length) {
        activeIndex = (activeIndex + 1) % currentResults.length;
        renderList();
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (currentResults.length) {
        activeIndex = (activeIndex - 1 + currentResults.length) % currentResults.length;
        renderList();
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      executeEntry(currentResults[activeIndex]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      close();
    }
  });

  listEl.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-cmdk-index]");
    if (btn) {
      executeEntry(currentResults[Number(btn.dataset.cmdkIndex)]);
    }
  });

  backdropEl.addEventListener("click", close);

  return {
    open,
    close,
    isOpen: () => isOpen,
  };
}
