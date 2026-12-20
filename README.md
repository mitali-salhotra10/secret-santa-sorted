# Secret Santa, Sorted

A Secret Santa exchange app designed to handle one of the most frustrating parts of group gifting: someone dropping out after the draw.

## The Problem

Most Secret Santa apps rely on a complete re-draw when a participant drops out. That can change assignments for people who have already bought their gifts.

Secret Santa, Sorted takes a different approach. It generates assignments with future dropouts in mind and repairs the exchange with as few changes to existing assignments as possible.

## What It Does

- Create and manage Secret Santa exchanges, and reopen persisted swaps across refreshes using their Swap ID and host token (the quick-switch list stays in browser memory only so tokens are never persisted in the browser).
- Add participants and set one-way or mutual gifting exclusions.
- Generate assignments using a repair-aware matching algorithm.
- Give each participant private access to their assigned recipient.
- Let participants lock their gift once it has been purchased.
- Handle participant dropouts with a minimum-change repair algorithm, or recover and re-draw if existing locks block a valid repair.
- Rotate and revoke organizer and participant access tokens.
- Compare ordinary draws with repair-ready draws via the benchmark runner (`npm run benchmark`).

## Tech Stack

**Frontend:** React, TypeScript, Vite

**Backend:** Node.js, TypeScript

**3D & Animation:** Three.js, React Three Fiber, React Three Drei, Motion

**Storage & Deployment:** Local JSON file store / in-memory store / DynamoDB adapter (`DynamoDBLocal` endpoint support), AWS Lambda adapter, API Gateway HTTP API, AWS SAM (`template.yaml`), AWS Amplify config (`amplify.yml`)

**Testing:** Vitest, `jsdom`

## Run Locally

Requires **Node.js 22+**.

```bash
npm ci
```

Start the API:

```bash
npm run dev:api
```

Start the frontend in a separate terminal:

```bash
npm run dev
```

Open `http://localhost:5173`.

## Build & Test

```bash
npm test
npm run build
npm run build:server
```
