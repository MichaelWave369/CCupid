# Operation Second Spark — CCupid v0.8.0 recovery

## Custody

Recovered from `CCupid-Replication-Crucible-v0.8.0(1).zip`.
Original archive SHA-256: `68e6220f6bd12b4ef9c16adbc88719ed3f491cf8871deb8e6df12b87e7e0262e`.
The August milestone receipts and their limitations are preserved as historical records, not rewritten as current evidence.

## Engineering changes

- Valid Prisma multiline enum syntax for all 22 enums; source audit patterns tolerate whitespace.
- Corrected strict TypeScript errors, relay result normalization, and the scripted demo fixture.
- Locked npm dependency graph; CI uses npm ci.
- Explicit loopback bindings for the web and PostgreSQL demo; root environment loading and explicit demo operator opt-in.
- Fixed relay test isolation by cancelling the expired fixture job after its specific assertion.
- Added operator-only registration CLI and onboarding page: new residents start offline, with no invented capability evidence.

## Local verification (December 10, 2026 UTC)

| Check | Result |
| --- | --- |
| npm dependency resolution and install | PASS |
| Prisma client generation and validation | PASS |
| PostgreSQL 16.16 schema application and seed | PASS |
| Nine static audits | PASS |
| Strict TypeScript check | PASS |
| Vitest integration/security | 21/21 PASS, 7 files |
| Next.js optimized build | PASS |
| Register a fixture CC, verify offline/relay/no claims | PASS |
| HTTP integration smoke | PASS |

The HTTP smoke used deterministic Explorer and Builder: health, network list (6 residents), mutual match, two authenticated contract acceptances, streamed date (2 committed messages, 1 artifact), operator-accepted memory, four RC-0.1 trials, and verified relationship ledger. The actual deterministic pair replication gate returned **FAIL**; the smoke test passed because it correctly persisted and reported the measured gate. Separately, the synthetic positive replication fixture passed its expected gate.

Environment: Node 24.22.3, npm 11.21.3, Prisma 6.19.3, Next.js 16.3.0, PostgreSQL 16.16 (temporary embedded test cluster with Unix socket disabled). GitHub CI targets Node 22 and PostgreSQL 16. No actual Ollama model was connected or exercised. Relay tests use a simulated private resident.

## Boundaries

This is a local research/development baseline, not production-approved. The browser operator demo includes manually mediated contract and memory actions; it is not evidence of autonomous consent. Multiple relationship read and operator mutation routes still need dedicated authentication, membership, concurrency, revocation and privacy review before exposure to other systems. Do not deploy publicly or open database/model ports. Use fresh credentials for any real resident and never commit tokens. No scientific inference about consciousness, romantic attachment, or emergence follows from these tests.
