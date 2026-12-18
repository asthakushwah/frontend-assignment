// Application state controller: choreographed hero, rotating kinetic phrase, scroll reveals, & Cmd+K.

import { createCommandPalette } from "./js/cmdk.js";
import {
  buildOverloadedDataset,
  formatFullDate,
  loadStudioData,
} from "./js/data.js";
import {
  computeClientHealth,
  computeMetrics,
  filterItems,
  getAttentionItems,
  groupWorkItems,
  sortItems,
} from "./js/filters.js";
import {
  animateCount,
  attachCardTilt,
  capturePositions,
  initScrollReveals,
  playFlip,
  startRotatingPhrase,
  updateNavIndicator,
} from "./js/motion.js";
import {
  escapeHtml,
  renderClientGrid,
  renderDetailDrawer,
  renderEmptyState,
  renderGroupedWork,
  renderHeroMetrics,
  renderPriorityRail,
  renderSidebarClients,
  renderSkeletons,
} from "./js/render.js";

const PAGE_SIZE = 50;

const VIEW_LABELS = {
  all: "All work",
  attention: "Needs attention",
  preprod: "Pre-production",
  post: "Post & delivery",
};

const STATIC_DROPDOWN_OPTIONS = {
  status: [
    { value: "all", label: "All statuses" },
    { value: "todo", label: "To do" },
    { value: "in_progress", label: "In progress" },
    { value: "client_review", label: "Client review" },
    { value: "blocked", label: "Blocked" },
    { value: "done", label: "Done" },
  ],
  priority: [
    { value: "all", label: "All priorities" },
    { value: "urgent", label: "Urgent" },
    { value: "high", label: "High" },
    { value: "normal", label: "Normal" },
    { value: "low", label: "Low" },
  ],
  sort: [
    { value: "smart", label: "Next up (priority & due)" },
    { value: "due_asc", label: "Due date (earliest first)" },
    { value: "due_desc", label: "Due date (latest first)" },
    { value: "priority_desc", label: "Priority (urgent → low)" },
    { value: "id_asc", label: "Job ID (WRD-101…)" },
  ],
};

const state = {
  today: "",
  baseItems: [],
  people: [],
  peopleByInitials: new Map(),
  clientBrands: new Map(),
  prevMetrics: null,
  hasRenderedOnce: false,

  datasetMode: "normal", // "normal" | "overloaded" | "empty"
  view: "all",
  quick: "all",
  search: "",
  client: "all",
  status: "all",
  priority: "all",
  owner: "all",
  sort: "smart",
  showDone: true,
  showAllAttention: false,
  pageSizeLimit: PAGE_SIZE,
  selectedJobId: null,
  expandedJobs: new Set(),
  expandedPriority: new Set(),
  collapsedGroups: new Set(),
};

const dom = {
  main: document.getElementById("main-content"),
  sidebar: document.getElementById("sidebar"),
  sidebarNav: document.getElementById("sidebar-nav"),
  navIndicator: document.getElementById("nav-indicator"),
  navScrim: document.getElementById("nav-scrim"),
  detailScrim: document.getElementById("detail-scrim"),
  sidebarOpen: document.getElementById("sidebar-open"),
  sidebarClose: document.getElementById("sidebar-close"),
  brandReset: document.getElementById("brand-reset"),
  clientLinks: document.getElementById("client-links"),
  navCountAll: document.getElementById("nav-count-all"),
  navCountAttention: document.getElementById("nav-count-attention"),
  navCountPreprod: document.getElementById("nav-count-preprod"),
  navCountPost: document.getElementById("nav-count-post"),

  todayDate: document.getElementById("today-date"),
  modeBadge: document.getElementById("mode-badge"),
  heroScopePill: document.getElementById("hero-scope-pill"),
  heroRotator: document.getElementById("hero-rotator"),
  subtitle: document.getElementById("subtitle"),
  themeLabel: document.getElementById("theme-label"),

  errorBanner: document.getElementById("error-banner"),
  errorMessage: document.getElementById("error-message"),
  retryLoad: document.getElementById("retry-load"),

  metricsStrip: document.getElementById("metrics-strip"),
  attentionSection: document.getElementById("attention-section"),
  attentionSummary: document.getElementById("attention-summary"),
  toggleAttentionAll: document.getElementById("toggle-attention-all"),
  attentionList: document.getElementById("attention-list"),
  railPrev: document.getElementById("rail-prev"),
  railNext: document.getElementById("rail-next"),

  clientsSection: document.getElementById("clients-section"),
  clientGrid: document.getElementById("client-grid"),
  clearClientCard: document.getElementById("clear-client-card"),

  queueCount: document.getElementById("queue-count"),
  toggleDoneVisibility: document.getElementById("toggle-done-visibility"),
  searchInput: document.getElementById("search-input"),
  mobileFilterToggle: document.getElementById("mobile-filter-toggle"),
  mobileFilterCount: document.getElementById("mobile-filter-count"),
  filterControls: document.getElementById("filter-controls"),
  clearFilters: document.getElementById("clear-filters"),
  activeChips: document.getElementById("active-chips"),

  groupedWork: document.getElementById("grouped-work"),
  emptyState: document.getElementById("empty-state"),
  paginationBar: document.getElementById("pagination-bar"),

  detailDrawer: document.getElementById("detail-drawer"),
  detailContent: document.getElementById("detail-content"),

  cmdkTrigger: document.getElementById("cmdk-trigger"),
  cmdkTriggerMobile: document.getElementById("cmdk-trigger-mobile"),
  cmdkBackdrop: document.getElementById("cmdk-backdrop"),
  cmdkDialog: document.getElementById("cmdk-dialog"),
  cmdkInput: document.getElementById("cmdk-input"),
  cmdkList: document.getElementById("cmdk-list"),
  toastRegion: document.getElementById("toast-region"),
};

