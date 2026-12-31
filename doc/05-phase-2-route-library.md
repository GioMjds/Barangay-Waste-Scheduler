# Phase 2: route library (requirements draft)

Start after v0.1 ships. This is a draft for approval, not a build plan.

**Goal:** someone who does not know an area can finish its route using only the app, including after losing signal.

## Requirements

| ID    | Requirement                                                                 |
| ----- | --------------------------------------------------------------------------- |
| RT-01 | Official creates a route: name, ordered stops, drawn path, landmarks, notes |
| RT-02 | Paths can be drawn freehand where the base map lacks streets                |
| RT-03 | Collector starts a run and sees one stop at a time                          |
| RT-04 | Collector marks a stop done or inaccessible, with a note                    |
| RT-05 | Staff in the same city can read all routes; only the owning barangay edits  |
| RT-06 | Stop details work offline and updates queue until the signal returns        |
| RT-07 | Residents cannot see routes                                                 |

## Gaps in the current design

1. **There is no "run".** The design lists only route and stop. If "done" is stored on the stop, tomorrow overwrites today. Add `RouteRun` and `StopEvent`.
2. **RT-05 breaks a global rule.** Today another barangay's record returns 404. Route reads need an explicit city-scoped exception, with tests that writes and all other records stay private.
3. **Offline retries duplicate events.** Give each event a client-generated id and make the API idempotent.
4. **"Latest wins" needs a definition.** Use the device time of the action, and also store server receipt time, since phone clocks can be wrong.
5. **The 12-hour session can expire offline.** Keep the queue on a 401 and send it after sign-in, only for the same user.
6. **Route and schedule are unconnected.** Start with an optional list of streets per route. Do not auto-mark pickups from stops.

## Proposed data

| Model     | Fields                                                                 |
| --------- | ---------------------------------------------------------------------- |
| Route     | barangayId, name, pathGeoJson, notes, active                           |
| Stop      | routeId, position, lat, lng, landmark, note                            |
| RouteRun  | routeId, userId, date, startedAt, finishedAt                           |
| StopEvent | clientId (unique), runId, stopId, result, note, occurredAt, receivedAt |

Editing a route while a run is open must not remove stops that have events. Archive stops instead of deleting them.

## Scope control

| Slice | Contents                                                     |
| ----- | ------------------------------------------------------------ |
| 2a    | Create and view routes (map and list)                        |
| 2b    | Runs and stop marking, online                                |
| 2c    | Offline reading and queued updates                           |
| Later | Photos (needs file storage and a rule about faces and homes) |

## Questions to answer before planning

- Do you have at least one real route to test with? Without it, "usable by a stranger" cannot be verified.
- Is a text list with landmarks enough when the map is blank offline? OpenStreetMap's public tiles cannot be bulk downloaded.
