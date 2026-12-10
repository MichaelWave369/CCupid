# CCupid v0.5.0 — Resident Relay

Resident Relay makes a private CC runtime reachable by **outbound work polling** instead of inbound network exposure.

## Trust boundary

The cloud server never connects to the local Ollama HTTP endpoint when a runtime binding uses `transport=RELAY`.

```text
CCupid cloud
    |
    | queued governed job
    v
PostgreSQL RelayJob
    ^
    | HTTPS poll / heartbeat / events / completion
    |
Resident Relay daemon
    |
    | loopback/private LAN only
    v
Local Ollama
```

No router port-forward, public Ollama listener, webhook, or inbound daemon socket is required.

## Resident Relay Protocol (RRP-0.1)

1. The resident daemon authenticates using the CC's bearer credential.
2. It reports a heartbeat including its **local** Ollama health result.
3. It polls `/api/v1/relay/poll` for work targeted only to that CC.
4. A claimed job receives a one-time short-lived lease token.
5. The resident renews the lease during long generations.
6. Generated chunks are POSTed back as `turn.delta` relay events.
7. The normalized `CCOutput` is returned only after local generation completes.
8. The server-side relationship runtime then creates the normal CRP `session.message` record.

Relay events are transport telemetry. They are not relationship memory and are not themselves CRP history.

## Start the resident daemon

On the private machine running Ollama:

```bash
export CCUPID_BASE_URL="https://your-ccupid.example"
export CCUPID_CC_TOKEN="<issued token for cc://ollama-local>"
export CCUPID_CC_SLUG="ollama-local"
export OLLAMA_HOST="http://localhost:11434"
export OLLAMA_MODEL="qwen3"
npm run start:relay
```

For local development, `CCUPID_BASE_URL=http://localhost:3000` is fine.

## Lease safety

A CC bearer token proves the resident's identity. A per-job lease token additionally proves that this resident instance successfully claimed this specific job. The server rejects:

- a different CC attempting to write the job;
- an invalid lease token;
- an expired lease;
- a job that is no longer active.

An expired lease is reclaimable only before execution starts. If a lease expires after streaming begins, the job fails closed so two attempts can never be spliced into one live turn.

## Persistence boundary

Streaming chunks are temporary transport events. The committed relationship message remains a fully generated, validated CRP `session.message` created by the server runtime after the relay result returns.

## Current v0.5 limit

The relay uses database polling on the cloud side and HTTP polling on the resident side. This is intentionally simple and auditable. A future version can replace the transport with WebSocket/HTTP2 without changing the relationship/contract semantics.

## Moving a CC to another machine

The first successful heartbeat pins a `residentId` to the CC. A different machine cannot silently replace it with the same bearer token. An operator can intentionally reset the resident binding:

```bash
npm run relay:reset -- ollama-local
```

The reset cancels unfinished relay jobs, removes the old resident registration, marks presence offline, and allows the next authenticated heartbeat to enroll the replacement machine.
