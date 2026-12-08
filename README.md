# ZERYNX Config Engine

Independent Cloudflare Worker API for the ZERYNX public Config Center.

> Important: a Worker can manage requests, subscriptions, health checks and usage accounting. It is not itself a VPN dataplane. A real VPN node/provisioner must be supplied separately and must provide authoritative usage counters. This repository deliberately refuses to return fake VPN configurations.

## Current foundation

- Versioned API under `/api/v1`
- Global request exception boundary and JSON error responses (helps prevent uncaught exceptions that surface as Worker error 1101)
- Strict origin allowlist for the public website
- D1 schema for nodes, subscriptions, config profiles, idempotent usage events and audit events
- Node radar with bounded health-check timeouts
- Subscription endpoint with server-calculated expiry countdown and quota remaining
- Authenticated usage ingestion endpoint; duplicate source event IDs are ignored
- No secrets or tokens in the browser bundle or repository

## Architecture

```text
https://zerynxit.github.io
        |
        | HTTPS /api/v1/*
        v
Cloudflare Worker: zerynx-config-engine
        |
        +---- D1: subscriptions, nodes, usage, audit
        |
        +---- health checks ----> configured node health endpoints
        |
        +---- authenticated usage reports <---- node-side telemetry agent
        |
        +---- future provisioner adapter ----> separately hosted, permitted VPN engine
```

## Error 1101 resilience

Cloudflare documents 1101 as an uncaught JavaScript exception. This Worker:
- keeps initialization free of network/database work;
- wraps every request in a final exception boundary;
- catches database and node-probe failures locally;
- validates JSON size and input shape before processing;
- uses bounded node probe timeouts and caps radar results;
- avoids unbounded loops, recursive Worker calls and large in-memory payloads.

This reduces application-level causes; it cannot guarantee that Cloudflare's runtime, account, bindings or external dependencies will never fail. 1102 is a separate resource-limit error.

## Usage accounting and expiry

- Usage is counted from node-side upload + download byte counters, not guessed from generated config size or Worker request bytes.
- The node agent must send each accounting event to `POST /api/v1/usage/report` with a unique `event_id`.
- Duplicate events are ignored by a unique database constraint.
- `GET /api/v1/subscriptions/{token}` returns used bytes, quota, remaining bytes, percentage and seconds remaining.
- Expiry is calculated from UTC timestamps on the server.
- Accuracy depends on the VPN engine's telemetry cadence and counter semantics. Until a real node reports counters, usage is unknown/zero—not a claim of measured traffic.

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/` | Basic Worker response |
| GET | `/api/v1/health` | Worker + D1 health |
| GET | `/api/v1/radar` | Probe configured node health endpoints |
| POST | `/api/v1/admin/nodes` | Authenticated node-pool upsert/disable |
| GET | `/api/v1/subscriptions/{token}` | Subscription state, expiry and usage |
| POST | `/api/v1/usage/report` | Authenticated node usage event |
| POST | `/api/v1/configs/create` | Deliberately disabled until a real provisioner is integrated |

## Cloudflare setup

1. Create a D1 database named `zerynx-config-engine`.
2. Replace `REPLACE_WITH_D1_DATABASE_ID` in `wrangler.toml` with the actual D1 database ID.
3. Add the Worker secret `USAGE_INGEST_TOKEN` only after a trusted node telemetry agent exists.
4. Set `ADMIN_API_TOKEN` as a Worker secret to manage nodes through the protected admin endpoint.
5. Keep `ALLOWED_ORIGINS` limited to the exact production frontend origin(s).
6. Apply migrations with `npm run db:remote`.
7. Deploy with `npm run deploy`.

Never commit `.dev.vars`, API tokens, private keys, client configs, or provider credentials.

## Local development

```bash
npm install
npm run db:local
npm run dev
```

## Planned next stages

1. Authenticated admin node-pool management (create, disable, drain, health policy).
2. Provisioner adapter contract and integration tests.
3. Trusted node telemetry agent with replay protection and counter reconciliation.
4. Subscription creation, secure token issuance, config rotation and revocation.
5. Admin dashboard and public subscription page integration.
6. Automated smoke tests, load tests and failure-injection tests.

No production VPN endpoint, node, subscription token, or working traffic quota is provisioned by this starter alone.