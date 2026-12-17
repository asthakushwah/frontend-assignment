// Application state controller, animated custom dropdowns, FLIP transitions, counters, & Cmd+K palette.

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
  sortItems,
} from "./js/filters.js";
import {
  animateCount,
  capturePositions,
  playFlip,
  updateNavIndicator,
} from "./js/motion.js";
import {
  escapeHtml,
  renderAttentionCards,
  renderClientGrid,
  renderDesktopRows,
  renderDetailDrawer,
  renderEmptyState,
  renderMetricsStrip,
  renderMobileCards,
  renderSidebarClients,
  renderSkeletons,
} from "./js/render.js";

const PAGE_SIZE = 50;

const VIEW_TITLES = {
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

  datasetMode: "normal", // "normal" | "overloaded" | "empty"
  view: "all", // "all" | "attention" | "preprod" | "post"
  quick: "all", // "all" | "overdue" | "due_soon" | "blocked" | "urgent_high"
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
  pageTitle: document.getElementById("page-title"),
  subtitle: document.getElementById("subtitle"),
  themeLabel: document.getElementById("theme-label"),

  errorBanner: document.getElementById("error-banner"),
  errorMessage: document.getElementById("error-message"),
  retryLoad: document.getElementById("retry-load"),

  metricsStrip: document.getElementById("metrics-strip"),
  triageLayout: document.getElementById("triage-layout"),
  attentionSection: document.getElementById("attention-section"),
  attentionSummary: document.getElementById("attention-summary"),
  toggleAttentionAll: document.getElementById("toggle-attention-all"),
  attentionList: document.getElementById("attention-list"),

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

  tableWrap: document.getElementById("table-wrap"),
  workRows: document.getElementById("work-rows"),
  mobileCards: document.getElementById("mobile-cards"),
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
};

let cmdk = null;
let openDropdownKey = null;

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
    chips.push({ key: "view", label: `View: ${VIEW_TITLES[state.view]}` });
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
  dom.workRows.innerHTML = sk.rows;
}

function runMetricCounters() {
  dom.metricsStrip.querySelectorAll("[data-count-key]").forEach((el) => {
    const from = Number(el.dataset.from);
    const to = Number(el.dataset.to);
    animateCount(el, from, to, 440);
  });
}

function render({ animateLayout = false } = {}) {
  const prevRowRects = animateLayout ? capturePositions(dom.workRows, "tr[data-job-id]") : null;
  const prevCardRects = animateLayout ? capturePositions(dom.mobileCards, ".job-card[data-job-id]") : null;

  const items = getActiveItems();
  const metrics = computeMetrics(items, state.today);
  const clients = computeClientHealth(items, state.today, state.clientBrands);
  const attentionItems = getAttentionItems(items, state.today);

  syncDropdowns(items);
  syncControlsUI();

  // Header & Date context
  dom.todayDate.textContent = state.today ? formatFullDate(state.today) : "";
  dom.pageTitle.textContent = state.client !== "all" ? state.client : VIEW_TITLES[state.view];

  if (state.datasetMode === "overloaded") {
    dom.modeBadge.hidden = false;
    dom.modeBadge.textContent = "5× Overloaded · 250 jobs";
  } else if (state.datasetMode === "empty") {
    dom.modeBadge.hidden = false;
    dom.modeBadge.textContent = "Empty State";
  } else {
    dom.modeBadge.hidden = true;
  }

  dom.subtitle.textContent = items.length
    ? `${metrics.active} active · ${metrics.done} completed across ${clients.length} clients (${metrics.total} total)`
    : "0 items loaded in the current workspace preview";

  // Sidebar Counts, Clients & Gliding Indicator
  dom.navCountAll.textContent = metrics.total;
  dom.navCountAttention.textContent = metrics.attention;
  dom.navCountPreprod.textContent = metrics.preprod;
  dom.navCountPost.textContent = metrics.post;
  dom.clientLinks.innerHTML = renderSidebarClients(clients, state.client);
  requestAnimationFrame(() => updateNavIndicator(dom.sidebarNav, dom.navIndicator));

  // Metrics Strip with Smooth Number Counting
  const prevMetrics = state.prevMetrics || { total: 0, active: 0, done: 0, overdue: 0, blocked: 0, dueToday: 0, dueNextThreeDays: 0, urgentActive: 0, completionPct: 0 };
  dom.metricsStrip.innerHTML = renderMetricsStrip(metrics, state, state.today, prevMetrics);
  runMetricCounters();
  state.prevMetrics = metrics;

  // Triage & Client Risk (hidden in 0-item empty mode)
  const hasData = items.length > 0;
  dom.triageLayout.hidden = !hasData;

  if (hasData) {
    dom.attentionSummary.textContent = `${attentionItems.length} overdue or blocked`;
    if (attentionItems.length > 5) {
      dom.toggleAttentionAll.hidden = false;
      dom.toggleAttentionAll.textContent = state.showAllAttention
        ? "Show top 5"
        : `Show all ${attentionItems.length}`;
    } else {
      dom.toggleAttentionAll.hidden = true;
    }
    dom.attentionList.innerHTML = renderAttentionCards(
      attentionItems,
      state.today,
      state.peopleByInitials,
      state.showAllAttention
    );

    dom.clientGrid.innerHTML = renderClientGrid(clients, state.client);
  }

  // Filter + Sort Queue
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
    dom.tableWrap.hidden = true;
    dom.mobileCards.hidden = true;
    dom.paginationBar.hidden = true;
    dom.emptyState.hidden = false;
    dom.emptyState.innerHTML = renderEmptyState({
      datasetMode: state.datasetMode,
      activeFilterLabels: activeDescriptors.map((d) => d.label),
    });
  } else {
    dom.emptyState.hidden = true;
    dom.tableWrap.hidden = false;
    dom.mobileCards.hidden = false;
    dom.workRows.innerHTML = renderDesktopRows(visibleItems, state.today, state.peopleByInitials, state.selectedJobId);
    dom.mobileCards.innerHTML = renderMobileCards(visibleItems, state.today, state.peopleByInitials);

    if (animateLayout) {
      playFlip(dom.workRows, prevRowRects, "tr[data-job-id]");
      playFlip(dom.mobileCards, prevCardRects, ".job-card[data-job-id]");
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

  // Refresh open Detail Drawer if selected job still exists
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
  const current = document.documentElement.getAttribute("data-theme") || "light";
  if (dom.themeLabel) {
    dom.themeLabel.textContent = current === "dark" ? "Light" : "Dark";
  }
}

function toggleTheme() {
  const current = document.documentElement.getAttribute("data-theme") || "light";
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
  }, 260);
}

