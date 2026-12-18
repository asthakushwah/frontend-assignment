# Wyrd Studio — All Work Dashboard

A redesign of a production studio's **All Work** screen, built to help teams identify urgent work, prioritize upcoming deadlines, and monitor client workload across **50 jobs and 5 clients**.

The dashboard is anchored to `today = "2026-11-20"` in `data/work-items.json`, helping someone opening the tracker at 10 AM understand the state of studio work in under five seconds.

**Live Demo:** https://frontend-assignment-theta-amber.vercel.app/  
**GitHub Repository:** https://github.com/asthakushwah/frontend-assignment

---

## 1. The Three Questions the Dashboard Answers

### 1. What needs my attention right now?

Answered through the hero signal counters and horizontal Priority Rail:

- **10** overdue jobs
- **4** blocked jobs
- **15** jobs due within 3 days
- **18%** completion velocity

Critical work is surfaced using distinct coral and amber indicators rather than being buried in an ID-sorted table. For example, `WRD-128` is blocked and 4 days overdue, while `WRD-104` is urgent and 3 days overdue.

### 2. What should I work on next?

Answered through the **Structured Queue**, which organizes filtered work into collapsible lanes:

- Overdue & Blocked
- Due Today & Next 3 Days
- Upcoming Schedule
- Completed

Items are ordered by actionability using `computeWorkScore`. Inline expandable rows and a slide-over detail inspector provide additional context.

The queue also supports cumulative search, quick-focus filters, client/status/priority/owner dropdowns, sorting, and a `Cmd/Ctrl + K` command palette.

### 3. Which clients or projects have the most work at risk?

Answered through **Clients at Risk**, an account-level workload view featuring:

- Client monogram badges
- Risk indicators
- Proportional workload bars
- At-risk, active, and completed job distribution

Clients are ordered by risk, with Bloom Skincare (5 at-risk jobs) and Sunrise Foods (4 at-risk jobs) appearing first. Selecting a client filters the queue to that account.

---

## 2. What Was Removed and Why

- **Dead placeholder navigation links:** Removed non-functional `Shoots`, `Post`, `Deliveries`, `Admin`, and `Hiring` links. Replaced them with functional workflow filters: `All Work`, `Needs Attention`, `Pre-production`, and `Post & Delivery`, backed by `item.type`.

- **Redundant nine-column table layout:** Combined `ID`, `Title`, and `Type` into a single scannable Job cell, and grouped Brand under Client. The layout transitions from desktop rows to stacked cards below 900px without horizontal scrolling.

- **Ambiguous status styling:** Replaced shared amber styling for `in_progress`, `client_review`, and `blocked` with distinct color- and icon-coded badges for Blocked, Client Review, In Progress, To Do, and Done, alongside a separate Overdue timing indicator.

---

## 3. What Was Grouped and Why

- **Immediate triage — Needs Attention Now:** Overdue and blocked jobs are grouped above the full queue so critical work is visible immediately.

- **Account risk — Client Workload & Risk:** Jobs are grouped by client with proportional progress indicators for at-risk, active, and completed work, along with brand subtitles.

- **Workflow phases in the sidebar:** The 11 deliverable types are organized into two groups:
  - Pre-production: Shoot Prep, Script, Storyboard
  - Post & Delivery: Offline Cut, Online Cut, Colour Grade, Sound Mix, Edit Feedback, Thumbnail, Caption Copy, Final Delivery

- **Cumulative filter controls:** Search, quick-focus pills (Overdue, Due Today & Next 3 Days, Blocked, Urgent & High), dropdown filters (Client, Status, Priority, Owner), and sorting are consolidated into one toolbar. On mobile, the controls collapse into a filter drawer.

---

## 4. What Was Moved and Why

- **Detailed job information:** Owner names, roles, full schedules, and related client work were moved into a slide-over job detail panel. The main queue displays compact owner initials with tooltips to preserve scanability.

- **Completed items:** Done items appear at the bottom of the default Next Up sort. A Hide Completed toggle keeps finished work from competing visually with active deadlines.

- **Dataset preview states:** Added a Normal (50), Overloaded (250), and Empty (0) state switcher in the header and sidebar. These states can also be accessed through URL parameters.

---

## 5. Dataset States

### Normal — 50 Jobs

The default view reads directly from:

- `data/work-items.json`
- `data/people-and-clients.json`

Available through the Normal (50) switcher or `?state=normal`.

### Overloaded — 250 Jobs

The overloaded state deterministically expands the 50 base records into 250 jobs with unique IDs (`WRD-101` through `WRD-350`).

It preserves client, brand, type, and owner relationships while varying wave labels, due dates, statuses, and priorities. The queue uses 50-item pagination.

The original `data/work-items.json` remains unchanged.

Available through the Overloaded (250) switcher or `?state=overloaded`.

### Empty — 0 Jobs

Displays a dedicated zero-data state.

Available through the Empty (0) switcher or `?state=empty`.

Combining search and filters to produce zero matches also displays a filter-empty state with a one-click Clear All Filters recovery action.

---

## 6. Tech Stack

- HTML5
- CSS3
- Vanilla JavaScript
- JSON
- Web Animations API

No framework, build step, or package installation is required.

---

## 7. How to Run Locally

From the project root, start a local server:

```bash
python3 -m http.server 8000
```

Alternatively:

```bash
npx serve .
```

Open the application at:

`http://localhost:8000`

**Note:** Opening `index.html` directly through `file://` will prevent the application from fetching its JSON data files correctly.

---

## 8. AI Tool Usage

AI coding assistance (Antigravity) was used throughout development to inspect the starter repository and dataset, plan the modular Vanilla JavaScript architecture, implement the command palette and Web Animations API FLIP transitions, develop the responsive light/dark theme system, and assist with testing across viewports and dataset states.

The implementation was reviewed against the supplied JSON data, including dataset counts, overdue rules (`due < today` for non-done items), client risk rankings, filter combinations, and UI interactions.

---

**Built as a frontend assignment for Wyrd Studio.**
