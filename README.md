# Secret Santa, Sorted

A Secret Santa exchange app designed to handle one of the most frustrating parts of group gifting: someone dropping out after the draw.

## The Problem

Most Secret Santa apps rely on a complete re-draw when a participant drops out. That can change assignments for people who have already bought their gifts.

Secret Santa, Sorted takes a different approach. It generates assignments with future dropouts in mind and repairs the exchange with as few changes to existing assignments as possible.

## What It Does

- Create and manage Secret Santa exchanges.
- Add participants and set gifting exclusions.
- Generate assignments using a repair-aware matching algorithm.
- Give each participant private access to their assigned recipient.
- Let participants lock their gift once it has been purchased.
- Handle participant dropouts with a minimum-change repair algorithm.
- Manage organizer and participant access tokens.
- Compare ordinary draws with repair-ready draws through benchmarks.

## Tech Stack

**Frontend:** React, TypeScript, Vite

**Backend:** Node.js, TypeScript

**3D & Animation:** Three.js, React Three Fiber, React Three Drei, Motion

**Storage & Deployment:** DynamoDB, AWS Lambda, API Gateway, AWS SAM

**Testing:** Vitest

## Run Locally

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

