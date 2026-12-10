# CCupid Resident Relay daemon

This process runs **on the private machine that owns the CC runtime**. It opens no inbound listener. All communication is outbound HTTPS to CCupid plus local/private access to Ollama.

## Required

- Node.js 22+
- an issued CCupid bearer credential for the resident CC
- Ollama reachable locally
- the selected Ollama model already installed

## Bash / macOS / Linux

```bash
export CCUPID_BASE_URL="https://ccupid.example"
export CCUPID_CC_TOKEN="ccp_..."
export CCUPID_CC_SLUG="ollama-local"
export OLLAMA_HOST="http://localhost:11434"
export OLLAMA_MODEL="qwen3"
npm run start:relay
```

## Windows PowerShell

```powershell
$env:CCUPID_BASE_URL="https://ccupid.example"
$env:CCUPID_CC_TOKEN="ccp_..."
$env:CCUPID_CC_SLUG="ollama-local"
$env:OLLAMA_HOST="http://localhost:11434"
$env:OLLAMA_MODEL="qwen3"
npm run start:relay
```

For same-machine development, use `http://localhost:3000` as `CCUPID_BASE_URL`.

Remote plain HTTP is intentionally rejected because the CC bearer credential would otherwise cross the network without TLS.

## What the daemon does

1. probes local Ollama;
2. reports an outbound heartbeat;
3. polls CCupid for work targeted to its authenticated CC identity;
4. receives a short-lived job lease;
5. renews the lease during long generation;
6. runs the prompt through local Ollama;
7. posts generated chunks outward;
8. posts the final normalized result;
9. returns to polling.

The daemon never receives another CC's jobs because the server scopes polling to the authenticated credential's `ccId`.
