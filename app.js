// Application state controller, event wiring, theme persistence, and initialization.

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
  escapeHtml,
  renderAttentionCards,
  renderClientGrid,
  renderDesktopRows,
  renderDetailDrawer,
  renderEmptyState,
  renderMetricsStrip,
  renderMobileCards,
  renderSidebarClients,
} from "./js/render.js";

const PAGE_SIZE = 50;

const VIEW_TITLES = {
  all: "All work",
  attention: "Needs attention",
  preprod: "Pre-production",
  post: "Post & delivery",
};

const state = {
  today: "",
  baseItems: [],
  people: [],
  peopleByInitials: new Map(),
  clientBrands: new Map(),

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
  sidebar: document.getElementById("sidebar"),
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
  filterClient: document.getElementById("filter-client"),
  filterStatus: document.getElementById("filter-status"),
  filterPriority: document.getElementById("filter-priority"),
  filterOwner: document.getElementById("filter-owner"),
  sortSelect: document.getElementById("sort-select"),
  clearFilters: document.getElementById("clear-filters"),
  activeChips: document.getElementById("active-chips"),

  tableWrap: document.getElementById("table-wrap"),
  workRows: document.getElementById("work-rows"),
  mobileCards: document.getElementById("mobile-cards"),
  emptyState: document.getElementById("empty-state"),
  paginationBar: document.getElementById("pagination-bar"),

  detailDrawer: document.getElementById("detail-drawer"),
  detailContent: document.getElementById("detail-content"),
};

function getActiveItems() {
  if (state.datasetMode === "empty") return [];
  if (state.datasetMode === "overloaded") return buildOverloadedDataset(state.baseItems);
  return state.baseItems;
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
  dom.filterClient.value = "all";
  dom.filterStatus.value = "all";
  dom.filterPriority.value = "all";
  dom.filterOwner.value = "all";
}

function populateSelectOptions(items) {
  const clients = [...new Set(items.map((i) => i.client))].sort();
  const prevClient = state.client;
  dom.filterClient.innerHTML =
    `<option value="all">All clients</option>` +
    clients.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
  dom.filterClient.value = clients.includes(prevClient) ? prevClient : "all";
  if (dom.filterClient.value !== prevClient) state.client = "all";

  const owners = [...new Set(items.flatMap((i) => i.owners))].sort();
  const prevOwner = state.owner;
  dom.filterOwner.innerHTML =
    `<option value="all">All owners</option>` +
    owners
      .map((init) => {
        const person = state.peopleByInitials.get(init);
        const label = person ? `${init} — ${person.name}` : init;
        return `<option value="${escapeHtml(init)}">${escapeHtml(label)}</option>`;
      })
      .join("");
  dom.filterOwner.value = owners.includes(prevOwner) ? prevOwner : "all";
  if (dom.filterOwner.value !== prevOwner) state.owner = "all";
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

  dom.filterClient.value = state.client;
  dom.filterStatus.value = state.status;
  dom.filterPriority.value = state.priority;
  dom.filterOwner.value = state.owner;
  dom.sortSelect.value = state.sort;
  dom.toggleDoneVisibility.textContent = state.showDone ? "Hide completed" : "Show completed";
  dom.clearClientCard.hidden = state.client === "all";
}

