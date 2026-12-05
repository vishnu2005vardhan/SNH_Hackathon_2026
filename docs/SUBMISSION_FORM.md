# Copy-paste answers for the submission form

**Project title**
PathPilot: Intent-Native Web Navigation ("Say it. Watch it happen.")

**Track / Problem statement**
Web Development · SNH-WD-05 · WebIntentOS: Intent-Based Web Navigation

**One-line tagline**
Type or speak a goal, and PathPilot plans the shortest workflow, checks your permissions and visibly drives the real web app for you, with every action verified and logged in a tamper-proof audit trail.

**Short description (≈100 words)**
Websites force users to learn their menus; users think in goals. PathPilot is an intent-native admin console where a user says "Find why payment PAY-1042 failed and fix it" and the platform converts it into validated application actions, checks role permissions, asks for approval on risky changes, and then drives the real UI with a visible AI ghost cursor (not a chatbot overlay). After every step it verifies both database and UI state, self-heals failures or asks for clarification, and records everything in a SHA-256 hash-chained Black Box with time-travel undo.

**How it meets every requirement**
- Intent interpretation: LLM planner (Gemini/Groq/OpenAI) with strict JSON schema, plus an offline rule-engine fallback and voice input
- Workflow generation: shortest plan from a typed Action Registry (14 actions), validated and self-corrected, shown as a live Mission Map
- Permission validation: server-side role gate (Admin/Analyst/Intern) before every step
- Application execution: the executor runs actions on MongoDB data; the Ghost Cursor clicks and types in the real React UI
- State verification: after every step, the UI reports its real state and the server checks DB + UI (proof badges)
- Failure handling: retries with backoff, typo auto-correction, dependency-aware skipping, clarification cards
- Action history: hash-chained Black Box, tamper detection, time-travel rewind, saved Skills

**Novelty / what makes it unique**
1. Ghost-cursor autopilot that drives the real app
2. Live Mission Map with self-healing branches
3. Click-Saved Meter (e.g. 25 clicks / 7 min → 1 sentence / 10 s)
4. Role switcher: same sentence, different explained outcomes
5. Dry-run before→after diff for risky actions
6. Chaos Mode to inject failures and show self-healing
7. Time-Travel Undo
8. Tamper-proof hash-chained audit log with a live tamper test
9. Save any workflow as a one-click Skill
10. Never-break demo: offline planner fallback + built-in guided tour

**Tech stack**
MongoDB (Mongoose), Express, React 18 (Vite, Tailwind CSS, Framer Motion, React Flow, Recharts, Zustand), Node.js, Socket.io, Google Gemini API (also supports Groq/OpenAI), Web Speech API.

**Links**
- GitHub: https://github.com/<your-username>/pathpilot
- Live demo: https://<your-app>.onrender.com
- Demo video: https://youtu.be/<id>  (or a Google Drive link set to "Anyone with the link")

**How to test (for judges)**
Open the live link → click "Play 60-second guided tour", or type any goal. Use the role switcher (top right) and the Black Box tab. The first load can take ~50 s if the free server was sleeping.