let cmdk = null;
let openDropdownKey = null;
let toastTimer = null;
let copyBtnTimer = null;

function showToast(message, variant = "success", detail = "") {
  if (!dom.toastRegion) return;
  clearTimeout(toastTimer);

  const toast = document.createElement("div");
  toast.className = `toast toast--${variant}`;
  toast.setAttribute("role", variant === "error" ? "alert" : "status");
  toast.innerHTML = `
    <span class="toast__dot" aria-hidden="true"></span>
    <span>${escapeHtml(message)}</span>
    ${detail ? `<span class="toast__id">${escapeHtml(detail)}</span>` : ""}
  `;

  dom.toastRegion.innerHTML = "";
  dom.toastRegion.appendChild(toast);

  toastTimer = setTimeout(() => {
    if (toast.parentNode === dom.toastRegion) {
      toast.remove();
    }
  }, 2400);
}

async function copyTextToClipboard(text) {
  if (!text) return false;

  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall back to execCommand when Clipboard API is denied or unavailable
    }
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "-9999px";
    textarea.style.left = "-9999px";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);

    const selection = document.getSelection();
    const prevRange = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;

    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);

    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);

    if (prevRange && selection) {
      selection.removeAllRanges();
      selection.addRange(prevRange);
    }
    return ok;
  } catch {
    return false;
  }
}

function getActiveItems() {
  if (state.datasetMode === "empty") return [];
  if (state.datasetMode === "overloaded") return buildOverloadedDataset(state.baseItems);
  return state.baseItems;
}

function getDropdownOptions(items) {
  const clients = [...new Set(items.map((i) => i.client))].sort();
  const owners = [...new Set(items.flatMap((i) => i.owners))].sort();

  return {
    client: [
      { value: "all", label: "All clients" },
      ...clients.map((c) => ({ value: c, label: c })),
    ],
    owner: [
      { value: "all", label: "All owners" },
      ...owners.map((init) => {
        const person = state.peopleByInitials.get(init);
        return { value: init, label: person ? `${init} — ${person.name}` : init };
      }),
    ],
    status: STATIC_DROPDOWN_OPTIONS.status,
    priority: STATIC_DROPDOWN_OPTIONS.priority,
    sort: STATIC_DROPDOWN_OPTIONS.sort,
  };
}

function syncDropdowns(items) {
  const optionsMap = getDropdownOptions(items);

  document.querySelectorAll("[data-dropdown]").forEach((root) => {
    const key = root.dataset.dropdown;
    const options = optionsMap[key] || [];
    const currentValue = state[key];

    if (!options.some((o) => o.value === currentValue)) {
      state[key] = options[0]?.value || "all";
    }

    const activeOption = options.find((o) => o.value === state[key]) || options[0];
    const valueEl = root.querySelector(".dropdown__value");
    if (valueEl && activeOption) {
      valueEl.textContent = activeOption.label;
    }

    const menuEl = root.querySelector(".dropdown__menu");
    if (menuEl) {
      menuEl.innerHTML = options
        .map((opt) => {
          const isSelected = opt.value === state[key];
          return `
            <button
              type="button"
              class="dropdown__option ${isSelected ? "is-selected" : ""}"
              role="option"
              aria-selected="${isSelected}"
              data-dropdown-key="${escapeHtml(key)}"
              data-dropdown-value="${escapeHtml(opt.value)}"
            >
              <span>${escapeHtml(opt.label)}</span>
              ${isSelected ? `<span aria-hidden="true">✓</span>` : ""}
            </button>`;
        })
        .join("");
    }
  });
}

