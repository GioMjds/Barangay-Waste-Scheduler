# User flows and screens (Phase 1)

These are proposed screens. Routes not named in the implementation plan are suggestions.

## Screen map

| Route                  | Screen               | Who                 | Main action                    |
| ---------------------- | -------------------- | ------------------- | ------------------------------ |
| `/`                    | Home                 | Everyone            | Choose barangay and street     |
| `/streets/:id`         | Street schedule      | Everyone            | See next pickup, report missed |
| `/login`               | Sign in              | Staff               | Sign in                        |
| `/staff`               | Today                | Collector, official | Confirm pickups                |
| `/staff/schedule`      | Upcoming and history | Official            | Move, cancel, correct          |
| `/staff/rules`         | Streets and rules    | Official            | Add or edit                    |
| `/staff/reports`       | Missed reports       | Official            | Resolve                        |
| `/staff/notifications` | Reminders            | Official            | Enable push                    |

## Resident

```mermaid
flowchart TD
  A[Home] --> B[Choose barangay] --> C[Choose street] --> D{Has schedule?}
  D -- No --> E[No schedule yet]
  D -- Yes --> F[Next pickup and upcoming list]
  F --> G{Recent pickup missed?}
  G -- Yes --> H[Report with optional note]
  H --> I[Sent]
  H --> J[Already reported]
  H --> K[Too many reports or window closed]
```

Remember the last street in the browser so a returning resident lands on `/streets/:id`.

```text
┌──────────────────────────────┐
│ Purok 3 · Brgy. Demo [Demo]  │
│ NEXT PICKUP                  │
│ Tue, 5 Jan · 7:00–9:00 AM    │
│ Biodegradable                │
│──────────────────────────────│
│ Upcoming                     │
│ Fri 8 Jan  Recyclable        │
│ Tue 12 Jan Cancelled         │
│   Reason: truck breakdown    │
│──────────────────────────────│
│ [ Report a missed pickup ]   │
│ Updated 4 Jan, 3:10 PM       │
└──────────────────────────────┘
```

"Next pickup" means the first one that is not cancelled. Cancelled entries stay in the list with their reason.

## Staff: today

```mermaid
flowchart TD
  A[Sign in] --> B[Today]
  B --> C[Unconfirmed first]
  B --> D[Then today's pickups]
  C --> E[Collected or Missed]
  D --> E
  E --> F[Saved, row updates]
```

- Each row shows street, waste type, time window and status as text.
- "Collected" and "Missed" are large buttons. Ask for confirmation on "Missed".
- A collector sees no rules, reports or schedule navigation.

## Official: move or cancel (holiday, weather, breakdown)

```mermaid
flowchart TD
  A[Schedule] --> B[Filter by date] --> C[Select pickups] --> D{Move or cancel}
  D -- Move --> E[New date and reason]
  D -- Cancel --> F[Reason]
  E --> G{Clash?}
  G -- Yes --> H[Nothing changes, show the clash]
  G -- No --> I[Saved, residents see the reason]
  F --> I
```

## Official: reports

Open reports are newest first. Each shows street, pickup date, waste type and note. Resolving a report does not change the pickup status; link to the pickup so it can be corrected.

## Official: enable reminders

1. Open Reminders and tap **Enable reminders**.
2. On iPhone, first add the app to the Home Screen.
3. If permission is denied, explain how to turn it on in browser settings.

## Required states

| Screen   | Empty                    | Error                                                |
| -------- | ------------------------ | ---------------------------------------------------- |
| Street   | No schedule yet          | Cannot load, retry. Never show stale data as current |
| Today    | Nothing to confirm today | Save failed, row keeps old status                    |
| Schedule | No pickups in this range | 409 clash names the street and date                  |
| Reports  | No open reports          | Retry                                                |
| Login    |                          | Same message for wrong email or password             |

A 401 on any staff screen returns to sign-in.

## Demo walkthrough (for the portfolio)

1. Resident looks up a street.
2. Official cancels the next pickup with a reason.
3. Resident refreshes and sees the change.
4. Collector confirms today's pickup.
5. An ignored pickup becomes unconfirmed (run with a test clock).
