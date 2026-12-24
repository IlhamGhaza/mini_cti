# Mini Cyber Threat Intelligence (CTI) Platform with Wazuh Integration

> **Language:** **English** | [Bahasa Indonesia](README.id.md)  
> **Presentation Slides :** [Google Slides — Mini CTI Platform with Wazuh Integration](https://docs.google.com/presentation/d/1qxOrYoSyrrx7QVp_9V2OnFXz1WkLO33-xuNDDEFPg6g/edit?usp=sharing)

A compact, operational Cyber Threat Intelligence (CTI) web application inspired by core OpenCTI concepts and integrated with **Wazuh SIEM (v4.11.2)**. Built to demonstrate end-to-end IOC lifecycle management, honest enrichment provenance, evidenced threat relationship graphs, deterministic Wazuh alert correlation, and practical SOC L1 triage.

---

## Core Capabilities

1. **IOC Management (`/indicators`):** Full CRUD for IPv4/IPv6, Domain, URL, MD5/SHA1/SHA256, and Email indicators with source provenance, confidence (`0–100`), severity (`informational`–`critical`), `first_seen`/`last_seen`, lifecycle status, search, filters, pagination, and one-click **Wazuh CDB List Export** (`key:value` format ready for Wazuh Manager detection rules).
2. **Threat Intelligence Ingestion (`/ingestions`):** Upload or paste JSON/CSV indicator batches with deterministic normalization, `(type, value_normalized)` deduplication, run history, and per-row error reporting (`accepted`, `duplicate`, `rejected`).
3. **Honest IOC Enrichment (`/indicators/[id]`):** Local RFC 5737/1918/2606 scope classification, live free **Public IP Geolocation & ASN (`ip-api.com`)** for routable IPs, plus optional server-side AbuseIPDB and VirusTotal adapters. Always records provider, query timestamp, and status — explicitly reports `Unavailable` or `Not Queried` when API keys are absent or IP is reserved, never fabricating threat data.
4. **Interactive Relationship Graph (`/graph`):** React Flow graph visualizing IOC links to Malware, Threat Actors, Campaigns, Tools, and Infrastructure. Nodes are draggable and every edge requires a documented source and evidence record (demo links are explicitly labeled `Demo/Illustrative`).
5. **Wazuh SIEM Integration (`/events`):** Server-side HTTPS integration with the Wazuh Indexer API (`wazuh-alerts-4.x-*`), backed by an automatic **30-second background polling worker** (`src/instrumentation.ts`) with checkpoint tracking plus manual bounded sync triggers. Credentials stay strictly in server `.env`.
6. **Deterministic IOC Correlation & SOC L1 Triage (`/incidents`):** Extracts only explicitly mapped structured fields (`data.srcip`, `data.dstip`, `data.domain`, `data.url`, `data.sha256`, etc.), performs exact type-aware matching against `active` IOCs, and creates idempotent **Potential Incidents** with separate Wazuh rule level vs. IOC severity/confidence, evidence chain, non-prescriptive recommendations, analyst notes, mandatory disposition reasons for `Escalated` / `False Positive`, and one-click **Copy SOC Escalation Brief** / **Export JSON**.

---

## System Architecture

```mermaid
flowchart LR
  Endpoint[Windows Endpoint<br/>Wazuh Agent ID 001] -->|localfile JSON| Manager[Wazuh Manager 4.11.2<br/>JSON Decoder + Rule 100100]
  Manager --> Indexer[Wazuh Indexer :9200<br/>wazuh-alerts-4.x-*]
  Indexer -->|Server-Side HTTPS REST| Worker[Next.js Backend<br/>Wazuh Adapter + 30s Worker]
  Worker --> Correlator[Deterministic IOC Correlator]
  Correlator --> DB[(PostgreSQL 17<br/>Prisma ORM)]
  API[Next.js App Router API<br/>Zod + Enrichment] --> DB
  Analyst[SOC L1 Analyst] --> UI[Next.js Workbench UI<br/>Tailwind + React Flow]
  UI --> API
```

**Trust Boundaries:**
- The browser never communicates directly with Wazuh Indexer; credentials exist only in server-side `.env`.
- All imported IOCs and incoming Wazuh alerts are treated as untrusted input and validated with Zod.
- An IOC match generates a **Potential Incident** (triage lead), never an automated block or confirmed compromise claim.

---

## Tech Stack

- **Web & API:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 4, Lucide Icons
- **Graph Visualization:** React Flow (`@xyflow/react`)
- **Database & ORM:** PostgreSQL 17, Prisma 6, Zod
- **Testing:** Vitest
- **SIEM Lab:** Wazuh 4.11.2 Single-Node (Podman) + Windows Wazuh Agent

---

## Quick Start

### 1. Prerequisites
- Node.js 22+ and npm
- PostgreSQL 17 running on `localhost:5432`
- Wazuh 4.11.2 single-node (Indexer on `https://localhost:9200`) + enrolled Wazuh Agent

### 2. Environment Setup
Copy `.env.example` to `.env` and fill in your local PostgreSQL and Wazuh Indexer credentials:

```env
DATABASE_URL="postgresql://postgres@localhost:5432/mini_cti?schema=public"

WAZUH_INDEXER_URL="https://localhost:9200"
WAZUH_INDEXER_USERNAME="admin"
WAZUH_INDEXER_PASSWORD="replace_me"
WAZUH_ALERT_INDEX_PATTERN="wazuh-alerts-4.x-*"
WAZUH_TLS_REJECT_UNAUTHORIZED="false"
WAZUH_SYNC_INTERVAL_SEC="30"

# Optional external enrichment providers
ABUSEIPDB_API_KEY=""
VIRUSTOTAL_API_KEY=""
```

### 3. Install, Migrate, Seed, and Run
```powershell
npm install
npx prisma generate
npx prisma db push
npm run db:seed
npm run dev
```
Open `http://localhost:3000`.

---

## Wazuh Integration & Synthetic Event Proof

1. **Wazuh Manager Custom Rule (`100100`):** Installed in `/var/ossec/etc/rules/local_rules.xml` matching `<decoded_as>json</decoded_as>` and `<field name="event_type">^mini_cti_demo$</field>` (Level 8). Verified with `wazuh-logtest`.
2. **Windows Wazuh Agent Setup (Run PowerShell as Administrator once):**
   ```powershell
   powershell -ExecutionPolicy Bypass -File "scripts\setup-wazuh-agent-localfile.ps1"
   ```
   Configures `<localfile>` monitoring on `C:\wazuh-test\mini-cti-events.json` and restarts `WazuhSvc`.
3. **Emit Controlled Synthetic Events (Standard PowerShell):**
   ```powershell
   # Positive match (matches seeded active IOC 198.51.100.25)
   powershell -ExecutionPolicy Bypass -File "scripts\emit-synthetic-event.ps1"

   # Negative match (unrelated RFC 5737 IP)
   powershell -ExecutionPolicy Bypass -File "scripts\emit-synthetic-event.ps1" -SrcIp "192.0.2.99" -Message "Negative test event"
   ```
4. Wait up to 30 seconds for the background worker (or click **Sync Rule 100100 (Demo)** on `/events`), then inspect the correlated incident under `/incidents`.

---

## API Overview

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` / `POST` | `/api/indicators` | List/filter or create IOC (returns `409` on duplicate) |
| `GET` | `/api/indicators/export/wazuh-cdb` | Export active IOCs in Wazuh CDB List (`key:value`) format |
| `GET` / `PATCH` | `/api/indicators/:id` | Indicator detail, enrichment history, relationships, lifecycle update |
| `POST` | `/api/indicators/:id/enrich` | Trigger honest enrichment lookup |
| `GET` / `POST` | `/api/ingestions` | List ingestion runs or upload/process JSON/CSV batch |
| `GET` | `/api/ingestions/:id` | Per-row ingestion audit details |
| `GET` / `POST` | `/api/graph` | Fetch nodes/edges or add evidenced relationship |
| `GET` / `POST` | `/api/wazuh/sync` | Check Indexer health/checkpoint or trigger bounded sync |
| `GET` | `/api/events` | List normalized Wazuh alerts and extracted observables |
| `GET` | `/api/incidents` | List/filter SOC L1 potential incidents |
| `GET` / `PATCH` | `/api/incidents/:id` | Inspect evidence chain and record SOC L1 triage decision |

---

## Automated Tests

```powershell
npm test
```
Covers deterministic normalization across all 5 IOC types, structured observable extraction, positive IP match, duplicate sync idempotency, negative match, type mismatch rejection, and inactive IOC filtering (`tests/correlation.test.ts` — 6/6 passing).

---

## Repository Structure

- `src/app/` — Next.js App Router pages & REST API route handlers
- `src/lib/` — Prisma client, IOC normalizer, ingestion parser, enrichment adapter, Wazuh client, sync worker, correlation engine
- `src/instrumentation.ts` — In-process 30-second Wazuh polling worker
- `prisma/` — PostgreSQL schema (`schema.prisma`) and synthetic seed (`seed.ts`)
- `scripts/` — Windows Wazuh Agent setup & synthetic event emitter scripts
- `tests/` — Vitest normalization and correlation test suite
- `presentation/` — Standalone 16:9 HTML slide deck
- `docs/` — PRD, architecture, ERD, API contract, Wazuh runbook, CTI analyst playbook, test plan, and presentation speaker notes