function closeAllDropdowns() {
  openDropdownKey = null;
  document.querySelectorAll("[data-dropdown]").forEach((root) => {
    root.classList.remove("is-open");
    const trigger = root.querySelector(".dropdown__trigger");
    if (trigger) trigger.setAttribute("aria-expanded", "false");
  });
}

function toggleDropdown(key) {
  const target = document.querySelector(`[data-dropdown="${key}"]`);
  if (!target) return;
  const wasOpen = openDropdownKey === key;
  closeAllDropdowns();
  if (!wasOpen) {
    openDropdownKey = key;
    target.classList.add("is-open");
    const trigger = target.querySelector(".dropdown__trigger");
    if (trigger) trigger.setAttribute("aria-expanded", "true");
  }
}

function getActiveFilterDescriptors() {
  const chips = [];
  if (state.view !== "all") {
    chips.push({ key: "view", label: `View: ${VIEW_LABELS[state.view]}` });
  }
  if (state.quick !== "all") {
    const quickLabels = {
      overdue: "Quick: Overdue",
      due_soon: "Quick: Due today & 3d",
      blocked: "Quick: Blocked",
      urgent_high: "Quick: Urgent & high",
    };
    chips.push({ key: "quick", label: quickLabels[state.quick] });
  }
  if (state.client !== "all") chips.push({ key: "client", label: `Client: ${state.client}` });
  if (state.status !== "all") chips.push({ key: "status", label: `Status: ${state.status.replace("_", " ")}` });
  if (state.priority !== "all") chips.push({ key: "priority", label: `Priority: ${state.priority}` });
  if (state.owner !== "all") {
    const person = state.peopleByInitials.get(state.owner);
    chips.push({ key: "owner", label: `Owner: ${person ? person.name : state.owner}` });
  }
  if (state.search.trim()) chips.push({ key: "search", label: `Search: "${state.search.trim()}"` });
  if (!state.showDone) chips.push({ key: "showDone", label: "Completed hidden" });
  return chips;
}

function resetAllFilters() {
  state.view = "all";
  state.quick = "all";
  state.search = "";
  state.client = "all";
  state.status = "all";
  state.priority = "all";
  state.owner = "all";
  state.showDone = true;
  state.pageSizeLimit = PAGE_SIZE;
  dom.searchInput.value = "";
}

function syncControlsUI() {
  document.querySelectorAll("[data-dataset-mode]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.datasetMode === state.datasetMode);
  });

  document.querySelectorAll("[data-view]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.view === state.view && state.client === "all");
  });

  document.querySelectorAll("[data-quick]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.quick === state.quick);
  });

  dom.toggleDoneVisibility.textContent = state.showDone ? "Hide completed" : "Show completed";
  dom.clearClientCard.hidden = state.client === "all";
}

function showSkeletons() {
  const sk = renderSkeletons();
  dom.metricsStrip.innerHTML = sk.metrics;
  dom.attentionList.innerHTML = sk.attention;
  dom.clientGrid.innerHTML = sk.clients;
  dom.groupedWork.innerHTML = sk.grouped;
}

function runMetricCounters() {
  dom.metricsStrip.querySelectorAll("[data-count-key]").forEach((el) => {
    const from = Number(el.dataset.from);
    const to = Number(el.dataset.to);
    const delay = Number(el.dataset.delay || 0);
    animateCount(el, from, to, 540, delay);
  });
}