function render() {
  const items = getActiveItems();
  const metrics = computeMetrics(items, state.today);
  const clients = computeClientHealth(items, state.today, state.clientBrands);
  const attentionItems = getAttentionItems(items, state.today);

  populateSelectOptions(items);
  syncControlsUI();

  // Header & Date context
  dom.todayDate.textContent = state.today ? formatFullDate(state.today) : "";
  dom.pageTitle.textContent = state.client !== "all" ? state.client : VIEW_TITLES[state.view];

  if (state.datasetMode === "overloaded") {
    dom.modeBadge.hidden = false;
    dom.modeBadge.textContent = "5× Overloaded Preview · 250 jobs";
  } else if (state.datasetMode === "empty") {
    dom.modeBadge.hidden = false;
    dom.modeBadge.textContent = "Empty State Preview";
  } else {
    dom.modeBadge.hidden = true;
  }

  dom.subtitle.textContent = items.length
    ? `${metrics.active} active · ${metrics.done} completed across ${clients.length} clients (${metrics.total} total)`
    : "0 items loaded in the current workspace preview";

  // Sidebar Counts & Clients
  dom.navCountAll.textContent = metrics.total;
  dom.navCountAttention.textContent = metrics.attention;
  dom.navCountPreprod.textContent = metrics.preprod;
  dom.navCountPost.textContent = metrics.post;
  dom.clientLinks.innerHTML = renderSidebarClients(clients, state.client);

  // Metrics Strip
  dom.metricsStrip.innerHTML = renderMetricsStrip(metrics, state, state.today);

  // Attention & Client sections (hide in pure 0-item empty mode so empty state takes focus)
  const hasData = items.length > 0;
  dom.attentionSection.hidden = !hasData;
  dom.clientsSection.hidden = !hasData;

  if (hasData) {
    dom.attentionSummary.textContent = `${attentionItems.length} overdue or blocked`;
    if (attentionItems.length > 6) {
      dom.toggleAttentionAll.hidden = false;
      dom.toggleAttentionAll.textContent = state.showAllAttention
        ? "Show top 6"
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

  // Refresh open Detail Drawer if selected job still exists in current dataset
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
  dom.detailDrawer.hidden = false;
  dom.detailDrawer.setAttribute("aria-hidden", "false");
  dom.detailScrim.hidden = false;
  render();
}

function closeDetailDrawer() {
  state.selectedJobId = null;
  dom.detailDrawer.hidden = true;
  dom.detailDrawer.setAttribute("aria-hidden", "true");
  dom.detailScrim.hidden = true;
  render();
}

function openMobileSidebar() {
  dom.sidebar.classList.add("is-open");
  dom.navScrim.hidden = false;
  dom.sidebarOpen.setAttribute("aria-expanded", "true");
}

function closeMobileSidebar() {
  dom.sidebar.classList.remove("is-open");
  dom.navScrim.hidden = true;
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
  document.documentElement.setAttribute("data-theme", next);
  try {
    localStorage.setItem("wyrd-theme", next);
  } catch {
    // Ignore storage restriction errors
  }
  syncThemeLabel();
}

function setDatasetMode(mode) {
  state.datasetMode = mode;
  state.pageSizeLimit = PAGE_SIZE;
  state.showAllAttention = false;
  if (mode === "empty") {
    state.selectedJobId = null;
  }
  render();
}

function bindEvents() {
  // Theme toggles (desktop & mobile)
  document.querySelectorAll(".theme-toggle-btn").forEach((btn) => {
    btn.addEventListener("click", toggleTheme);
  });

  // Mobile sidebar
  dom.sidebarOpen.addEventListener("click", openMobileSidebar);
  dom.sidebarClose.addEventListener("click", closeMobileSidebar);
  dom.navScrim.addEventListener("click", closeMobileSidebar);

  dom.brandReset.addEventListener("click", (e) => {
    e.preventDefault();
    state.datasetMode = "normal";
    resetAllFilters();
    closeMobileSidebar();
    render();
  });

  // Dataset mode buttons
  document.addEventListener("click", (e) => {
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
      render();
      return;
    }

    const clientNav = e.target.closest("[data-client-nav]");
    if (clientNav) {
      const targetClient = clientNav.dataset.clientNav;
      state.client = state.client === targetClient ? "all" : targetClient;
      state.view = "all";
      state.pageSizeLimit = PAGE_SIZE;
      closeMobileSidebar();
      render();
      return;
    }

    const clientCard = e.target.closest("[data-client-card]");
    if (clientCard) {
      const targetClient = clientCard.dataset.clientCard;
      state.client = state.client === targetClient ? "all" : targetClient;
      state.pageSizeLimit = PAGE_SIZE;
      render();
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
      render();
      return;
    }

    const quickBtn = e.target.closest("[data-quick]");
    if (quickBtn) {
      const q = quickBtn.dataset.quick;
      state.quick = state.quick === q && q !== "all" ? "all" : q;
      state.pageSizeLimit = PAGE_SIZE;
      render();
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
      render();
      return;
    }

    const emptyAction = e.target.closest("[data-empty-action]");
    if (emptyAction) {
      const act = emptyAction.dataset.emptyAction;
      if (act === "restore-normal") setDatasetMode("normal");
      else if (act === "load-overloaded") setDatasetMode("overloaded");
      else if (act === "clear-filters") {
        resetAllFilters();
        render();
      }
      return;
    }

    const pageAction = e.target.closest("[data-page-action]");
    if (pageAction) {
      const act = pageAction.dataset.pageAction;
      if (act === "more") state.pageSizeLimit += PAGE_SIZE;
      else if (act === "all") state.pageSizeLimit = Number.MAX_SAFE_INTEGER;
      else if (act === "collapse") state.pageSizeLimit = PAGE_SIZE;
      render();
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
      return;
    }

    const detailOwner = e.target.closest("[data-detail-filter-owner]");
    if (detailOwner) {
      state.owner = detailOwner.dataset.detailFilterOwner;
      state.pageSizeLimit = PAGE_SIZE;
      closeDetailDrawer();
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

  // Keyboard support for table rows & shortcuts
  dom.workRows.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      const row = e.target.closest("[data-job-id]");
      if (row) {
        e.preventDefault();
        openDetailDrawer(row.dataset.jobId);
      }
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (state.selectedJobId) closeDetailDrawer();
      else if (dom.sidebar.classList.contains("is-open")) closeMobileSidebar();
    } else if (
      e.key === "/" &&
      document.activeElement !== dom.searchInput &&
      !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)
    ) {
      e.preventDefault();
      dom.searchInput.focus();
    }
  });

  // Inputs & Selects
  dom.searchInput.addEventListener("input", (e) => {
    state.search = e.target.value;
    state.pageSizeLimit = PAGE_SIZE;
    render();
  });

  dom.filterClient.addEventListener("change", (e) => {
    state.client = e.target.value;
    state.pageSizeLimit = PAGE_SIZE;
    render();
  });

  dom.filterStatus.addEventListener("change", (e) => {
    state.status = e.target.value;
    state.pageSizeLimit = PAGE_SIZE;
    render();
  });

  dom.filterPriority.addEventListener("change", (e) => {
    state.priority = e.target.value;
    state.pageSizeLimit = PAGE_SIZE;
    render();
  });

  dom.filterOwner.addEventListener("change", (e) => {
    state.owner = e.target.value;
    state.pageSizeLimit = PAGE_SIZE;
    render();
  });

  dom.sortSelect.addEventListener("change", (e) => {
    state.sort = e.target.value;
    render();
  });

  dom.clearFilters.addEventListener("click", () => {
    resetAllFilters();
    render();
  });

  dom.clearClientCard.addEventListener("click", () => {
    state.client = "all";
    state.pageSizeLimit = PAGE_SIZE;
    render();
  });

  dom.toggleDoneVisibility.addEventListener("click", () => {
    state.showDone = !state.showDone;
    render();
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
  try {
    const data = await loadStudioData();
    state.today = data.today;
    state.baseItems = data.baseItems;
    state.people = data.people;
    state.peopleByInitials = data.peopleByInitials;
    state.clientBrands = data.clientBrands;

    // Optional URL parameter support (?state=overloaded or ?state=empty)
    const params = new URLSearchParams(window.location.search);
    const urlState = params.get("state");
    if (urlState === "overloaded" || urlState === "empty" || urlState === "normal") {
      state.datasetMode = urlState;
    }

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
