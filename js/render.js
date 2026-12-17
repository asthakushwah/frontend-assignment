// Pure HTML template renderers with XSS-safe escaping, loading skeletons, and animated SVG illustrations.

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
  close: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`,
};

function renderEmptyIllustration(mode) {
  if (mode === "empty") {
    return `
      <svg class="empty-illustration" viewBox="0 0 96 76" fill="none" aria-hidden="true">
        <rect x="14" y="20" width="68" height="44" rx="7" stroke="currentColor" stroke-width="1.5" stroke-opacity="0.35"/>
        <path class="empty-illustration__stroke" d="M14 44h19l6 8h18l6-8h19" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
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
        <path class="empty-illustration__stroke" d="m37 28 12 12M49 28 37 40" stroke="var(--danger)" stroke-width="1.6" stroke-linecap="round"/>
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
      const title = person ? `${person.name} (${person.role})` : init;
      return `<span class="owner-avatar" data-tooltip="${escapeHtml(title)}">${escapeHtml(init)}</span>`;
    })
    .join("");
}

export function renderSkeletons() {
  return {
    metrics: Array.from({ length: 4 })
      .map(
        () => `
      <div class="metric-cell">
        <div class="skeleton-block" style="width:68px;height:11px"></div>
        <div class="skeleton-block" style="width:52px;height:28px;margin-top:4px"></div>
        <div class="skeleton-block" style="width:110px;height:12px;margin-top:4px"></div>
      </div>`
      )
      .join(""),
    attention: Array.from({ length: 4 })
      .map(
        () => `
      <div class="attention-card" style="border-left-color:var(--border)">
        <div class="skeleton-block" style="width:140px;height:18px"></div>
        <div class="skeleton-block" style="width:82%;height:15px"></div>
        <div class="skeleton-block" style="width:54%;height:12px"></div>
      </div>`
      )
      .join(""),
    clients: Array.from({ length: 5 })
      .map(
        () => `
      <div class="client-card">
        <div class="skeleton-block" style="width:120px;height:16px"></div>
        <div class="skeleton-block" style="width:160px;height:12px"></div>
        <div class="skeleton-block" style="width:100%;height:4px"></div>
      </div>`
      )
      .join(""),
    rows: Array.from({ length: 6 })
      .map(
        () => `
      <tr><td colspan="6" style="padding:0"><div class="skeleton-row">
        <div class="skeleton-block" style="height:16px"></div>
        <div class="skeleton-block" style="height:16px"></div>
        <div class="skeleton-block" style="height:16px"></div>
        <div class="skeleton-block" style="height:16px"></div>
      </div></td></tr>`
      )
      .join(""),
  };
}