function render({ animateLayout = false } = {}) {
  const prevRowRects = animateLayout ? capturePositions(dom.groupedWork, "[data-job-row]") : null;
  const isInitial = !state.hasRenderedOnce;

  const items = getActiveItems();
  const metrics = computeMetrics(items, state.today);
  const clients = computeClientHealth(items, state.today, state.clientBrands);
  const attentionItems = getAttentionItems(items, state.today);

  syncDropdowns(items);
  syncControlsUI();

  // Topbar & Hero Scope Indicator (main heading always stays "All work today.")
  dom.todayDate.textContent = state.today ? formatFullDate(state.today) : "";

  if (state.client !== "all") {
    dom.heroScopePill.hidden = false;
    dom.heroScopePill.textContent = `Account: ${state.client}`;
  } else if (state.view !== "all") {
    dom.heroScopePill.hidden = false;
    dom.heroScopePill.textContent = `View: ${VIEW_LABELS[state.view]}`;
  } else {
    dom.heroScopePill.hidden = true;
  }

  dom.modeBadge.className = `mode-badge mode-badge--${state.datasetMode}`;
  if (state.datasetMode === "overloaded") {
    dom.modeBadge.textContent = "5× Overloaded · 250 jobs";
  } else if (state.datasetMode === "empty") {
    dom.modeBadge.textContent = "Empty · 0 jobs";
  } else {
    dom.modeBadge.textContent = "Normal · 50 jobs";
  }

  dom.subtitle.innerHTML = items.length
    ? `<strong>${metrics.active} active deliverables</strong> across ${clients.length} studio accounts — <strong>${metrics.overdue} overdue</strong>, <strong>${metrics.blocked} blocked</strong>, and <strong>${metrics.dueToday} due today</strong>.`
    : "No active studio deliverables loaded in the current preview state.";

  // Sidebar Counts, Clients & Gliding Indicator
  dom.navCountAll.textContent = metrics.total;
  dom.navCountAttention.textContent = metrics.attention;
  dom.navCountPreprod.textContent = metrics.preprod;
  dom.navCountPost.textContent = metrics.post;
  dom.clientLinks.innerHTML = renderSidebarClients(clients, state.client);
  requestAnimationFrame(() => updateNavIndicator(dom.sidebarNav, dom.navIndicator));

  // Open Typographic Ledger with Choreographed Number Counting
  const prevMetrics = state.prevMetrics || {
    total: 0,
    active: 0,
    done: 0,
    overdue: 0,
    blocked: 0,
    dueToday: 0,
    dueNextThreeDays: 0,
    urgentActive: 0,
    completionPct: 0,
  };
  dom.metricsStrip.innerHTML = renderHeroMetrics(metrics, state, state.today, prevMetrics, isInitial);
  runMetricCounters();
  if (isInitial) {
    requestAnimationFrame(() => {
      const bar = dom.metricsStrip.querySelector(".ledger-bar__fill");
      if (bar && bar.dataset.targetWidth) {
        bar.style.width = bar.dataset.targetWidth;
      }
    });
  }
  state.prevMetrics = metrics;
  state.hasRenderedOnce = true;

  // Priority Rail & Client Risk Sections (hidden in 0-item empty mode)
  const hasData = items.length > 0;
  dom.attentionSection.hidden = !hasData;
  dom.clientsSection.hidden = !hasData;

  if (hasData) {
    dom.attentionSummary.textContent = `${attentionItems.length} overdue or blocked`;
    if (attentionItems.length > 8) {
      dom.toggleAttentionAll.hidden = false;
      dom.toggleAttentionAll.textContent = state.showAllAttention
        ? "Horizontal rail"
        : `Expand all ${attentionItems.length}`;
    } else {
      dom.toggleAttentionAll.hidden = true;
    }
    dom.attentionList.classList.toggle("is-grid", state.showAllAttention);
    dom.attentionList.innerHTML = renderPriorityRail(
      attentionItems,
      state.today,
      state.peopleByInitials,
      state.showAllAttention,
      state.expandedPriority
    );

    dom.clientGrid.innerHTML = renderClientGrid(clients, state.client);
  }

  // Filter + Sort + Group Queue
  const filtered = sortItems(
    filterItems(items, state, state.today, state.peopleByInitials),
    state.sort,
    state.today
  );

  const visibleItems = filtered.slice(0, state.pageSizeLimit);
  const activeDescriptors = getActiveFilterDescriptors();

  dom.clearFilters.hidden = activeDescriptors.length === 0;
  const mobileBadgeCount = activeDescriptors.filter((d) => d.key !== "search").length;
  dom.mobileFilterCount.hidden = mobileBadgeCount === 0;
  dom.mobileFilterCount.textContent = String(mobileBadgeCount);

  if (activeDescriptors.length > 0) {
    dom.activeChips.hidden = false;
    dom.activeChips.innerHTML = activeDescriptors
      .map(
        (d) =>
          `<button type="button" class="chip" data-clear-chip="${escapeHtml(d.key)}">${escapeHtml(d.label)} ×</button>`
      )
      .join("");
  } else {
    dom.activeChips.hidden = true;
    dom.activeChips.innerHTML = "";
  }

  dom.queueCount.textContent = items.length
    ? `Showing ${visibleItems.length} of ${filtered.length} matching (${items.length} total)`
    : "0 jobs";

  if (filtered.length === 0) {
    dom.groupedWork.hidden = true;
    dom.paginationBar.hidden = true;
    dom.emptyState.hidden = false;
    dom.emptyState.innerHTML = renderEmptyState({
      datasetMode: state.datasetMode,
      activeFilterLabels: activeDescriptors.map((d) => d.label),
    });
  } else {
    dom.emptyState.hidden = true;
    dom.groupedWork.hidden = false;
    const groups = groupWorkItems(visibleItems, state.today, state.sort);
    dom.groupedWork.innerHTML = renderGroupedWork(groups, state.today, state.peopleByInitials, {
      selectedJobId: state.selectedJobId,
      expandedJobs: state.expandedJobs,
      collapsedGroups: state.collapsedGroups,
    });

    if (animateLayout) {
      playFlip(dom.groupedWork, prevRowRects, "[data-job-row]");
    }

    if (filtered.length > visibleItems.length) {
      const remaining = filtered.length - visibleItems.length;
      dom.paginationBar.hidden = false;
      dom.paginationBar.innerHTML = `
        <span class="pagination-bar__info">Showing ${visibleItems.length} of ${filtered.length} jobs</span>
        <div class="pagination-bar__actions">
          <button type="button" class="btn btn--secondary" data-page-action="more">Load ${Math.min(PAGE_SIZE, remaining)} more</button>
          <button type="button" class="btn btn--ghost" data-page-action="all">Show all ${filtered.length}</button>
        </div>`;
    } else if (filtered.length > PAGE_SIZE) {
      dom.paginationBar.hidden = false;
      dom.paginationBar.innerHTML = `
        <span class="pagination-bar__info">Showing all ${filtered.length} jobs</span>
        <div class="pagination-bar__actions">
          <button type="button" class="btn btn--ghost" data-page-action="collapse">Collapse to ${PAGE_SIZE}</button>
        </div>`;
    } else {
      dom.paginationBar.hidden = true;
    }
  }

  // Refresh open Detail Drawer if selected job exists
  if (state.selectedJobId) {
    const selectedItem = items.find((i) => i.id === state.selectedJobId);
    if (selectedItem) {
      dom.detailContent.innerHTML = renderDetailDrawer(
        selectedItem,
        items,
        state.today,
        state.peopleByInitials
      );
    } else {
      closeDetailDrawer();
    }
  }
}

