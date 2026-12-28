# Requirements

28 December 2026 · Extends [00-design.md](./00-design.md). Status comes from the plan's notes, not from reading the code.

## Release scope

| Release         | Contents                                                          | Solves                              |
| --------------- | ----------------------------------------------------------------- | ----------------------------------- |
| MVP (v0.1)      | Phase 1: schedules, confirmation, reports, reminders              | Forgotten pickups, unknown schedule |
| v1.0            | Phase 2: route library                                            | Unfamiliar routes                   |
| Not planned yet | Optimization, live tracking, native app, resident accounts or SMS |                                     |

The route library is **not** on the design's "not in the first version" list. It is Phase 2. Route _optimization_ is what is excluded.

## Permissions

| Action                               | Resident | Collector | Official |
| ------------------------------------ | :------: | :-------: | :------: |
| View a street's schedule             |    ✓     |     ✓     |    ✓     |
| Report a missed pickup               |    ✓     |           |          |
| View staff pickup list               |          |     ✓     |    ✓     |
| Mark collected or missed             |          |     ✓     |    ✓     |
| Correct a collected or missed pickup |          |           |    ✓     |
| Move or cancel pickups               |          |           |    ✓     |
| Manage streets and rules             |          |           |    ✓     |
| View and resolve reports             |          |           |    ✓     |
| Subscribe to push                    |          |  see D2   |    ✓     |

Staff see only their own barangay.

## Functional requirements

State: **Done** = API built · **UI** = API built, screen still needed · **Gap** = not covered by any plan task.

| ID   | Requirement                                                              | State                                           |
| ---- | ------------------------------------------------------------------------ | ----------------------------------------------- |
| R-01 | Resident picks barangay and street, sees next pickups and "last updated" | UI (Task 9)                                     |
| R-02 | Cancelled and moved pickups show the reason                              | UI (Task 9)                                     |
| R-03 | Resident reports a missed pickup from a recent pickup                    | **Gap: no screen planned**                      |
| C-01 | Collector sees today's pickups and marks collected or missed             | UI (Task 10)                                    |
| O-01 | Official signs in and out                                                | UI (Task 10)                                    |
| O-02 | Official creates and edits rules                                         | UI (Task 10)                                    |
| O-03 | Official adds and renames streets                                        | **Gap: API only**                               |
| O-04 | Official sees upcoming pickups and moves or cancels several at once      | **Gap: Today screen cannot reach future dates** |
| O-05 | Official sees past pickups and corrects them                             | **Gap: no history screen**                      |
| O-06 | Official resolves reports                                                | UI (Task 10)                                    |
| O-07 | Official enables reminders                                               | UI (Task 11)                                    |
| S-01 | Pickups generate, reminders send, unconfirmed pickups alert the backup   | Done                                            |
| S-02 | Manual moves and cancellations survive regeneration                      | **Verify (see plan, step 0)**                   |

## Non-functional requirements

- **Time:** all schedule dates and times are Asia/Manila.
- **Privacy:** no resident accounts. The report note is free text, so the form must say not to include names or phone numbers.
- **Mobile first:** resident and collector screens work at 360 px wide.
- **Accessibility:** status is shown as text, never color alone. Touch targets are at least 44 px.
- **Failure states:** every screen has loading, empty and error states.
- **Demo:** demo barangays are labelled, and demo data can be reset.

## Open decisions

| ID  | Question                                                                                                                             | Recommendation                                                                                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| D1  | Reports are accepted only for `SCHEDULED` or `UNCONFIRMED`. Once a pickup is marked collected, a skipped household cannot report it. | **Also accept `COLLECTED`** inside the same window. This is the most important case to hear about. |
| D2  | Collectors can subscribe to push but are never sent anything.                                                                        | Hide the button for collectors in v0.1.                                                            |
| D3  | The design allows reports until 48 h after the window _starts_; the build uses 48 h after it _ends_.                                 | Keep the build, and update the design.                                                             |
| D4  | The report limit is 5 per hour per IP. Mobile users can share an IP.                                                                 | Keep it, and show a clear "try again later" message.                                               |
| D5  | Who confirms a `CITY` pickup?                                                                                                        | Barangay staff, from observation. Say so in the UI.                                                |
