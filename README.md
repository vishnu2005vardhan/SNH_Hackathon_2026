# PathPilot: Say it. Watch it happen.

**SNH'26 · Web Development Track · Problem Statement SNH-WD-05 (WebIntentOS: Intent-Based Web Navigation)**

PathPilot is an **intent-native web application**. Users type or speak a goal, such as *"Find why payment PAY-1042 failed and fix it"*, and PathPilot:

1. understands the intent,
2. builds the **shortest valid workflow** from real application actions,
3. checks **role permissions** before every step,
4. **drives the real application UI** with a visible AI "ghost cursor" (not a chatbot overlay),
5. **verifies** the database and UI state after each step,
6. **self-heals** failures or asks for clarification,
7. writes every action into a **tamper-proof, hash-chained audit trail** that can be **rewound in time**.

![Hero](docs/screenshots/1-hero.png)

---

## The problem

Websites make users learn their information architecture: *menu → page → search → filter → open → export*. Users think in goals. PathPilot turns the goal into the clicks.

## Demo: the three examples from the problem statement

| User says | What PathPilot does |
|---|---|
| "Find why this payment failed" | Opens Payments → searches → opens the payment → traces root cause (gateway incident, 7 related failures) → retry + customer apology (with approval) |
| "I need to compare these three products" | Opens Products → ticks 3 products → opens a side-by-side comparison with a winner per attribute and a "Best value" crown |
| "Prepare this report using last month's data" | Opens Reports → picks type + period → generates charts and KPIs → exports a real CSV (blocked for Interns) |

Also try: **"Pay ₹100 to Vishnu"** (asks which Vishnu → dry-run → admin-only payout with a ₹10,000 limit), **"Investigate today's failed transactions"**, **"Why did payment PAY-1402 fail?"** (typo → auto-healed to PAY-1042), **"Compare these three products"** (asks which ones), **"Refund payment PAY-1002"**.

---

## Every required capability → where it lives

| Required capability (SNH-WD-05) | Implementation |
|---|---|
| Understand user intent | `server/src/planner.js`: LLM planner (Gemini / Groq / OpenAI) with a strict JSON contract + an offline rule engine fallback; voice input via Web Speech API |
| Convert intent into executable actions | `server/src/actions.js`: **Action Registry** of 15 typed app actions with parameter schemas |
| Validate permissions | Server-side role gate (Admin / Analyst / Intern) before every step + live permission matrix |
| Construct a workflow | Plan validation and self-correction, step references (`$s1.topPaymentId`), rendered as a **live Mission Map** graph |
| Execute permitted actions | `server/src/executor.js` runs steps; the **Ghost Cursor** performs them in the real React UI |
| Detect failures | Typed errors (`NOT_FOUND`, `TRANSIENT`, `NOT_FAILED`, …), dependency-aware skipping |
| Recover or request clarification | **Self-healing** (retry with backoff, typo auto-correction) + clarification cards (intent-level and step-level) |
| Auditable action trail | **Black Box**: SHA-256 hash-chained log, one-click verification, tamper simulation, **time-travel rewind** |
| State verification (Expected Output) | After each step the UI reports its real state; the server checks **DB state + UI state** (e.g. "Visible rows = 8 (DB)") → proof badges |
| Action history | Black Box + saved **Skills** (replayable workflows) |

## Cinematic experience

- **Living AI Orb**: an energy orb that reacts to typing, voice and AI thinking
- **Warp-speed launch**: a starfield jump from the landing screen into the cockpit
- **Intent X-Ray**: every word of the request is scanned and tagged (ACTION / ENTITY / TIME / OBJECT / DOMAIN), then compiled into workflow steps on screen
- **Laser link + comet trail**: a beam connects the active Mission Map node to the ghost cursor as it works
- **Cinematic spotlight**: the screen dims and a spotlight follows the AI cursor
- **Synthesized sound design + voice replies**: Web Audio blips and chimes; PathPilot reads the result aloud
- **Reactive universe**: the particle background changes colour with mission state (thinking / working / success / blocked)
- **Live telemetry ticker** and **holographic autopilot frame** with success shockwaves

## Novel features