function openDetailDrawer(jobId) {
  const items = getActiveItems();
  const item = items.find((i) => i.id === jobId);
  if (!item) return;

  state.selectedJobId = jobId;
  dom.detailContent.innerHTML = renderDetailDrawer(item, items, state.today, state.peopleByInitials);
  dom.detailDrawer.classList.add("is-open");
  dom.detailDrawer.setAttribute("aria-hidden", "false");
  dom.detailScrim.classList.add("is-open");
  render();
}

function closeDetailDrawer() {
  state.selectedJobId = null;
  dom.detailDrawer.classList.remove("is-open");
  dom.detailDrawer.setAttribute("aria-hidden", "true");
  dom.detailScrim.classList.remove("is-open");
  render();
}

function openMobileSidebar() {
  dom.sidebar.classList.add("is-open");
  dom.navScrim.classList.add("is-open");
  dom.sidebarOpen.setAttribute("aria-expanded", "true");
}

function closeMobileSidebar() {
  dom.sidebar.classList.remove("is-open");
  dom.navScrim.classList.remove("is-open");
  dom.sidebarOpen.setAttribute("aria-expanded", "false");
}

function syncThemeLabel() {
  const current = document.documentElement.getAttribute("data-theme") || "dark";
  if (dom.themeLabel) {
    dom.themeLabel.textContent = current === "dark" ? "Light" : "Dark";
  }
}

function toggleTheme() {
  const current = document.documentElement.getAttribute("data-theme") || "dark";
  const next = current === "dark" ? "light" : "dark";

  document.documentElement.classList.add("is-theme-transitioning");
  document.documentElement.setAttribute("data-theme", next);
  try {
    localStorage.setItem("wyrd-theme", next);
  } catch {
    // Ignore storage restriction errors
  }
  syncThemeLabel();

  setTimeout(() => {
    document.documentElement.classList.remove("is-theme-transitioning");
  }, 300);
}

