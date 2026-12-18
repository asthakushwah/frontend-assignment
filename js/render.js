// Pure HTML template renderers with XSS-safe escaping, typographic ledger, and grouped lanes.

import {
  STATUS_META,
  diffDays,
  formatFullDate,
  formatRelativeDue,
  formatShortDate,
  isItemBlocked,
  isItemOverdue,
} from "./data.js";

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[ch]);
}

const ICONS = {
  alert: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/></svg>`,
  blocked: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/></svg>`,
  progress: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>`,
  review: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`,
  todo: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/></svg>`,
  done: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>`,
  urgent: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>`,
  high: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 7-7 7 7"/><path d="M12 19V5"/></svg>`,
  chevronRight: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>`,
  chevronDown: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>`,
  close: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`,
};

function getClientMonogram(name) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

function renderEmptyIllustration(mode) {
  if (mode === "empty") {
    return `
      <svg class="empty-illustration" viewBox="0 0 96 76" fill="none" aria-hidden="true">
        <rect x="14" y="20" width="68" height="44" rx="7" stroke="currentColor" stroke-width="1.5" stroke-opacity="0.35"/>
        <path class="empty-illustration__stroke" d="M14 44h19l6 8h18l6-8h19" stroke="var(--lime)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
        <g class="empty-illustration__float">
          <rect x="30" y="9" width="36" height="22" rx="4" fill="var(--bg-surface)" stroke="currentColor" stroke-width="1.5"/>
          <line x1="37" y1="17" x2="59" y2="17" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-opacity="0.65"/>
          <line x1="37" y1="23" x2="51" y2="23" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-opacity="0.35"/>
        </g>
      </svg>`;
  }

  return `
    <svg class="empty-illustration" viewBox="0 0 96 76" fill="none" aria-hidden="true">
      <g class="empty-illustration__float">
        <circle cx="43" cy="34" r="18" stroke="currentColor" stroke-width="1.6"/>
        <path class="empty-illustration__stroke" d="m56 47 14 14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
        <path class="empty-illustration__stroke" d="m37 28 12 12M49 28 37 40" stroke="var(--coral)" stroke-width="1.7" stroke-linecap="round"/>
      </g>
    </svg>`;
}

export function renderStatusBadge(status) {
  const label = STATUS_META[status]?.label || status;
  const iconMap = {
    blocked: ICONS.blocked,
    in_progress: ICONS.progress,
    client_review: ICONS.review,
    todo: ICONS.todo,
    done: ICONS.done,
  };
  return `<span class="badge badge--${escapeHtml(status)}">${iconMap[status] || ""}${escapeHtml(label)}</span>`;
}

export function renderPriorityTag(priority) {
  const icon = priority === "urgent" ? ICONS.urgent : priority === "high" ? ICONS.high : "";
  return `<span class="priority-tag priority-tag--${escapeHtml(priority)}">${icon}${escapeHtml(priority)}</span>`;
}

export function renderOwnerBadges(owners, peopleByInitials) {
  return owners
    .map((init) => {
      const person = peopleByInitials.get(init);
      const title = person ? `${person.name} · ${person.role}` : init;
      return `<span class="owner-avatar" data-tooltip="${escapeHtml(title)}">${escapeHtml(init)}</span>`;
    })
    .join("");
}

export function renderSkeletons() {
  return {
    metrics: Array.from({ length: 4 })
      .map(
        () => `
      <div class="ledger-item">
        <div class="skeleton-block" style="width:62px;height:10px"></div>
        <div class="skeleton-block" style="width:48px;height:34px;margin-top:6px"></div>
        <div class="skeleton-block" style="width:92px;height:11px;margin-top:6px"></div>
      </div>`
      )
      .join(""),
    attention: Array.from({ length: 4 })
      .map(
        () => `
      <div class="priority-card" style="border-top-color:var(--border)">
        <div class="skeleton-block" style="width:150px;height:18px"></div>
        <div class="skeleton-block" style="width:90%;height:18px"></div>
        <div class="skeleton-block" style="width:65%;height:12px"></div>
      </div>`
      )
      .join(""),
    clients: Array.from({ length: 5 })
      .map(
        () => `
      <div class="client-ledger-item">
        <div class="skeleton-block" style="width:120px;height:18px"></div>
        <div class="skeleton-block" style="width:140px;height:12px"></div>
        <div class="skeleton-block" style="width:100%;height:4px"></div>
      </div>`
      )
      .join(""),
    grouped: `
      <div class="work-group">
        <div style="padding:14px 4px"><div class="skeleton-block" style="width:180px;height:14px"></div></div>
        ${Array.from({ length: 4 })
          .map(() => `<div style="padding:14px 4px;border-top:1px solid var(--border)"><div class="skeleton-block" style="width:100%;height:18px"></div></div>`)
          .join("")}
      </div>`,
  };
}

export function renderSidebarClients(clients, selectedClient) {
  if (!clients.length) {
    return `<p class="section__meta" style="padding: 4px 10px;">No accounts loaded</p>`;
  }

  return clients
    .map((c) => {
      const active = selectedClient === c.name ? "is-active" : "";
      const hasRisk = c.atRisk > 0;
      return `
        <button type="button" class="nav-link ${active}" data-client-nav="${escapeHtml(c.name)}">
          <span class="nav-link__label">${escapeHtml(c.name)}</span>
          <span class="nav-link__count ${hasRisk ? "nav-link__count--alert" : ""}" title="${c.atRisk} at risk · ${c.active} active">${hasRisk ? `${c.atRisk}!` : c.active}</span>
        </button>`;
    })
    .join("");
}

export function renderHeroMetrics(metrics, state, today, prevMetrics, isInitial) {
  const todayLabel = formatShortDate(today);
  const p = prevMetrics || metrics;
  const delay = isInitial ? 520 : 0;

  return `
    <button type="button" class="ledger-item ledger-item--coral ${state.quick === "overdue" ? "is-active" : ""}" data-metric-action="overdue">
      <span class="ledger-item__label">Overdue</span>
      <span class="ledger-item__value" data-count-key="overdue" data-from="${p.overdue}" data-to="${metrics.overdue}" data-delay="${delay}">${p.overdue}</span>
      <span class="ledger-item__hint">${metrics.overdue > 0 ? `Past due before ${escapeHtml(todayLabel)}` : "None overdue"}</span>
    </button>

    <button type="button" class="ledger-item ledger-item--amber ${state.quick === "blocked" ? "is-active" : ""}" data-metric-action="blocked">
      <span class="ledger-item__label">Blocked</span>
      <span class="ledger-item__value" data-count-key="blocked" data-from="${p.blocked}" data-to="${metrics.blocked}" data-delay="${delay}">${p.blocked}</span>
      <span class="ledger-item__hint">${metrics.blocked > 0 ? "Waiting to unblock" : "No blockers"}</span>
    </button>

    <button type="button" class="ledger-item ledger-item--lime ${state.quick === "due_soon" ? "is-active" : ""}" data-metric-action="due_soon">
      <span class="ledger-item__label">Due ≤3 days</span>
      <span class="ledger-item__value" data-count-key="dueNextThreeDays" data-from="${p.dueNextThreeDays}" data-to="${metrics.dueNextThreeDays}" data-delay="${delay}">${p.dueNextThreeDays}</span>
      <span class="ledger-item__hint">${metrics.dueToday} due today · ${metrics.urgentActive} urgent</span>
    </button>

    <button type="button" class="ledger-item ledger-item--done ${state.status === "done" ? "is-active" : ""}" data-metric-action="done">
      <span class="ledger-item__label">Completed</span>
      <span class="ledger-item__value"><span data-count-key="completionPct" data-from="${p.completionPct}" data-to="${metrics.completionPct}" data-delay="${delay}">${p.completionPct}</span><span class="ledger-item__unit">%</span></span>
      <span class="ledger-item__hint">${metrics.done}/${metrics.total} done · ${metrics.active} active</span>
      <span class="ledger-bar" aria-hidden="true">
        <span class="ledger-bar__fill" data-target-width="${metrics.completionPct}%" style="width:${isInitial ? 0 : metrics.completionPct}%"></span>
      </span>
    </button>
  `;
}

export function renderPriorityRail(attentionItems, today, peopleByInitials, showAll, expandedPriority = new Set()) {
  if (!attentionItems.length) {
    return `
      <div class="attention-all-clear">
        ${ICONS.done}
        <span>Zero overdue or blocked items right now. Every active deliverable is on schedule for ${escapeHtml(formatShortDate(today))}.</span>
      </div>`;
  }

  const visible = showAll ? attentionItems : attentionItems.slice(0, 8);

  return visible
    .map((item) => {
      const overdue = isItemOverdue(item, today);
      const blocked = isItemBlocked(item);
      const cardMod =
        overdue && blocked
          ? "priority-card--overdue-blocked"
          : blocked
          ? "priority-card--blocked"
          : "";
      const isExpanded = expandedPriority.has(item.id);

      const relDue = formatRelativeDue(item, today);
      const reasonText =
        overdue && blocked
          ? `${relDue} · Blocked`
          : overdue
          ? relDue
          : `Blocked · Due ${formatShortDate(item.due)}`;

      const ownerDetails = item.owners
        .map((init) => {
          const person = peopleByInitials.get(init);
          return person ? `${person.name} (${person.role})` : init;
        })
        .join(", ");

      return `
        <article class="priority-card ${cardMod} ${isExpanded ? "is-expanded" : ""}" data-priority-card="${escapeHtml(item.id)}">
          <div class="priority-card__top">
            <span class="priority-reason ${overdue ? "priority-reason--coral" : "priority-reason--amber"}">
              ${overdue ? ICONS.alert : ICONS.blocked}
              <span>${escapeHtml(reasonText)}</span>
            </span>
            <span class="job-id">${escapeHtml(item.id)}</span>
          </div>

          <button type="button" class="priority-card__body" data-job-id="${escapeHtml(item.id)}">
            <h3 class="priority-card__title">${escapeHtml(item.title)}</h3>
            <p class="priority-card__account">
              <strong>${escapeHtml(item.client)}</strong>
              <span aria-hidden="true">·</span>
              <span>${escapeHtml(item.brand)}</span>
            </p>
            <div class="priority-card__badges">
              ${renderStatusBadge(item.status)}
              ${item.priority === "urgent" || item.priority === "high" ? renderPriorityTag(item.priority) : ""}
            </div>
          </button>

          <div class="priority-card__foot">
            <span class="priority-card__meta" title="${escapeHtml(ownerDetails)}">
              ${escapeHtml(item.owners.join(" · "))} · Due ${escapeHtml(formatShortDate(item.due))}
            </span>
            <div class="priority-card__actions">
              <button
                type="button"
                class="priority-expand-btn"
                data-expand-priority="${escapeHtml(item.id)}"
                aria-expanded="${isExpanded}"
              >
                ${isExpanded ? "Less" : "Details"}
              </button>
              <button type="button" class="priority-open-btn" data-job-id="${escapeHtml(item.id)}" aria-label="Inspect ${escapeHtml(item.id)}">
                <span class="card-arrow" aria-hidden="true">→</span>
              </button>
            </div>
          </div>

          <div class="priority-card__expand">
            <div class="priority-card__expand-inner">
              <div class="priority-expand-box">
                <div><span>Deliverable:</span> <strong>${escapeHtml(item.type)}</strong></div>
                <div><span>Owners:</span> <strong>${escapeHtml(ownerDetails)}</strong></div>
                <div><span>Deadline:</span> <strong>${escapeHtml(formatFullDate(item.due))}</strong></div>
              </div>
            </div>
          </div>
        </article>`;
    })
    .join("");
}

export function renderClientGrid(clients, selectedClient) {
  return clients
    .map((c) => {
      const selected = selectedClient === c.name ? "is-selected" : "";
      const riskMod = c.overdue > 0 || c.atRisk >= 4 ? "risk-pill--high" : c.atRisk > 0 ? "risk-pill--warn" : "risk-pill--ok";
      const riskLabel = c.atRisk > 0 ? `${c.atRisk} at risk` : "On track";

      const riskPct = c.total ? Math.round((c.atRisk / c.total) * 100) : 0;
      const donePct = c.total ? Math.round((c.done / c.total) * 100) : 0;
      const normalActivePct = Math.max(0, 100 - riskPct - donePct);

      const parts = [];
      if (c.overdue > 0) parts.push(`<span class="client-stat--danger">${c.overdue} overdue</span>`);
      if (c.blocked > 0) parts.push(`<span class="client-stat--blocked">${c.blocked} blocked</span>`);
      if (c.urgent > 0) parts.push(`<span>${c.urgent} urgent</span>`);
      if (!parts.length) parts.push(`<span>${c.active} active</span>`);

      return `
        <button type="button" class="client-ledger-item ${selected}" data-client-card="${escapeHtml(c.name)}" aria-pressed="${selected ? "true" : "false"}">
          <div class="client-card__head">
            <span class="client-monogram" aria-hidden="true">${escapeHtml(getClientMonogram(c.name))}</span>
            <span class="risk-pill ${riskMod}">${escapeHtml(riskLabel)}</span>
          </div>
          <div>
            <div class="client-card__name">${escapeHtml(c.name)} <span class="card-arrow" aria-hidden="true">→</span></div>
            <div class="client-card__brands">${escapeHtml(c.brands.join(", "))}</div>
          </div>
          <div class="client-card__stats">
            ${parts.join(`<span aria-hidden="true">·</span>`)}
            <span aria-hidden="true">·</span>
            <span>${c.done}/${c.total} done</span>
          </div>
          <div class="client-bar" aria-hidden="true">
            <span class="client-bar__risk" style="width:${riskPct}%"></span>
            <span class="client-bar__active" style="width:${normalActivePct}%"></span>
            <span class="client-bar__done" style="width:${donePct}%"></span>
          </div>
        </button>`;
    })
    .join("");
}

function renderJobItem(item, today, peopleByInitials, { selectedJobId, expandedJobs }) {
  const done = item.status === "done";
  const overdue = isItemOverdue(item, today);
  const blocked = isItemBlocked(item);
  const delta = diffDays(item.due, today);
  const dueClass = overdue ? "is-overdue" : !done && delta === 0 ? "is-today" : "";
  const isExpanded = expandedJobs.has(item.id);

  const classes = [
    "job-item",
    done ? "is-done" : "",
    overdue ? "is-overdue" : "",
    blocked ? "is-blocked" : "",
    selectedJobId === item.id ? "is-selected" : "",
    isExpanded ? "is-expanded" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const ownerDetails = item.owners
    .map((init) => {
      const p = peopleByInitials.get(init);
      return p ? `${p.name} (${p.role})` : init;
    })
    .join(", ");

  return `
    <div class="${classes}" data-job-row="${escapeHtml(item.id)}">
      <div class="job-item__main">
        <button
          type="button"
          class="job-expand-btn"
          data-expand-job="${escapeHtml(item.id)}"
          aria-expanded="${isExpanded}"
          aria-label="Expand job details"
          title="Quick expand"
        >
          ${ICONS.chevronRight}
        </button>

        <button type="button" class="job-item__trigger" data-job-id="${escapeHtml(item.id)}">
          <span class="job-title">${escapeHtml(item.title)}</span>
          <span class="job-sub">
            <span class="job-id">${escapeHtml(item.id)}</span>
            <span aria-hidden="true">·</span>
            <span>${escapeHtml(item.type)}</span>
          </span>
        </button>

        <div class="client-cell">
          <span class="client-cell__name">${escapeHtml(item.client)}</span>
          <span class="client-cell__brand">${escapeHtml(item.brand)}</span>
        </div>

        <div>${renderStatusBadge(item.status)}</div>
        <div>${renderPriorityTag(item.priority)}</div>
        <div class="owners-list">${renderOwnerBadges(item.owners, peopleByInitials)}</div>

        <div class="due-cell ${dueClass}">
          <span class="due-date">${escapeHtml(formatShortDate(item.due))}</span>
          <span class="due-rel">${escapeHtml(formatRelativeDue(item, today))}</span>
        </div>
      </div>

      <div class="job-item__expand">
        <div class="job-item__expand-inner">
          <div class="job-expand-panel">
            <div class="job-expand-meta">
              <span>Brand: <strong>${escapeHtml(item.brand)}</strong></span>
              <span>Type: <strong>${escapeHtml(item.type)}</strong></span>
              <span>Assigned: <strong>${escapeHtml(ownerDetails)}</strong></span>
              <span>Due: <strong>${escapeHtml(formatFullDate(item.due))}</strong></span>
            </div>
            <button type="button" class="btn btn--secondary" style="height:30px;font-size:12px" data-job-id="${escapeHtml(item.id)}">
              Open inspector →
            </button>
          </div>
        </div>
      </div>
    </div>`;
}

export function renderGroupedWork(groups, today, peopleByInitials, options) {
  return groups
    .map((group) => {
      const collapsed = options.collapsedGroups.has(group.key);
      const dotMod = group.dot !== "neutral" ? `group-dot--${group.dot}` : "";

      return `
        <section class="work-group ${collapsed ? "is-collapsed" : ""}" data-group-key="${escapeHtml(group.key)}">
          <button
            type="button"
            class="work-group__header"
            data-toggle-group="${escapeHtml(group.key)}"
            aria-expanded="${!collapsed}"
          >
            <span class="work-group__title-wrap">
              <span class="group-dot ${dotMod}" aria-hidden="true"></span>
              <span class="work-group__title">${escapeHtml(group.title)}</span>
              <span class="work-group__count">${group.items.length}</span>
            </span>
            <span class="work-group__rule" aria-hidden="true"></span>
            <span class="work-group__chevron">${ICONS.chevronDown}</span>
          </button>

          <div class="work-group__body-wrap">
            <div class="work-group__body">
              ${group.items.map((item) => renderJobItem(item, today, peopleByInitials, options)).join("")}
            </div>
          </div>
        </section>`;
    })
    .join("");
}

export function renderEmptyState({ datasetMode, activeFilterLabels }) {
  if (datasetMode === "empty") {
    return `
      ${renderEmptyIllustration("empty")}
      <h3>No jobs in the studio queue</h3>
      <p>You are previewing the empty workspace state (0 items). Switch back to the 50-item studio dataset or test the 250-item overloaded view.</p>
      <div class="empty-state__actions">
        <button type="button" class="btn btn--primary" data-empty-action="restore-normal">Restore normal dataset (50)</button>
        <button type="button" class="btn btn--secondary" data-empty-action="load-overloaded">Preview 5× overloaded (250)</button>
      </div>`;
  }

  const filterSummary = activeFilterLabels.length
    ? `Active filters: ${activeFilterLabels.join(" · ")}.`
    : "Your current view has no matching jobs.";

  return `
    ${renderEmptyIllustration("filtered")}
    <h3>No matching jobs found</h3>
    <p>${escapeHtml(filterSummary)} Clear filters or broaden your search to see studio work again.</p>
    <div class="empty-state__actions">
      <button type="button" class="btn btn--primary" data-empty-action="clear-filters">Clear all filters</button>
    </div>`;
}

export function renderDetailDrawer(item, allItems, today, peopleByInitials) {
  const overdue = isItemOverdue(item, today);
  const relDue = formatRelativeDue(item, today);

  const ownerRows = item.owners
    .map((init) => {
      const person = peopleByInitials.get(init);
      const name = person ? person.name : init;
      const role = person ? person.role : "Studio team";
      return `
        <div class="owner-row">
          <div class="owner-row__info">
            <span class="owner-avatar">${escapeHtml(init)}</span>
            <div>
              <div class="owner-row__name">${escapeHtml(name)}</div>
              <div class="owner-row__role">${escapeHtml(role)}</div>
            </div>
          </div>
          <button type="button" class="text-btn" data-detail-filter-owner="${escapeHtml(init)}">Filter jobs</button>
        </div>`;
    })
    .join("");

  const siblings = allItems
    .filter((other) => other.client === item.client && other.id !== item.id && other.status !== "done")
    .slice(0, 4);

  const siblingHtml = siblings.length
    ? siblings
        .map(
          (s) => `
        <button type="button" class="sibling-item" data-job-id="${escapeHtml(s.id)}">
          <span class="sibling-item__title">${escapeHtml(s.title)}</span>
          ${renderStatusBadge(s.status)}
        </button>`
        )
        .join("")
    : `<p class="section__meta">No other active jobs for ${escapeHtml(item.client)}.</p>`;

  return `
    <div class="detail-head">
      <div>
        <span class="detail-head__id">${escapeHtml(item.id)} · ${escapeHtml(item.type)}</span>
        <h2 class="detail-title">${escapeHtml(item.title)}</h2>
      </div>
      <button type="button" class="icon-btn" id="detail-close" aria-label="Close job details" data-tooltip="Close (Esc)">
        ${ICONS.close}
      </button>
    </div>

    <div class="detail-badges">
      ${overdue ? `<span class="badge badge--overdue">${ICONS.alert}${escapeHtml(relDue)}</span>` : ""}
      ${renderStatusBadge(item.status)}
      ${renderPriorityTag(item.priority)}
    </div>

    <div class="detail-grid">
      <div>
        <div class="detail-field__label">Client</div>
        <div class="detail-field__value">${escapeHtml(item.client)}</div>
      </div>
      <div>
        <div class="detail-field__label">Brand</div>
        <div class="detail-field__value">${escapeHtml(item.brand)}</div>
      </div>
      <div>
        <div class="detail-field__label">Due date</div>
        <div class="detail-field__value">${escapeHtml(formatFullDate(item.due))}</div>
      </div>
      <div>
        <div class="detail-field__label">Schedule status</div>
        <div class="detail-field__value" style="${overdue ? "color:var(--coral)" : ""}">${escapeHtml(relDue)}</div>
      </div>
    </div>

    <div class="detail-actions">
      <button type="button" class="btn btn--secondary" data-detail-filter-client="${escapeHtml(item.client)}">View all ${escapeHtml(item.client)} jobs</button>
      <button type="button" class="btn btn--ghost" id="copy-job-id" data-copy-id="${escapeHtml(item.id)}">Copy ID</button>
    </div>

    <div class="detail-section">
      <h3 class="detail-section__title">Assigned owners</h3>
      ${ownerRows}
    </div>

    <div class="detail-section">
      <h3 class="detail-section__title">Other active work for ${escapeHtml(item.client)}</h3>
      <div class="sibling-list">${siblingHtml}</div>
    </div>
  `;
}