function setDatasetMode(mode) {
  if (state.datasetMode === mode) return;
  state.datasetMode = mode;
  state.pageSizeLimit = PAGE_SIZE;
  state.showAllAttention = false;
  if (mode === "empty") {
    closeDetailDrawer();
  }

  dom.main.classList.remove("is-mode-switching");
  void dom.main.offsetWidth;
  dom.main.classList.add("is-mode-switching");
  render({ animateLayout: false });
}

function bindEvents() {
  document.querySelectorAll(".theme-toggle-btn").forEach((btn) => {
    btn.addEventListener("click", toggleTheme);
  });

  dom.sidebarOpen.addEventListener("click", openMobileSidebar);
  dom.sidebarClose.addEventListener("click", closeMobileSidebar);
  dom.navScrim.addEventListener("click", closeMobileSidebar);

  dom.cmdkTrigger.addEventListener("click", () => cmdk?.open());
  dom.cmdkTriggerMobile.addEventListener("click", () => cmdk?.open());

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
    // Custom animated dropdowns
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
    if (copyBtn && navigator.clipboard) {
      const id = copyBtn.dataset.copyId;
      navigator.clipboard.writeText(id).then(() => {
        copyBtn.textContent = "Copied!";
        setTimeout(() => {
          if (document.body.contains(copyBtn)) copyBtn.textContent = "Copy ID";
        }, 1400);
      }).catch(() => {});
    }
  });

  // Keyboard interactions: Cmd/Ctrl+K, /, Escape, Enter on rows
  dom.workRows.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      const row = e.target.closest("[data-job-id]");
      if (row) {
        e.preventDefault();
        openDetailDrawer(row.dataset.jobId);
      }
    }
  });

  // Keyboard navigation inside custom filter dropdowns
  document.addEventListener("keydown", (e) => {
    if (!openDropdownKey) return;
    const dropdown = document.querySelector(`[data-dropdown="${openDropdownKey}"]`);
    if (!dropdown) return;
    const options = [...dropdown.querySelectorAll(".dropdown__option")];
    if (!options.length) return;

    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const idx = options.indexOf(document.activeElement);
      const nextIdx =
        e.key === "ArrowDown"
          ? (idx + 1) % options.length
          : (idx - 1 + options.length) % options.length;
      options[nextIdx].focus();
    } else if (e.key === "Enter" && document.activeElement?.matches("[data-dropdown-key]")) {
      e.preventDefault();
      document.activeElement.click();
    }
  });

  document.addEventListener("keydown", (e) => {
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