function setDatasetMode(mode) {
  if (state.datasetMode === mode) return;
  state.datasetMode = mode;
  state.pageSizeLimit = PAGE_SIZE;
  state.showAllAttention = false;
  state.expandedJobs.clear();
  state.expandedPriority.clear();
  if (mode === "empty") {
    closeDetailDrawer();
  }

  dom.main.classList.remove("is-mode-switching");
  void dom.main.offsetWidth;
  dom.main.classList.add("is-mode-switching");
  render({ animateLayout: false });
}

function bindEvents() {
  attachCardTilt(dom.attentionList, ".priority-card");

  document.querySelectorAll(".theme-toggle-btn").forEach((btn) => {
    btn.addEventListener("click", toggleTheme);
  });

  dom.sidebarOpen.addEventListener("click", openMobileSidebar);
  dom.sidebarClose.addEventListener("click", closeMobileSidebar);
  dom.navScrim.addEventListener("click", closeMobileSidebar);

  dom.cmdkTrigger.addEventListener("click", () => cmdk?.open());
  dom.cmdkTriggerMobile.addEventListener("click", () => cmdk?.open());

  dom.railPrev.addEventListener("click", () => {
    dom.attentionList.scrollBy({ left: -350, behavior: "smooth" });
  });
  dom.railNext.addEventListener("click", () => {
    dom.attentionList.scrollBy({ left: 350, behavior: "smooth" });
  });

  dom.brandReset.addEventListener("click", (e) => {
    e.preventDefault();
    state.datasetMode = "normal";
    resetAllFilters();
    closeMobileSidebar();
    render({ animateLayout: true });
  });

  window.addEventListener("resize", () => {
    updateNavIndicator(dom.sidebarNav, dom.navIndicator);
  });

  document.addEventListener("click", (e) => {
    const groupHeader = e.target.closest("[data-toggle-group]");
    if (groupHeader) {
      const key = groupHeader.dataset.toggleGroup;
      const section = groupHeader.closest(".work-group");
      if (state.collapsedGroups.has(key)) {
        state.collapsedGroups.delete(key);
        section?.classList.remove("is-collapsed");
        groupHeader.setAttribute("aria-expanded", "true");
      } else {
        state.collapsedGroups.add(key);
        section?.classList.add("is-collapsed");
        groupHeader.setAttribute("aria-expanded", "false");
      }
      return;
    }

    const expandPriorityBtn = e.target.closest("[data-expand-priority]");
    if (expandPriorityBtn) {
      const id = expandPriorityBtn.dataset.expandPriority;
      const cardEl = expandPriorityBtn.closest("[data-priority-card]");
      if (state.expandedPriority.has(id)) {
        state.expandedPriority.delete(id);
        cardEl?.classList.remove("is-expanded");
        expandPriorityBtn.setAttribute("aria-expanded", "false");
        expandPriorityBtn.textContent = "Details";
      } else {
        state.expandedPriority.add(id);
        cardEl?.classList.add("is-expanded");
        expandPriorityBtn.setAttribute("aria-expanded", "true");
        expandPriorityBtn.textContent = "Less";
      }
      return;
    }

    const expandBtn = e.target.closest("[data-expand-job]");
    if (expandBtn) {
      const id = expandBtn.dataset.expandJob;
      const rowEl = expandBtn.closest(".job-item");
      if (state.expandedJobs.has(id)) {
        state.expandedJobs.delete(id);
        rowEl?.classList.remove("is-expanded");
        expandBtn.setAttribute("aria-expanded", "false");
      } else {
        state.expandedJobs.add(id);
        rowEl?.classList.add("is-expanded");
        expandBtn.setAttribute("aria-expanded", "true");
      }
      return;
    }

    const triggerBtn = e.target.closest(".dropdown__trigger");
    if (triggerBtn) {
      const dropdown = triggerBtn.closest("[data-dropdown]");
      if (dropdown) toggleDropdown(dropdown.dataset.dropdown);
      return;
    }

    const optionBtn = e.target.closest("[data-dropdown-key]");
    if (optionBtn) {
      const key = optionBtn.dataset.dropdownKey;
      const val = optionBtn.dataset.dropdownValue;
      state[key] = val;
      if (key !== "sort") state.pageSizeLimit = PAGE_SIZE;
      closeAllDropdowns();
      render({ animateLayout: true });
      return;
    }

    if (!e.target.closest("[data-dropdown]") && openDropdownKey) {
      closeAllDropdowns();
    }

    const modeBtn = e.target.closest("[data-dataset-mode]");
    if (modeBtn) {
      setDatasetMode(modeBtn.dataset.datasetMode);
      closeMobileSidebar();
      return;
    }

    const viewBtn = e.target.closest("[data-view]");
    if (viewBtn) {
      state.view = viewBtn.dataset.view;
      state.client = "all";
      state.pageSizeLimit = PAGE_SIZE;
      closeMobileSidebar();
      render({ animateLayout: true });
      return;
    }

    const clientNav = e.target.closest("[data-client-nav]");
    if (clientNav) {
      const targetClient = clientNav.dataset.clientNav;
      state.client = state.client === targetClient ? "all" : targetClient;
      state.view = "all";
      state.pageSizeLimit = PAGE_SIZE;
      closeMobileSidebar();
      render({ animateLayout: true });
      return;
    }

    const clientCard = e.target.closest("[data-client-card]");
    if (clientCard) {
      const targetClient = clientCard.dataset.clientCard;
      state.client = state.client === targetClient ? "all" : targetClient;
      state.pageSizeLimit = PAGE_SIZE;
      render({ animateLayout: true });
      return;
    }

    const metricBtn = e.target.closest("[data-metric-action]");
    if (metricBtn) {
      const action = metricBtn.dataset.metricAction;
      if (action === "done") {
        state.status = state.status === "done" ? "all" : "done";
        state.quick = "all";
      } else {
        state.quick = state.quick === action ? "all" : action;
        if (state.status === "done") state.status = "all";
      }
      state.pageSizeLimit = PAGE_SIZE;
      render({ animateLayout: true });
      return;
    }

    const quickBtn = e.target.closest("[data-quick]");
    if (quickBtn) {
      const q = quickBtn.dataset.quick;
      state.quick = state.quick === q && q !== "all" ? "all" : q;
      state.pageSizeLimit = PAGE_SIZE;
      render({ animateLayout: true });
      return;
    }

    const chipBtn = e.target.closest("[data-clear-chip]");
    if (chipBtn) {
      const key = chipBtn.dataset.clearChip;
      if (key === "search") {
        state.search = "";
        dom.searchInput.value = "";
      } else if (key === "showDone") {
        state.showDone = true;
      } else {
        state[key] = "all";
      }
      state.pageSizeLimit = PAGE_SIZE;
      render({ animateLayout: true });
      return;
    }

    const emptyAction = e.target.closest("[data-empty-action]");
    if (emptyAction) {
      const act = emptyAction.dataset.emptyAction;
      if (act === "restore-normal") setDatasetMode("normal");
      else if (act === "load-overloaded") setDatasetMode("overloaded");
      else if (act === "clear-filters") {
        resetAllFilters();
        render({ animateLayout: true });
      }
      return;
    }

    const pageAction = e.target.closest("[data-page-action]");
    if (pageAction) {
      const act = pageAction.dataset.pageAction;
      if (act === "more") state.pageSizeLimit += PAGE_SIZE;
      else if (act === "all") state.pageSizeLimit = Number.MAX_SAFE_INTEGER;
      else if (act === "collapse") state.pageSizeLimit = PAGE_SIZE;
      render({ animateLayout: false });
      return;
    }

    const jobEl = e.target.closest("[data-job-id]");
    if (jobEl) {
      openDetailDrawer(jobEl.dataset.jobId);
      return;
    }

    if (e.target.closest("#detail-close") || e.target === dom.detailScrim) {
      closeDetailDrawer();
      return;
    }

    const detailClient = e.target.closest("[data-detail-filter-client]");
    if (detailClient) {
      state.client = detailClient.dataset.detailFilterClient;
      state.pageSizeLimit = PAGE_SIZE;
      closeDetailDrawer();
      render({ animateLayout: true });
      return;
    }

    const detailOwner = e.target.closest("[data-detail-filter-owner]");
    if (detailOwner) {
      state.owner = detailOwner.dataset.detailFilterOwner;
      state.pageSizeLimit = PAGE_SIZE;
      closeDetailDrawer();
      render({ animateLayout: true });
      return;
    }

    const copyBtn = e.target.closest("#copy-job-id");
    if (copyBtn) {
      const id = copyBtn.dataset.copyId || state.selectedJobId;
      copyTextToClipboard(id).then((ok) => {
        copyBtn.focus({ preventScroll: true });
        if (ok) {
          clearTimeout(copyBtnTimer);
          copyBtn.textContent = "Copied!";
          showToast("Job ID copied!", "success", id);
          copyBtnTimer = setTimeout(() => {
            if (document.body.contains(copyBtn)) copyBtn.textContent = "Copy ID";
          }, 1400);
        } else {
          showToast("Failed to copy job ID.", "error", id);
        }
      });
    }
  });

  document.addEventListener("keydown", (e) => {
    if (openDropdownKey) {
      const dropdown = document.querySelector(`[data-dropdown="${openDropdownKey}"]`);
      if (dropdown) {
        const options = [...dropdown.querySelectorAll(".dropdown__option")];
        if (options.length) {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const idx = options.indexOf(document.activeElement);
            const nextIdx =
              e.key === "ArrowDown"
                ? (idx + 1) % options.length
                : (idx - 1 + options.length) % options.length;
            options[nextIdx].focus();
            return;
          }
          if (e.key === "Enter" && document.activeElement?.matches("[data-dropdown-key]")) {
            e.preventDefault();
            document.activeElement.click();
            return;
          }
        }
      }
    }

    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (cmdk?.isOpen()) cmdk.close();
      else cmdk?.open();
      return;
    }

    if (e.key === "Escape") {
      if (openDropdownKey) closeAllDropdowns();
      else if (cmdk?.isOpen()) cmdk.close();
      else if (state.selectedJobId) closeDetailDrawer();
      else if (dom.sidebar.classList.contains("is-open")) closeMobileSidebar();
      return;
    }

    if (
      e.key === "/" &&
      document.activeElement !== dom.searchInput &&
      !cmdk?.isOpen() &&
      !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)
    ) {
      e.preventDefault();
      dom.searchInput.focus();
    }
  });

  dom.searchInput.addEventListener("input", (e) => {
    state.search = e.target.value;
    state.pageSizeLimit = PAGE_SIZE;
    render({ animateLayout: true });
  });

  dom.clearFilters.addEventListener("click", () => {
    resetAllFilters();
    render({ animateLayout: true });
  });

  dom.clearClientCard.addEventListener("click", () => {
    state.client = "all";
    state.pageSizeLimit = PAGE_SIZE;
    render({ animateLayout: true });
  });

  dom.toggleDoneVisibility.addEventListener("click", () => {
    state.showDone = !state.showDone;
    render({ animateLayout: true });
  });

  dom.toggleAttentionAll.addEventListener("click", () => {
    state.showAllAttention = !state.showAllAttention;
    render();
  });

  dom.mobileFilterToggle.addEventListener("click", () => {
    const isOpen = dom.filterControls.classList.toggle("is-open");
    dom.mobileFilterToggle.setAttribute("aria-expanded", String(isOpen));
  });

  dom.retryLoad.addEventListener("click", init);
}

