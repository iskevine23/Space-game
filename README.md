# 🛰️ Mission Control — Space Mission Design Game

> Design a complete space mission, balance six competing resources, then fly it month by month — solo or with a team of up to four.

Built for the **2026 NASA Space Apps Challenge** · *Space Mission Design Game* (Games · Intermediate · Beginner/Youth).

---

## The idea

Most space education teaches one topic at a time: orbital mechanics, or rockets, or spacecraft power. Real mission
design is the *interaction* between them. Mission Control makes those interactions the game.

You choose an objective, then work forwards through seven decisions. Every choice spends something you cannot get back:

```
a better instrument  →  more science
                     →  more mass, power, cost and data
                     →  a bigger rocket, or a lower orbit
                     →  different coverage, drag and lifetime
                     →  whether you meet the objective at all
```

There is no single correct answer. Two completely different spacecraft can both succeed — the debrief and the
comparison tool exist to show you *why*.

---

## Quick start

```bash
npm install
npm run build      # type-check, build the client, bundle the shared game core for the server
npm start          # serves the client + team rooms + leaderboard on 0.0.0.0:3000
```

Open **http://localhost:3000**.

For development with hot reload:

```bash
npm run dev        # Vite on :5173 (proxies /api and /ws to :3000) + the team server on :3000
```

Tests:

```bash
npm test           # core rules test + headless UI smoke test (needs the server running for team tests)
npm run test:core  # 2 100+ assertions over every scenario × difficulty × seed
npm run test:ui    # mounts the real React app in jsdom and flies a full mission
```

---

## How a mission works

| Phase | You decide | What it constrains |
|---|---|---|
| **1 · Brief** | Scenario, difficulty, mission name | Science targets, budget, minimum lifetime, allowed orbits |
| **2 · Orbit** | One of 10 orbits | Coverage, revisit, sunlight, eclipse, radiation, drag, link distance, launch capacity |
| **3 · Launch** | One of 5 vehicles | Payload capacity to *your* orbit, cost, reliability, schedule |
| **4 · Bus** | 8 subsystems, 33 components | Mass, power, battery, pointing, processing, radio, delta-v, thermal |
| **5 · Payload** | 20 instruments + data policy | Science per category, mass, power, cost, data volume |
| **6 · Operations** | Ground network, staffing, testing, reserve, lifetime | Downlink capacity, yearly cost, reliability, contingency |
| **7 · Review** | Fix blocking issues, sign off | Whether you are allowed to launch at all |

Then the **flight deck**: advance month by month, accumulate science against the objectives, spend operating budget,
and handle anomalies drawn from a 22-event deck. Each anomaly offers 2–3 real engineering responses with visible
consequences (reserve cost, science multiplier, health change, downtime, risk change).

Finally the **debrief**: a 100-point score across six axes, objective-by-objective results, mission patches, and a
plain-language analysis of what worked and what did not.

### The six resources

- **Budget** — build + launch + (operations × years) + testing + reserve
- **Mass** — launcher LEO capacity × the orbit's energy factor (GEO ≈ 40%, Moon ≈ 30%, Mars ≈ 20%)
- **Power** — array output × sunlight fraction × distance factor × degradation, vs. bus + payload × duty cycle;
  batteries must cover the longest eclipse
- **Data** — generated per day vs. `link rate × contact minutes`; anything that does not fit is overwritten and lost
- **Delta-v** — one insertion burn plus station keeping × mission years
- **Time & risk** — development months, operational years, and the reliability you buy with parts and testing

Every number in the interface has a `?` explaining the engineering behind it, and there is a searchable
32-entry glossary.

---

## Content

- **6 scenarios** — Wildfire Rapid Response, Climate Watch Observatory, Lunar Ice Hunter, Space Weather Sentinel,
  Cosmic Origins Observatory, Mars Relay & Recon
- **10 orbits** — LEO 420, SSO 600, Polar 850, MEO 8 000, GEO, Molniya HEO, Lunar 100, Sun–Earth L2 halo,
  heliocentric drift-away, Mars 400
- **5 launch vehicles** — rideshare slot, small, medium, heavy, super-heavy (each with capacity, cost, reliability
  and schedule trade-offs)
- **33 bus components** across structure, power source, battery, attitude control, computer, communications,
  propulsion and thermal
- **20 instruments** across imaging, spectroscopy, atmosphere, particles, fields, radar, geodesy, astrophysics and relay
- **4 ground networks** — university station, polar trio, global commercial, Deep Space Network
- **22 in-flight events** — solar storms, wheel bearing wear, single-event upsets, battery fade, ground station
  outages, budget reviews, conjunction warnings, dust storms, insertion underperformance and more