1. **Ghost-Cursor Autopilot**: the AI visibly moves, clicks and types inside the real app, so it changes actual application state.
2. **Live Mission Map**: the plan is an animated graph. Nodes turn green (verified), red (blocked) or purple (self-heal branch).
3. **Click-Saved Meter**: compares each mission with the manual path, e.g. *25 clicks · ~7 min → 1 sentence · 10 s (43× faster)*.
4. **Role Switcher**: the same sentence gives different, explained outcomes for Admin, Analyst and Intern.
5. **Dry-Run Preview**: risky actions (retry, refund, notify) show an exact before→after diff and wait for approval.
6. **Self-Healing + Chaos Mode**: switch on Chaos Mode to inject service failures and watch PathPilot recover on its own.
7. **Time-Travel Undo**: rewind the database to just before any change from the Black Box slider.
8. **Tamper-Proof Black Box**: a blockchain-style hash chain. The "Tamper test" button lets judges watch tampering being detected.
9. **Proof Badges**: every step is verified against the database *and* the rendered UI, not just "the AI said so".
10. **Skills**: save any successful workflow as a one-click, LLM-free replay.
11. **Never-break demo**: if the AI key is missing or the AI is down, an offline planner takes over automatically. A 60-second guided tour plays the full story.

| | |
|---|---|
| ![](docs/screenshots/2-investigate.png) | ![](docs/screenshots/3-dry-run.png) |
| ![](docs/screenshots/4-self-heal-fix.png) | ![](docs/screenshots/5-compare.png) |
| ![](docs/screenshots/6-permission-blocked.png) | ![](docs/screenshots/7-black-box.png) |

---

## Architecture

```mermaid
flowchart LR
  U[User: text or voice] --> CB[Command Bar]
  CB -- socket.io --> P[Intent Planner<br/>LLM + rule fallback]
  P --> V[Plan Validator<br/>schema + self-correct]
  V --> E[Mission Executor]
  E --> G{Permission Gate<br/>role check}
  G -- risky --> D[Dry-Run Preview<br/>human approval]
  G -- safe --> R[Action Registry]
  D --> R
  R -- error --> H[Self-Healing<br/>retry / auto-fix / clarify]
  H --> R
  R --> DB[(MongoDB)]
  R -- ui:perform --> GC[Ghost Cursor<br/>drives React UI]
  GC -- ui:ack + UI state --> VF[Verifier<br/>DB + UI checks]
  VF --> A[Black Box<br/>SHA-256 chain + snapshots]
  A --> TT[Time Travel]
```

**Tech stack (MERN):** MongoDB (Mongoose) · Express · React 18 (Vite, Tailwind, Framer Motion, React Flow, Recharts, Zustand) · Node.js · Socket.io · Gemini / Groq / OpenAI (auto-detected).

```
pathpilot/
├── server/src
│   ├── index.js      # Express + Socket.io API
│   ├── planner.js    # intent → validated plan (LLM + rules)
│   ├── executor.js   # permissions, dry-run, healing, UI driving, verification
│   ├── actions.js    # action registry (14 actions, roles, preview, verify, recover)
│   ├── audit.js      # hash-chained Black Box + time-travel snapshots
│   ├── store.js      # MongoDB persistence + hot in-memory copy
│   └── seed.js       # demo data for "Orbit Commerce"
└── client/src
    ├── lib/pilot.js  # Ghost Cursor choreography + mission events
    ├── components/   # Hero, CommandBar, MissionMap, MissionPanel, BlackBox, Overlays…
    └── pages/        # the host app: Dashboard, Payments, Orders, Products, Customers, Reports
```

---

## Run locally

Requirements: Node.js 18+.

```bash
npm run install-all
cp server/.env.example server/.env     # add GEMINI_API_KEY (optional) and MONGO_URI (optional)

# terminal 1
npm run dev:server     # http://localhost:4000
# terminal 2
npm run dev:client     # http://localhost:5173  ← open this
```

Production (single server): `npm run build && npm start`, then open http://localhost:4000.

Without an API key, PathPilot runs in **Demo Mode** (offline rule planner). Without `MONGO_URI`, data is kept in memory.

## Deploy (Render, free)

1. Push this repo to GitHub.
2. Render → New → **Blueprint** → select the repo (uses `render.yaml`), or create a Web Service with build `npm run build` and start `npm start`.
3. Add environment variables `GEMINI_API_KEY` and `MONGO_URI` (MongoDB Atlas free cluster; allow access from `0.0.0.0/0`).

## Judging criteria map

| Criterion | Evidence |
|---|---|
| Technical implementation (25%) | Planner → validator → executor pipeline, socket-driven UI automation, DB + UI verification, hash chain, snapshots |
| Innovation (20%) | Ghost-cursor autopilot, time-travel undo, tamper test, chaos-mode self-healing, click-saved meter |
| Problem solving & impact (20%) | Solves the problem statement's 3 example goals end to end; measured clicks and time saved |
| User experience (15%) | Cinematic UI, voice, live mission map, dry-run diffs, clarification cards |
| Scalability & feasibility (10%) | Actions are declarative: adding a capability = adding one registry entry; provider-agnostic LLM; MongoDB persistence |
| Presentation (10%) | 60-second guided tour built into the app |
