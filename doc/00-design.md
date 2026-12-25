# Barangay Waste Scheduler: Design

Draft for approval · 25 December 2026

## Intent

A web app that keeps barangay waste pickup predictable. It addresses three problems:

1. Officials forget pickups or run them inconsistently.
2. Residents don’t know the schedule.
3. Routes in unfamiliar or lesser-known areas, including other barangays in the same city, aren’t known.

It is also a portfolio project that should stand on its engineering and usefulness, not on AI features.

## Scope

### **Goals**

- Generate pickups from repeating rules and record what happened to each one.
- Let any resident find the next pickup without an account.
- Save routes so someone new to an area can follow them.

### **Not in the first version**

- Route optimization.
- Live truck tracking or background GPS.
- A native mobile app.
- Resident accounts, SMS or resident reminders.

## Users

| User              | Main tasks                                       | Sign-in |
| ----------------- | ------------------------------------------------ | ------- |
| Resident          | See the next pickup, report a missed one         | None    |
| Collector         | Follow the route, mark stops and pickups         | Yes     |
| Barangay official | Manage schedules, routes, exceptions and reports | Yes     |

## Approaches considered

| Approach                    | Trade-off                                         | Decision        |
| --------------------------- | ------------------------------------------------- | --------------- |
| Schedule only               | Smallest, but leaves unfamiliar routes unsolved   | Becomes phase 1 |
| Schedule plus route library | More work, mostly maps; solves all three problems | **Chosen**      |
| Optimization first          | Hardest, and misses the main problems             | Deferred        |

## Phase 1: Schedules

- A schedule rule has a street or purok, waste type, weekdays, time window and who collects (barangay or city).
- The system creates upcoming pickups from the rules.
- Officials can move or cancel pickups for holidays, weather or breakdowns, with a reason that residents can see.
- Officials get a reminder the day before.
- A pickup is **scheduled**, then **collected**, **missed** or **cancelled**. If nobody confirms it after its time window, it becomes **unconfirmed** and a second official is alerted.
- The public page shows the next pickups for a chosen street and when the schedule was last updated.
- Residents can report a missed pickup. Officials mark reports open or resolved.

## Phase 2: Route library

- A route is an ordered list of stops with a drawn path, landmarks, notes and optional photos.
- Paths can be drawn freehand where the base map is missing streets.
- Collectors see one stop at a time and mark it done or inaccessible, with a note.
- Signed-in staff in the same city can view every barangay’s routes. Only the owning barangay can edit them.
- Stop details stay readable offline, and updates are queued until the signal returns.

## Technical direction

Agreed stack, with the design choices that follow from it.

- A Vite and React web app in TypeScript with Tailwind CSS and React Compiler, installable as a PWA.
- A NestJS back end that owns the rules, data and scheduled jobs.
- PostgreSQL. Route paths are stored as GeoJSON; no spatial extension is needed yet.
- An optional React Native app with Expo Router later, using the same API.
- Leaflet with OpenStreetMap data for web maps.
- A scheduled job creates pickups, sends reminders and flags unconfirmed ones.
- Web push for reminders, with an in-app list of overdue items as the fallback.
- Every record belongs to a barangay, and every barangay to a city, from the start.
- All schedule times use Philippine time.

## Core data

City, barangay, user, street or purok, schedule rule, pickup, missed report, route and stop.

## Risks and edge cases

| Risk                             | Response                                                                                                             |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Changing a rule rewrites history | Only future pickups are regenerated; manual changes are kept                                                         |
| The job runs twice               | Creating pickups and sending reminders must be safe to repeat                                                        |
| False or repeated missed reports | Rate limits and one open report per pickup                                                                           |
| Push notifications don’t arrive  | iPhones need the app installed; overdue items also show in the app                                                   |
| Offline map tiles                | OpenStreetMap’s public tile servers don’t allow bulk downloading, so offline use covers stop details, not a full map |
| Two people update a stop offline | Keep both entries in the history; the latest sets the status                                                         |
| Invented data looks real         | Label demo data clearly                                                                                              |

## Done means

- **Phase 1:** an official creates a rule and an exception, a resident sees the correct next date, and an ignored pickup becomes unconfirmed.
- **Phase 2:** someone who doesn’t know the area can complete a saved route using only the app, including after losing signal.

## Left to the builder

Screen design, database details, the sign-in library and hosting.