- **3 difficulties** — Cadet (beginner/youth), Engineer (intermediate), Flight Director (expert)
- **Sandbox mode** — effectively unlimited budget; physics still applies
- **Competitive challenges** — a daily challenge plus shareable custom codes, ranked per challenge

---

## Team play (up to 4)

Create a team room, share the five-character code or the invite link. The server is authoritative and runs the
*same* game core as solo play, so every player sees identical state.

| Role | Owns |
|---|---|
| **Mission Architect** | Objective, orbit, launch vehicle, mission lifetime |
| **Spacecraft Engineer** | Structure, power, battery, attitude control, propulsion, thermal |
| **Science Lead** | Instrument payload and data policy |
| **Flight Director** | Communications, computer, ground network, staffing, testing, reserve, in-flight decisions |

- **Strict role ownership** (default): you can only edit your own area; other areas show a lock with a
  "Request change" button that posts to the crew channel. The host can switch to open editing.
- **Sign-off gate**: every connected crew member must sign off before launch; any design edit invalidates all
  sign-offs. The host can override.
- **Crew channel** with system messages, plus a coordination score in the final result.
- Some in-flight events are explicitly about negotiating between competing team priorities.

Solo play needs no server at all — the browser runs the identical rules and auto-saves to `localStorage`.

---

## Scoring

| Axis | Points | Rewards |
|---|---|---|
| Mission objectives | 35 | Fraction of each science target delivered |
| Science return | 20 | Total science against 150% of the requirement |
| Resource efficiency | 15 | Unspent budget, mass margin, power margin, data returned |
| Survival & reliability | 15 | Lifetime flown, final health, clean launch |
| In-flight decisions | 10 | Judgement quality of anomaly responses |
| Team coordination / design coherence | 5 | Roles engaged and communication (team) or open warnings (solo) |

Grades: **S** ≥ 92, **A** ≥ 82, **B** ≥ 70, **C** ≥ 58, **D** ≥ 45, else **E**. A lost mission is capped at 44 — but the
debrief still explains exactly what went wrong.

Mission patches (badges) reward specific habits: mass margin, end-of-life power margin, returning every byte,
under-budget delivery, pristine health, cool-headed anomaly handling, deep-space operation, crew coordination.

---

## Architecture

```
src/core/          pure TypeScript, zero React/DOM — the entire game
  types.ts         domain model
  orbits.ts        orbit + launcher catalogues
  hardware.ts      bus parts, instruments, ground networks
  scenarios.ts     scenarios, difficulties, roles
  events.ts        the anomaly deck
  derive.ts        the engineering engine: design → mass/power/data/cost/risk + readiness checks
  simulation.ts    seeded month-by-month flight, anomalies, failure paths
  scoring.ts       mission report, badges, lessons
  room.ts          the action reducer shared by solo and team play
  challenge.ts     daily + custom competitive challenges, self-describing codes
  share.ts         design codes, local saves, leaderboard fallback

src/state/         zustand store + team client (WebSocket or HTTP poll)
src/ui/            design system, orbit diagram, spacecraft schematic, resource bar, crew panel, modals
src/screens/       Home, Workspace (+ 7 phase panels), Flight deck, Debrief

server/index.mjs   Express + ws: static client, team rooms, WebSocket transport
server/api.mjs     runtime-agnostic HTTP handlers (shared by Express and Vercel)
server/store.mjs   storage drivers: Supabase (durable) or local file
api/*.mjs          Vercel serverless entry points → server/api.mjs
scripts/           build-server (esbuild bundle of src/core), dev launcher, tests
```

**One set of rules, two runtimes.** `scripts/build-server.mjs` bundles `src/core` into `server/game.bundle.mjs`, so the
Node server and the browser execute byte-identical logic. Solo play applies actions locally; team play sends the same
actions to the server, which applies them and broadcasts the new state.

The flight simulation uses a seeded `mulberry32` PRNG, so a mission is reproducible and every teammate sees the same
anomalies. Re-flying the same design uses a new seed — robustness means succeeding across many flights, not one lucky one.

### Two team transports

Team play needs a server, but not every host can hold a socket open:

| Transport | Used on | How it works |
|---|---|---|
| **WebSocket** | long-lived Node server (`npm start`) | server pushes each new state instantly |
| **HTTP poll** | serverless (Vercel) | client posts actions and polls ~1.2 s |