export function renderSidebarClients(clients, selectedClient) {
  if (!clients.length) {
    return `<p class="section__meta" style="padding: 4px 10px;">No clients loaded</p>`;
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

export function renderMetricsStrip(metrics, state, today, prevMetrics) {
  const todayLabel = formatShortDate(today);
  const p = prevMetrics || metrics;

  return `
    <button type="button" class="metric-cell metric-cell--danger ${state.quick === "overdue" ? "is-active" : ""}" data-metric-action="overdue">
      <span class="metric-cell__label">Overdue</span>
      <span class="metric-cell__value" data-count-key="overdue" data-from="${p.overdue}" data-to="${metrics.overdue}">${p.overdue}</span>
      <span class="metric-cell__hint">${metrics.overdue > 0 ? `Past due before ${escapeHtml(todayLabel)}` : "No overdue jobs"}</span>
    </button>

    <button type="button" class="metric-cell metric-cell--blocked ${state.quick === "blocked" ? "is-active" : ""}" data-metric-action="blocked">
      <span class="metric-cell__label">Blocked</span>
      <span class="metric-cell__value" data-count-key="blocked" data-from="${p.blocked}" data-to="${metrics.blocked}">${p.blocked}</span>
      <span class="metric-cell__hint">${metrics.blocked > 0 ? "Needs unblocking" : "No blocked jobs"}</span>
    </button>

    <button type="button" class="metric-cell ${state.quick === "due_soon" ? "is-active" : ""}" data-metric-action="due_soon">
      <span class="metric-cell__label">Due today &amp; 3d</span>
      <span class="metric-cell__value" data-count-key="dueNextThreeDays" data-from="${p.dueNextThreeDays}" data-to="${metrics.dueNextThreeDays}">${p.dueNextThreeDays}</span>
      <span class="metric-cell__hint">${metrics.dueToday} due today · ${metrics.urgentActive} urgent active</span>
    </button>

    <button type="button" class="metric-cell ${state.status === "done" ? "is-active" : ""}" data-metric-action="done">
      <span class="metric-cell__label">Completed</span>
      <span class="metric-cell__value"><span data-count-key="done" data-from="${p.done}" data-to="${metrics.done}">${p.done}</span><span style="font-size:15px;color:var(--ink-muted)">/${metrics.total}</span></span>
      <span class="metric-cell__hint">${metrics.completionPct}% done · ${metrics.active} active</span>
      <span class="metric-progress" aria-hidden="true">
        <span class="metric-progress__fill" style="width:${metrics.completionPct}%"></span>
      </span>
    </button>
  `;
}

export function renderAttentionCards(attentionItems, today, peopleByInitials, showAll) {
  if (!attentionItems.length) {
    return `
      <div class="attention-all-clear">
        ${ICONS.done}
        <span>Nothing is overdue or blocked right now. Your active queue is clear for ${escapeHtml(formatShortDate(today))}.</span>
      </div>`;
  }

  const visible = showAll ? attentionItems : attentionItems.slice(0, 5);

  return visible
    .map((item) => {
      const overdue = isItemOverdue(item, today);
      const blocked = isItemBlocked(item);
      const cardMod =
        overdue && blocked
          ? "attention-card--overdue-blocked"
          : blocked
          ? "attention-card--blocked"
          : "";

      const relDue = formatRelativeDue(item, today);
      const ownerNames = item.owners
        .map((init) => peopleByInitials.get(init)?.name || init)
        .join(", ");

      return `
        <button type="button" class="attention-card ${cardMod}" data-job-id="${escapeHtml(item.id)}">
          <div class="attention-card__top">
            <div class="attention-card__flags">
              ${overdue ? `<span class="badge badge--overdue">${ICONS.alert}${escapeHtml(relDue)}</span>` : ""}
              ${renderStatusBadge(item.status)}
              ${item.priority === "urgent" || item.priority === "high" ? renderPriorityTag(item.priority) : ""}
            </div>
            <span class="job-id">${escapeHtml(item.id)}</span>
          </div>
          <p class="attention-card__title">${escapeHtml(item.title)}</p>
          <div class="attention-card__meta">
            <span class="attention-card__client">
              <strong>${escapeHtml(item.client)}</strong>
              <span aria-hidden="true">·</span>
              <span>${escapeHtml(item.type)}</span>
            </span>
            <span class="attention-card__owners" title="${escapeHtml(ownerNames)}">
              <span>${escapeHtml(item.owners.join(" · "))} · ${escapeHtml(formatShortDate(item.due))}</span>
              <span class="card-arrow" aria-hidden="true">→</span>
            </span>
          </div>
        </button>`;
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
        <button type="button" class="client-card ${selected}" data-client-card="${escapeHtml(c.name)}" aria-pressed="${selected ? "true" : "false"}">
          <div class="client-card__head">
            <div style="min-width:0">
              <div class="client-card__name">${escapeHtml(c.name)} <span class="card-arrow" aria-hidden="true">→</span></div>
              <div class="client-card__brands">${escapeHtml(c.brands.join(", "))}</div>
            </div>
            <span class="risk-pill ${riskMod}">${escapeHtml(riskLabel)}</span>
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

export function renderDesktopRows(items, today, peopleByInitials, selectedJobId) {
  return items
    .map((item) => {
      const done = item.status === "done";
      const overdue = isItemOverdue(item, today);
      const blocked = isItemBlocked(item);
      const delta = diffDays(item.due, today);
      const dueClass = overdue ? "is-overdue" : !done && delta === 0 ? "is-today" : "";
      const rowClasses = [
        "work-row",
        done ? "is-done" : "",
        overdue ? "is-overdue" : "",
        blocked ? "is-blocked" : "",
        selectedJobId === item.id ? "is-selected" : "",
      ]
        .filter(Boolean)
        .join(" ");

      return `
        <tr class="${rowClasses}" data-job-id="${escapeHtml(item.id)}" tabindex="0">
          <td>
            <div class="job-cell">
              <span class="job-title">${escapeHtml(item.title)}</span>
              <span class="job-sub">
                <span class="job-id">${escapeHtml(item.id)}</span>
                <span aria-hidden="true">·</span>
                <span>${escapeHtml(item.type)}</span>
              </span>
            </div>
          </td>
          <td>
            <div class="client-cell">
              <span class="client-cell__name">${escapeHtml(item.client)}</span>
              <span class="client-cell__brand">${escapeHtml(item.brand)}</span>
            </div>
          </td>
          <td>${renderStatusBadge(item.status)}</td>
          <td>${renderPriorityTag(item.priority)}</td>
          <td><div class="owners-list">${renderOwnerBadges(item.owners, peopleByInitials)}</div></td>
          <td class="due-cell ${dueClass}">
            <span class="due-date">${escapeHtml(formatShortDate(item.due))}</span>
            <span class="due-rel">${escapeHtml(formatRelativeDue(item, today))}</span>
          </td>
        </tr>`;
    })
    .join("");
}

export function renderMobileCards(items, today, peopleByInitials) {
  return items
    .map((item) => {
      const done = item.status === "done";
      const overdue = isItemOverdue(item, today);
      const blocked = isItemBlocked(item);
      const delta = diffDays(item.due, today);
      const dueClass = overdue ? "is-overdue" : !done && delta === 0 ? "is-today" : "";
      const cardClasses = ["job-card", done ? "is-done" : "", overdue ? "is-overdue" : "", blocked ? "is-blocked" : ""]
        .filter(Boolean)
        .join(" ");

      return `
        <button type="button" class="${cardClasses}" data-job-id="${escapeHtml(item.id)}">
          <div class="job-card__top">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              ${overdue ? `<span class="badge badge--overdue">${ICONS.alert}${escapeHtml(formatRelativeDue(item, today))}</span>` : ""}
              ${renderStatusBadge(item.status)}
            </div>
            <span class="job-id">${escapeHtml(item.id)}</span>
          </div>
          <p class="job-card__title">${escapeHtml(item.title)}</p>
          <div class="job-card__meta">
            <span><strong>${escapeHtml(item.client)}</strong> · ${escapeHtml(item.brand)} · ${escapeHtml(item.type)}</span>
            ${renderPriorityTag(item.priority)}
          </div>
          <div class="job-card__foot">
            <div class="owners-list">${renderOwnerBadges(item.owners, peopleByInitials)}</div>
            <div class="due-cell ${dueClass}">
              <span class="due-date">${escapeHtml(formatShortDate(item.due))}</span>
              <span class="due-rel">${escapeHtml(formatRelativeDue(item, today))}</span>
            </div>
          </div>
        </button>`;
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
        <div class="detail-field__value" style="${overdue ? "color:var(--danger)" : ""}">${escapeHtml(relDue)}</div>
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
