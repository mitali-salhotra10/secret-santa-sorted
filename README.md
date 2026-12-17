# Secret Santa, Sorted

A repair-ready gift exchange prototype. The initial draw is sampled from valid matchings and scored by the number of blocked direct handovers. On a single dropout, one shortest augmenting-path search finds a minimum-changed-giver repair while preserving every other locked giver.

## Current scope

- React + Vite + TypeScript frontend
- Vitest test suite
- Randomized valid matching sampler
- Repair-ready draw selection (default 200 samples)
- Single-dropout shortest augmenting-path repair
- Gift-lock semantics: the departing participant's Santa may change recipient even if their original gift was marked bought; locks protect all other givers
- Benchmark metrics including average changed givers

## Important trade-offs

- Repair-ready selection is a heuristic over sampled valid draws, not a globally optimal draw guarantee.
- It biases the initial draw toward assignments with fewer blocked handovers, reducing the set/probability of pairings compared with unconstrained random selection.
- With no exclusions, a top-scoring draw has no mutual two-person pairs. Consequently, each participant can infer that their recipient is not their own Santa. This is a privacy trade-off and should be disclosed.
- BFS tie-breaking is randomized using Node's cryptographic `randomInt`; this engine is intended to run server-side (for example, in Lambda), not in the browser bundle.

## Setup

```bash
npm install
npm test
npm run dev
npm run build
```

## AI tools disclosure

Development assistance in this project used ChatGPT. Add any other AI tools actually used by the team to the final submission disclosure.

## Deployment

Amplify deployment is not yet configured. Connect the GitHub repository to AWS Amplify and select the Vite build settings (`npm run build`, output directory `dist`).

## Hackathon checklist

- [ ] Confirm student verification in the Winter Hacks participant dashboard.
- [ ] Create the public GitHub repository and push this project.
- [ ] Connect the repository to AWS Amplify and complete the first deployment.
- [ ] Record all AI tools used by every team member in the submission write-up.

Student verification is account-specific and has not been verified from this development environment.
