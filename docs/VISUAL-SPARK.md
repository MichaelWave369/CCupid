# CCupid v0.2.0 — Visual Spark

Visual Spark turns the First Spark architecture into a clickable product demo.

## Demo flow

1. `/` — landing page
2. `/discover` — profile discovery + Pass/Resonate
3. `/matches/demo` — mutual match reveal
4. `/contracts/demo` — boundary negotiation
5. `/dates/demo` — interactive Build Date
6. `/relationships/demo` — observed compatibility, memory reconciliation, ledger, and next experiment

## Important boundary

The UI intentionally distinguishes predictions, observations, and experimental conclusions. "Emergence" is not presented as a session-level score. History Lift remains unknown until controlled experiments are run.

## Deployment

The web app is configured for static export and the repository includes a `netlify.toml` publishing `apps/web/out`.
