# Wyrd Studio — "All work" Screen Redesign

Redesign of a production studio's **All work** screen (`50` jobs across `5` clients, anchored to `today = "2026-11-20"` in `data/work-items.json`) so someone opening the tracker at 10 AM can understand the state of studio work in under five seconds.

## 1. The three questions the dashboard answers

1. **What needs my attention right now?**
   - Answered immediately by the **Hero signal counters** (`10` overdue, `4` blocked, `15` due within 3 days, `18%` completion velocity) and the horizontal **Priority rail** above the queue.
   - Overdue and blocked jobs are surfaced with coral and amber indicators (`WRD-128` blocked + `4d overdue`, `WRD-104` urgent + `3d overdue`) instead of being buried inside an ID-sorted table.

2. **What should I work on next?**
   - Answered by the **Structured queue**, which groups filtered work into collapsible visual lanes (`Overdue & blocked`, `Due today & next 3 days`, `Upcoming schedule`, `Completed`) ordered by actionability (`computeWorkScore`), with inline expandable job rows and a full slide-over detail inspector.
   - Cumulative search, quick-focus pills, animated client/status/priority/owner/sort dropdowns, and the `Cmd/Ctrl + K` command palette work together seamlessly.

3. **Which clients or projects have the most work at risk?**
   - Answered by **Clients at risk**, an architectural hairline ledger giving each client a monogram badge, risk pill, and animated proportional workload bar ordered by risk (`Bloom Skincare` with `5` at-risk jobs and `Sunrise Foods` with `4` at-risk jobs first). Clicking any client column filters the queue to that account.

## 2. What was removed and why

- **Dead placeholder navigation links (`Shoots`, `Post`, `Deliveries`, `Admin`, `Hiring`)**: Removed non-functional `#` links and replaced the production links with real workflow filters (`All work`, `Needs attention`, `Pre-production`, `Post & delivery`) backed by `item.type`.
- **Redundant 9-column flat table density**: Consolidated `ID`, `Title`, and `Type` into a single scannable `Job` cell and paired `Brand` under `Client`, transitioning seamlessly from wide multi-column rows on desktop to stacked cards below `900px` with zero horizontal scrolling.
- **Ambiguous shared status styling**: In the original stylesheet, `in_progress`, `client_review`, and `blocked` shared the same amber diamond styling. Replaced with distinct, color- and icon-coded badges (`Blocked`, `Client review`, `In progress`, `To do`, `Done`) plus an explicit `Overdue` timing badge.

## 3. What was grouped and why

- **Immediate triage (`Needs attention now`)**: Grouped overdue and blocked jobs together above the full queue so critical blockers are visible before reading any low-priority or future-dated rows.
- **Account risk cards (`Client workload & risk`)**: Grouped all jobs by client with proportional progress bars (at-risk, active, completed) and brand subtitles so account leads can spot overloaded or slipping retainers at a glance.
- **Workflow phases in the sidebar**: Grouped the 11 deliverable `type` values into `Pre-production` (`Shoot Prep`, `Script`, `Storyboard`) and `Post & delivery` (`Offline Cut`, `Online Cut`, `Colour Grade`, `Sound Mix`, `Edit Feedback`, `Thumbnail`, `Caption Copy`, `Final Delivery`).
- **Cumulative filter controls**: Grouped search, quick pills (`Overdue`, `Due today & next 3d`, `Blocked`, `Urgent & high`), dropdowns (`Client`, `Status`, `Priority`, `Owner`), and sorting into one unified toolbar (collapsible into a filter drawer on mobile).

## 4. What was moved and why

- **Owner full names, roles, and sibling client work → Slide-over job detail panel**: Kept table rows compact by showing owner initials with tooltips inline, and moved resolved owner names/roles (`data/people-and-clients.json`), full schedule details, and other active jobs for the same client into a click-to-open detail drawer.
- **Completed items visibility**: Moved `done` items to the bottom of the default `Next up` sort and added a `Hide completed` toggle so finished work never competes visually with active deadlines.
- **Dataset preview states**: Added an explicit `Normal (50)` / `Overloaded (250)` / `Empty (0)` switcher in the header and sidebar footer (also controllable via `?state=overloaded` or `?state=empty`) so all three states can be demonstrated cleanly without altering `data/work-items.json`.

## 5. How to run the application

No build step or package installation is required. From the project root:

```bash
python3 -m http.server 8000
# or: npx serve .
```

Then open `http://localhost:8000` in a browser. (Opening `index.html` directly via `file://` will fail to `fetch` the JSON files in `data/`.)

## 6. How to preview normal, empty, and overloaded states

- **Normal (`50` items)**: Default view (or click `Normal (50)` in the header / sidebar, or open `?state=normal`). Reads directly from `data/work-items.json` and `data/people-and-clients.json`.
- **Overloaded (`250` items)**: Click `Overloaded (250)` in the header / `5× Load · 250` in the sidebar (or open `?state=overloaded`). Deterministically expands the 50 base records into 250 items with unique IDs (`WRD-101` through `WRD-350`), preserving client/brand/type/owner relationships while spreading wave labels, due dates, statuses, and priorities, with 50-item pagination in the queue. The original `data/work-items.json` is never modified.
- **Empty (`0` items)**: Click `Empty (0)` (or open `?state=empty`) to see the zero-data state, or combine search/filters that produce zero matches to see the filter-empty state with a one-click `Clear all filters` recovery action.

## 7. Note on AI tool usage

AI coding assistance (Antigravity) was used to inspect the starter repository and dataset, design the modular vanilla JS architecture (`js/data.js`, `js/filters.js`, `js/render.js`, `js/motion.js`, `js/cmdk.js`, `app.js`), build the `Cmd/Ctrl + K` command palette and Web Animations API FLIP transitions, author the responsive CSS light/dark token system, and verify the application across viewports and states. All dataset counts, overdue rules (`due < today` for non-`done` items), client risk rankings, filter combinations, and UI interactions were reviewed and verified against the unmodified `data/` JSON files.
