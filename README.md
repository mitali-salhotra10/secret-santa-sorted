# Secret Santa, Sorted

A Secret Santa exchange app built to keep gift exchanges intact when someone drops out, protecting people who have already bought their gifts and minimizing reassignments across the group.

## The Problem

Most Secret Santa tools generate a random matching and treat a later dropout as either an error or a reason to redo the entire draw. Once people have already checked their matches or purchased gifts, starting over wastes money and creates confusion for the whole group.

## What It Does

- **Create & manage exchanges:** Organizers set up an exchange, add participants, configure pair exclusions (one-way or mutual), rotate/revoke tokens, and reopen persisted exchanges across sessions using their Swap ID and host token (the quick-switch list stays in browser memory only so tokens are never stored in the browser).
- **Generate a repair-ready draw:** Produces valid, randomized assignments that respect exclusions and leave fewer fragile handovers if someone later drops out.
- **Private gift box & gift locks:** Participants look up only their own match using their private token, unwrap their gift box without exposing other matches, and lock their assignment once they buy a gift.
- **Minimal-change dropout repair:** When a participant drops out, the exchange repairs affected pairings around locked gifts instead of reshuffling everyone, or lets the organizer reset and re-draw if existing locks block a valid repair.
- **Interactive 3D experience & engine benchmarks:** Includes an interactive 3D gift portal and snowy village visualization tied to exchange states, plus a benchmark runner (`npm run benchmark`) comparing repair outcomes against ordinary draws.

## Tech Stack

- **Frontend:** React, TypeScript, Vite, Motion, Three.js (`@react-three/fiber`, `@react-three/drei`), Lucide Icons
- **Backend & Storage:** Node.js HTTP server (TypeScript), AWS Lambda handler adapter, local JSON file store / in-memory store / DynamoDB adapter
- **Testing:** Vitest, `jsdom`

## Local Setup & Commands

Requires **Node.js 22+**.

```bash
npm ci
```

Run the backend API and Vite frontend in separate terminals:

```bash
# Terminal 1: API server on http://localhost:3001
npm run dev:api

# Terminal 2: Vite dev server on http://localhost:5173
npm run dev
```

Build and test commands:

```bash
npm test              # Run the Vitest test suite
npm run build         # Type-check and build the frontend to dist/
npm run build:server  # Build the Node/Lambda server bundle to dist-server/
```