`GET /api/health` advertises which transports a deployment offers, and the client picks automatically — so the same
build works on a laptop, behind the Arena preview proxy, and on Vercel. Append `?transport=http` to force the
serverless path anywhere. Both transports drive the **same reducer and the same room store**, so rules, role
ownership and scoring never diverge.

Room writes use optimistic concurrency (a compare-and-swap on a monotonic `version`), so two crew members editing at
once both land instead of one silently overwriting the other. The client deduplicates on that store `version`, not on
`design.revision` — some actions, such as renaming a crew member, intentionally leave the design revision untouched.

### Storage

`server/store.mjs` picks a driver from the environment:

- **Supabase** when `SUPABASE_URL` + `SUPABASE_SERVICE_KEY` are set — durable, shared by every visitor.
- **Local file** otherwise — `.data/leaderboard.json` (git-ignored) plus in-memory rooms.

If the server is unreachable the client falls back to a local leaderboard, so the game never breaks.

Game tables live in a dedicated **`mission_control` Postgres schema**, never in `public`, so the game can share a
Supabase project with another application without touching its tables. RLS is enabled and `anon`/`authenticated`
have **no grants**: only the server-side `service_role` key can read or write. That key is never sent to the browser.

```sql
mission_control.scores   -- leaderboard, indexed for global + per-challenge ranking
mission_control.rooms    -- team room state (jsonb) + presence + version
mission_control.prune_rooms(interval)  -- drops rooms idle > 6 h
```

Apply `supabase/migrations/0001_mission_control.sql` to your own project, then expose the schema to PostgREST:

```sql
alter role authenticator set pgrst.db_schemas = 'public, graphql_public, mission_control';
notify pgrst, 'reload config';
```

### Deployment

**Vercel (public URL).** `vercel.json` builds the client to `dist` and serves the files under `api/` as serverless
functions. Each is a two-line wrapper around the shared router; explicit route files are used rather than a single
catch-all, which does not reliably match nested paths such as `/api/challenge/daily`. Set `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` and `MC_HTTP_ONLY=1` in the project's environment variables.
Serverless cannot hold WebSockets, so `MC_HTTP_ONLY` makes the server advertise the HTTP transport only.

**Any Node host.** `npm run build && npm start` serves client, API and WebSocket on `PORT` (default 3000). It binds
`0.0.0.0`, sets no host allowlist and no frame-blocking headers, so it works behind a proxy. Set the Supabase variables
to make standings durable there too.

The browser uses **relative URLs** throughout — no `localhost` in browser code.

### API

| Endpoint | Purpose |
|---|---|
| `GET /api/health` | storage driver + available team transports |
| `GET /api/leaderboard` | global board; filter `?scenario=&difficulty=&challenge=` |
| `POST /api/leaderboard` | submit a score (optional `challengeCode`) |
| `GET /api/challenge/daily` | today's shared challenge + its standings |
| `GET /api/challenge/:code` | decode a challenge code + its standings |
| `GET /api/rooms/:code` | room preview for the join screen |
| `POST /api/room` | HTTP team transport: `create`, `join`, `action`, `poll`, `leave` |

---

## Modelling notes

Numbers are simplified for play but preserve the real relationships:

- Launch capacity is quoted to LEO and scaled by destination energy.
- Solar output accounts for eclipse fraction, heliocentric distance (43% at Mars) and end-of-life degradation.
- Radio links are bandwidth-limited inside an antenna's reference range and power-limited (inverse-square) beyond it.
- Battery sizing is `average load × longest eclipse × 1.3` for depth-of-discharge margin.
- Delta-v is insertion plus station keeping × years; lunar and GEO orbits genuinely need it.
- Instrument effectiveness collapses if pointing, cooling or orbit class is wrong — a telescope on magnetorquers
  returns almost nothing, which is the lesson.
- Reliability blends part quality, radiation tolerance, thermal design, pre-launch testing and resource margins.

Reference baselines are calibrated so that a well-designed mission meets its objectives roughly 100% of the time on
Cadet/Engineer and struggles on Flight Director, where the baseline is deliberately over budget and must be trimmed.

---

## Accessibility & learning support

- Three difficulties with generous budget and gentle anomalies for first-time and younger players
- "Start from a reference baseline" and "Suggest baseline" give a complete working mission to take apart
- Contextual `?` explanations on every metric, check, part, instrument and event
- A first-run tutorial with tabs for getting started, resources, team roles and scoring
- Searchable concept glossary
- Blocking issues vs. cautions are distinguished, and each links to the role that owns the fix
- Keyboard `?` opens help; `Esc` closes dialogs; reduced-motion preference is respected

---

*Not an official NASA product. Built as a challenge submission.*
