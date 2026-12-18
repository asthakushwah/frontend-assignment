// Filtering, sorting, overview metrics, and client risk aggregation.

import {
  PREPROD_TYPES,
  PRIORITY_META,
  diffDays,
  isItemAtRisk,
  isItemAttention,
  isItemBlocked,
  isItemOverdue,
} from "./data.js";

/**
 * Compute numeric urgency/actionability score for "What should I work on next?".
 * Lower score = appears earlier in the Smart queue.
 */
export function computeWorkScore(item, today) {
  const days = diffDays(item.due, today);
  if (item.status === "done") {
    return 1000000 - days;
  }

  const overdue = isItemOverdue(item, today);
  const blocked = isItemBlocked(item);
  const prioWeight = PRIORITY_META[item.priority]?.weight ?? 2;

  let tier = 4;
  if (overdue && blocked) tier = 0;
  else if (overdue) tier = 1;
  else if (blocked) tier = 2;
  else if (days <= 0) tier = 3;
  else if (item.priority === "urgent") tier = 3.5;

  // Within tier: higher priority first, earlier due date first
  return tier * 10000 + (5 - prioWeight) * 500 + days * 10;
}

/**
 * Cumulative filter pipeline — every active filter narrows the result set together.
 */
export function filterItems(items, state, today, peopleByInitials) {
  const query = state.search.trim().toLowerCase();

  return items.filter((item) => {
    // 1. Sidebar workflow view
    if (state.view === "attention" && !isItemAttention(item, today)) return false;
    if (state.view === "preprod" && !PREPROD_TYPES.has(item.type)) return false;
    if (state.view === "post" && PREPROD_TYPES.has(item.type)) return false;

    // 2. Quick focus pill
    if (state.quick === "overdue" && !isItemOverdue(item, today)) return false;
    if (state.quick === "blocked" && !isItemBlocked(item)) return false;
    if (state.quick === "due_soon") {
      if (item.status === "done") return false;
      const d = diffDays(item.due, today);
      if (d < 0 || d > 3) return false;
    }
    if (state.quick === "urgent_high") {
      if (item.status === "done") return false;
      if (item.priority !== "urgent" && item.priority !== "high") return false;
    }

    // 3. Hide completed toggle (ignored if explicitly filtering status === "done")
    if (!state.showDone && state.status !== "done" && item.status === "done") {
      return false;
    }

    // 4. Dropdown filters
    if (state.client !== "all" && item.client !== state.client) return false;
    if (state.status !== "all" && item.status !== state.status) return false;
    if (state.priority !== "all" && item.priority !== state.priority) return false;
    if (state.owner !== "all" && !item.owners.includes(state.owner)) return false;

    // 5. Search (matches job title, ID, brand, client, type, or owner initials/full name)
    if (query) {
      const ownerText = item.owners
        .map((init) => {
          const person = peopleByInitials.get(init);
          return person ? `${init} ${person.name}` : init;
        })
        .join(" ")
        .toLowerCase();

      const haystack = `${item.title} ${item.id} ${item.brand} ${item.client} ${item.type} ${ownerText}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}

export function sortItems(items, sortBy, today) {
  const copy = [...items];

  copy.sort((a, b) => {
    if (sortBy === "due_asc") {
      return a.due.localeCompare(b.due) || (PRIORITY_META[b.priority].weight - PRIORITY_META[a.priority].weight);
    }
    if (sortBy === "due_desc") {
      return b.due.localeCompare(a.due) || (PRIORITY_META[b.priority].weight - PRIORITY_META[a.priority].weight);
    }
    if (sortBy === "priority_desc") {
      return (
        PRIORITY_META[b.priority].weight - PRIORITY_META[a.priority].weight ||
        a.due.localeCompare(b.due)
      );
    }
    if (sortBy === "id_asc") {
      return a.id.localeCompare(b.id, undefined, { numeric: true });
    }
    // Default "smart": next up (overdue/blocked/urgent/due soon first, done last)
    return computeWorkScore(a, today) - computeWorkScore(b, today) || a.id.localeCompare(b.id, undefined, { numeric: true });
  });

  return copy;
}

/**
 * Derive accurate overview metrics directly from the active dataset.
 */
export function computeMetrics(items, today) {
  let overdue = 0;
  let blocked = 0;
  let dueToday = 0;
  let dueNextThreeDays = 0;
  let urgentActive = 0;
  let done = 0;
  let preprod = 0;
  let post = 0;
  let attention = 0;

  for (const item of items) {
    const delta = diffDays(item.due, today);
    const isDone = item.status === "done";

    if (PREPROD_TYPES.has(item.type)) preprod += 1;
    else post += 1;

    if (isDone) {
      done += 1;
      continue;
    }

    if (item.due < today) overdue += 1;
    if (item.status === "blocked") blocked += 1;
    if (delta === 0) dueToday += 1;
    if (delta >= 0 && delta <= 3) dueNextThreeDays += 1;
    if (item.priority === "urgent") urgentActive += 1;
    if (isItemAttention(item, today)) attention += 1;
  }

  const total = items.length;
  const active = total - done;
  const completionPct = total === 0 ? 0 : Math.round((done / total) * 100);

  return {
    total,
    active,
    done,
    overdue,
    blocked,
    dueToday,
    dueNextThreeDays,
    urgentActive,
    preprod,
    post,
    attention,
    completionPct,
  };
}

/**
 * Build immediate triage list (Overdue + Blocked jobs), ranked highest severity first.
 */
export function getAttentionItems(items, today) {
  return items
    .filter((item) => isItemOverdue(item, today) || isItemBlocked(item))
    .sort((a, b) => computeWorkScore(a, today) - computeWorkScore(b, today));
}

/**
 * Group workload and risk metrics by client, sorted highest risk first.
 */
export function computeClientHealth(items, today, clientBrands) {
  const groups = new Map();

  for (const item of items) {
    if (!groups.has(item.client)) {
      groups.set(item.client, {
        name: item.client,
        brands: new Set(clientBrands.get(item.client) || []),
        total: 0,
        active: 0,
        done: 0,
        overdue: 0,
        blocked: 0,
        urgent: 0,
        atRisk: 0,
      });
    }

    const g = groups.get(item.client);
    g.brands.add(item.brand);
    g.total += 1;

    if (item.status === "done") {
      g.done += 1;
    } else {
      g.active += 1;
      if (isItemOverdue(item, today)) g.overdue += 1;
      if (isItemBlocked(item)) g.blocked += 1;
      if (item.priority === "urgent") g.urgent += 1;
      if (isItemAtRisk(item, today)) g.atRisk += 1;
    }
  }

  return [...groups.values()]
    .map((g) => ({
      ...g,
      brands: [...g.brands],
      riskScore: g.overdue * 3 + g.blocked * 2.5 + g.urgent * 2 + g.atRisk,
    }))
    .sort((a, b) => b.atRisk - a.atRisk || b.riskScore - a.riskScore || a.name.localeCompare(b.name));
}

/**
 * Group filtered/sorted work items into structured visual lanes rather than 50 identical flat rows.
 */
export function groupWorkItems(items, today, sortBy) {
  if (sortBy === "priority_desc") {
    const tiers = [
      { key: "urgent", title: "Urgent priority", dot: "coral", items: [] },
      { key: "high", title: "High priority", dot: "lime", items: [] },
      { key: "normal", title: "Normal priority", dot: "neutral", items: [] },
      { key: "low", title: "Low priority", dot: "neutral", items: [] },
    ];
    const map = new Map(tiers.map((t) => [t.key, t]));
    for (const item of items) {
      (map.get(item.priority) || map.get("normal")).items.push(item);
    }
    return tiers.filter((t) => t.items.length > 0);
  }

  if (sortBy === "due_desc" || sortBy === "id_asc") {
    return items.length
      ? [{ key: "sorted", title: sortBy === "id_asc" ? "All jobs by ID" : "Latest due first", dot: "lime", items }]
      : [];
  }

  // Default "smart" & "due_asc": structured action lanes
  const lanes = [
    { key: "critical", title: "Overdue & blocked", dot: "coral", items: [] },
    { key: "due_soon", title: "Due today & next 3 days", dot: "lime", items: [] },
    { key: "upcoming", title: "Upcoming schedule", dot: "neutral", items: [] },
    { key: "completed", title: "Completed", dot: "done", items: [] },
  ];

  for (const item of items) {
    if (item.status === "done") {
      lanes[3].items.push(item);
    } else if (isItemOverdue(item, today) || isItemBlocked(item)) {
      lanes[0].items.push(item);
    } else {
      const delta = diffDays(item.due, today);
      if (delta >= 0 && delta <= 3) lanes[1].items.push(item);
      else lanes[2].items.push(item);
    }
  }

  return lanes.filter((lane) => lane.items.length > 0);
}
