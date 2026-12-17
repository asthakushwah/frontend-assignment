// Data loading, date calculations, and deterministic 5x overloaded dataset generator.

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const STATUS_META = {
  blocked: { label: "Blocked", order: 0 },
  client_review: { label: "Client review", order: 1 },
  in_progress: { label: "In progress", order: 2 },
  todo: { label: "To do", order: 3 },
  done: { label: "Done", order: 4 },
};

export const PRIORITY_META = {
  urgent: { label: "Urgent", weight: 4 },
  high: { label: "High", weight: 3 },
  normal: { label: "Normal", weight: 2 },
  low: { label: "Low", weight: 1 },
};

export const PREPROD_TYPES = new Set(["Shoot Prep", "Script", "Storyboard"]);

/**
 * Parse YYYY-MM-DD into UTC epoch milliseconds (avoids local TZ off-by-one bugs).
 */
export function parseIsoUtc(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

/**
 * Add `deltaDays` to an ISO YYYY-MM-DD string and return YYYY-MM-DD.
 */
export function shiftIsoDate(iso, deltaDays) {
  const dt = new Date(parseIsoUtc(iso) + deltaDays * 86400000);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Whole calendar days between `targetIso` and `baseIso` (negative = past/overdue).
 */
export function diffDays(targetIso, baseIso) {
  return Math.round((parseIsoUtc(targetIso) - parseIsoUtc(baseIso)) / 86400000);
}

export function formatShortDate(iso) {
  const [, m, d] = iso.split("-").map(Number);
  return `${MONTHS_SHORT[m - 1]} ${d}`;
}

export function formatFullDate(iso) {
  const dt = new Date(parseIsoUtc(iso));
  const wd = WEEKDAYS_SHORT[dt.getUTCDay()];
  const m = MONTHS_SHORT[dt.getUTCMonth()];
  const d = dt.getUTCDate();
  const y = dt.getUTCFullYear();
  return `${wd}, ${m} ${d}, ${y}`;
}

export function isItemOverdue(item, today) {
  return item.status !== "done" && item.due < today;
}

export function isItemBlocked(item) {
  return item.status === "blocked";
}

export function isItemAttention(item, today) {
  return isItemOverdue(item, today) || isItemBlocked(item) || (item.status !== "done" && item.priority === "urgent");
}

export function isItemAtRisk(item, today) {
  return item.status !== "done" && (isItemOverdue(item, today) || isItemBlocked(item) || item.priority === "urgent");
}

export function formatRelativeDue(item, today) {
  const delta = diffDays(item.due, today);
  if (item.status === "done") {
    return "Completed";
  }
  if (delta < 0) {
    const abs = Math.abs(delta);
    return abs === 1 ? "1d overdue" : `${abs}d overdue`;
  }
  if (delta === 0) return "Due today";
  if (delta === 1) return "Due tomorrow";
  if (delta <= 7) return `In ${delta} days`;
  return `In ${Math.ceil(delta / 7)}w`;
}

/**
 * Load both JSON data files from data/ without mutating source files.
 */
export async function loadStudioData() {
  const [workRes, metaRes] = await Promise.all([
    fetch("data/work-items.json"),
    fetch("data/people-and-clients.json"),
  ]);

  if (!workRes.ok) {
    throw new Error(`Failed to load work-items.json (${workRes.status})`);
  }
  if (!metaRes.ok) {
    throw new Error(`Failed to load people-and-clients.json (${metaRes.status})`);
  }

  const workData = await workRes.json();
  const metaData = await metaRes.json();

  if (!workData || typeof workData.today !== "string" || !Array.isArray(workData.items)) {
    throw new Error("Invalid work-items.json schema");
  }

  const peopleByInitials = new Map();
  for (const person of metaData.people || []) {
    peopleByInitials.set(person.initials, person);
  }

  const clientBrands = new Map();
  for (const client of metaData.clients || []) {
    clientBrands.set(client.name, client.brands || []);
  }

  return {
    today: workData.today,
    baseItems: workData.items.map((item) => ({ ...item, owners: [...item.owners] })),
    people: metaData.people || [],
    peopleByInitials,
    clientBrands,
  };
}

/**
 * Create a deterministic 5x overloaded dataset (250 items) from the original 50 items.
 * Preserves realistic client/brand/type/owner relationships and assigns unique IDs (WRD-101..WRD-350).
 */
export function buildOverloadedDataset(baseItems) {
  const waveLabels = ["", "Wave 2", "Cutdown", "Regional", "Retainer"];
  const dayShifts = [0, 3, -1, 6, 9];
  const statusCycle = ["todo", "in_progress", "client_review", "blocked", "done"];
  const priorityCycle = ["normal", "high", "urgent", "low"];

  const result = [];

  for (let batch = 0; batch < 5; batch += 1) {
    for (let idx = 0; idx < baseItems.length; idx += 1) {
      const src = baseItems[idx];
      if (batch === 0) {
        result.push({ ...src, owners: [...src.owners] });
        continue;
      }

      const numericId = 101 + batch * baseItems.length + idx;
      const seed = batch * 31 + idx * 7;

      // Preserve most statuses/priorities realistically while introducing realistic spread
      const nextStatus =
        seed % 9 === 0
          ? "blocked"
          : seed % 5 === 0
          ? statusCycle[(idx + batch) % statusCycle.length]
          : src.status;

      const nextPriority =
        seed % 7 === 0
          ? priorityCycle[(idx + batch) % priorityCycle.length]
          : src.priority;

      const shift = dayShifts[batch] + ((idx % 5) - 2);

      result.push({
        id: `WRD-${numericId}`,
        title: `${src.title} — ${waveLabels[batch]}`,
        client: src.client,
        brand: src.brand,
        type: src.type,
        status: nextStatus,
        priority: nextPriority,
        owners: [...src.owners],
        due: shiftIsoDate(src.due, shift),
      });
    }
  }

  return result;
}
