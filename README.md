# Wyrd Studio — "All work" Screen Redesign

Redesign of a production studio's **All work** screen (`50` jobs across `5` clients, anchored to `today = "2026-11-20"` in `data/work-items.json`) so someone opening the tracker at 10 AM can understand the state of studio work in under five seconds.

## 1. The three questions the dashboard answers

1. **What needs my attention right now?**
   - Answered immediately by the **Overview metrics strip** (`10` overdue, `4` blocked, `15` due today & within 3 days, `9/50` completed) and the **Needs attention now** triage section at the top of the page.
   - Overdue and blocked jobs are surfaced with explicit severity indicators (such as `WRD-128`, which is both `blocked` and `4d overdue`, and `WRD-104`, which is both `urgent` and `3d overdue`) instead of being buried inside an ID-sorted table.

2. **What should I work on next?**
   - Answered by the **Work queue**, which defaults to a priority-and-deadline **Next up** sort order (overdue/blocked items first, then active urgent/due-today jobs, then upcoming deadlines, with completed jobs de-emphasized at the bottom or optionally hidden).
   - Cumulative search, quick-focus pills, client/status/priority/owner filters, and sorting work together to narrow the queue without losing context.

3. **Which clients or projects have the most work at risk?**
   - Answered by **Client workload & risk**, which aggregates active, overdue, blocked, urgent, and completed counts per client and automatically orders accounts by risk (`Bloom Skincare` with `5` at-risk jobs and `Sunrise Foods` with `4` at-risk jobs appear first). Clicking any client card filters the queue to that account.

## 2. What was removed and why

- **Dead placeholder navigation links (`Shoots`, `Post`, `Deliveries`, `Admin`, `Hiring`)**: Removed non-functional `#` links and replaced the production links with real workflow filters (`All work`, `Needs attention`, `Pre-production`, `Post & delivery`) backed by `item.type`.
- **Redundant 9-column table density on laptop/mobile**: Consolidated `ID`, `Title`, and `Type` into a single scannable `Job` cell and paired `Brand` under `Client` in the desktop table, while switching to stacked job cards below `900px` so no horizontal scrolling is required.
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