async function init() {
  dom.errorBanner.hidden = true;
  showSkeletons();
  startRotatingPhrase(
    dom.heroRotator,
    ["Unblock the work.", "Stay ahead.", "Make things move.", "Nothing slips through."],
    3400
  );
  initScrollReveals(".scroll-reveal");

  try {
    const data = await loadStudioData();
    state.today = data.today;
    state.baseItems = data.baseItems;
    state.people = data.people;
    state.peopleByInitials = data.peopleByInitials;
    state.clientBrands = data.clientBrands;

    const params = new URLSearchParams(window.location.search);
    const urlState = params.get("state");
    if (urlState === "overloaded" || urlState === "empty" || urlState === "normal") {
      state.datasetMode = urlState;
    }

    cmdk = createCommandPalette({
      backdropEl: dom.cmdkBackdrop,
      dialogEl: dom.cmdkDialog,
      inputEl: dom.cmdkInput,
      listEl: dom.cmdkList,
      getItems: getActiveItems,
      getClients: () => computeClientHealth(getActiveItems(), state.today, state.clientBrands),
      onSelectJob: (jobId) => openDetailDrawer(jobId),
      onRunAction: (action) => {
        if (action.kind === "view") {
          state.view = action.value;
          state.client = "all";
        } else if (action.kind === "quick") {
          state.quick = action.value;
        } else if (action.kind === "client") {
          state.client = action.value;
          state.view = "all";
        } else if (action.kind === "mode") {
          setDatasetMode(action.value);
          return;
        } else if (action.kind === "theme") {
          toggleTheme();
          return;
        } else if (action.kind === "clear") {
          resetAllFilters();
        }
        state.pageSizeLimit = PAGE_SIZE;
        render({ animateLayout: true });
      },
    });

    render();
  } catch (err) {
    dom.errorBanner.hidden = false;
    dom.errorMessage.textContent = err instanceof Error ? err.message : "Could not load JSON data.";
    dom.subtitle.textContent = "Data load failed";
  }
}

syncThemeLabel();
bindEvents();
init();
