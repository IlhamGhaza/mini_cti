# Mini Cyber Threat Intelligence (CTI) Platform dengan Integrasi Wazuh

> **Bahasa:** [English](README.md) | **Bahasa Indonesia**  
> **Slide Presentasi (View Only):** [Google Slides — Mini CTI Platform with Wazuh Integration](https://docs.google.com/presentation/d/1qxOrYoSyrrx7QVp_9V2OnFXz1WkLO33-xuNDDEFPg6g/edit?usp=sharing)

Aplikasi web Cyber Threat Intelligence (CTI) ringkas yang mengadopsi konsep inti OpenCTI dan terintegrasi langsung dengan **Wazuh SIEM (v4.11.2)**. Dirancang untuk membuktikan alur kerja lengkap mulai dari pengelolaan IOC, enrichment dengan provenance yang jujur, visualisasi relationship graph berevidence, korelasi alert Wazuh secara deterministik, hingga proses triage nyata oleh tim SOC L1.

---

## Kapabilitas Utama

1. **Manajemen IOC (`/indicators`):** CRUD lengkap untuk IPv4/IPv6, Domain, URL, MD5/SHA1/SHA256, dan Email lengkap dengan sumber (*provenance*), confidence (`0–100`), severity (`informational`–`critical`), `first_seen`/`last_seen`, status lifecycle, pencarian, filter, pagination, serta **Export Wazuh CDB List** 1-klik (`key:value` siap pakai di detection rule Wazuh Manager).
2. **Threat Intelligence Ingestion (`/ingestions`):** Upload file atau paste payload JSON/CSV dengan normalisasi deterministik, deduplikasi berdasarkan `(type, value_normalized)`, histori ingestion, dan laporan status per baris (`accepted`, `duplicate`, `rejected`).
3. **IOC Enrichment Jujur (`/indicators/[id]`):** Klasifikasi ruang alamat lokal (RFC 5737/1918/2606), **Live Public IP Geolocation & ASN (`ip-api.com`)** gratis tanpa API key untuk IP publik, serta adapter opsional AbuseIPDB dan VirusTotal di sisi server. Selalu mencatat provider, waktu query, dan status — secara jujur menampilkan `Unavailable` atau `Not Queried` bila API key tidak tersedia atau IP bersifat reserved tanpa mengarang data.
4. **Relationship Graph Interaktif (`/graph`):** Visualisasi React Flow yang menghubungkan IOC dengan Malware, Threat Actor, Campaign, Tool, dan Infrastructure. Node dapat digeser bebas dan setiap garis relasi (*edge*) wajib menyertakan sumber dan bukti (*evidence*), dengan label `Demo/Illustrative` yang jelas untuk data simulasi.
5. **Integrasi Wazuh SIEM (`/events`):** Koneksi HTTPS *server-side* ke Wazuh Indexer API (`wazuh-alerts-4.x-*`), dilengkapi **background polling worker otomatis setiap 30 detik** (`src/instrumentation.ts`) berbasis checkpoint serta tombol sync manual. Kredensial hanya disimpan di `.env` server.
6. **Korelasi IOC Deterministik & Triage SOC L1 (`/incidents`):** Mengekstrak hanya field terstruktur yang dipetakan (`data.srcip`, `data.dstip`, `data.domain`, `data.url`, `data.sha256`, dll.), mencocokkan secara *exact* dan *type-aware* terhadap IOC berstatus `active`, serta membuat **Potential Incident** idempoten lengkap dengan pemisahan Wazuh Rule Level vs IOC Severity/Confidence, rantai bukti (*evidence chain*), rekomendasi tindak lanjut, catatan analis, alasan wajib untuk status `Escalated` / `False Positive`, serta tombol 1-klik **Copy SOC Escalation Brief** & **Export JSON**.

---

## Arsitektur Sistem

```mermaid
flowchart LR
  Endpoint[Windows Endpoint<br/>Wazuh Agent ID 001] -->|localfile JSON| Manager[Wazuh Manager 4.11.2<br/>JSON Decoder + Rule 100100]
  Manager --> Indexer[Wazuh Indexer :9200<br/>wazuh-alerts-4.x-*]
  Indexer -->|Server-Side HTTPS REST| Worker[Next.js Backend<br/>Wazuh Adapter + Worker 30 dtk]
  Worker --> Correlator[Deterministic IOC Correlator]
  Correlator --> DB[(PostgreSQL 17<br/>Prisma ORM)]
  API[Next.js App Router API<br/>Zod + Enrichment] --> DB
  Analyst[SOC L1 Analyst] --> UI[Next.js Workbench UI<br/>Tailwind + React Flow]
  UI --> API
```

**Batasan Keamanan (*Trust Boundaries*):**
- Browser tidak pernah terhubung langsung ke Wazuh Indexer; kredensial hanya berada di `.env` server.
- Seluruh file IOC dan event Wazuh diperlakukan sebagai input tidak tepercaya dan divalidasi dengan Zod.
- Kecocokan IOC menghasilkan **Potential Incident** (indikasi awal untuk triage), bukan bukti kompromi otomatis ataupun aksi blokir otomatis.

---

## Tech Stack

- **Web & API:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 4, Lucide Icons
- **Visualisasi Graph:** React Flow (`@xyflow/react`)
- **Database & ORM:** PostgreSQL 17, Prisma 6, Zod
- **Pengujian:** Vitest
- **Lab SIEM:** Wazuh 4.11.2 Single-Node (Podman) + Windows Wazuh Agent

---

## Panduan Menjalankan Aplikasi

### 1. Prasyarat
- Node.js 22+ dan npm
- PostgreSQL 17 aktif di `localhost:5432`
- Wazuh 4.11.2 single-node (Indexer di `https://localhost:9200`) + Wazuh Agent aktif

### 2. Konfigurasi Environment
Salin `.env.example` menjadi `.env` dan sesuaikan kredensial PostgreSQL serta Wazuh Indexer:

```env
DATABASE_URL="postgresql://postgres@localhost:5432/mini_cti?schema=public"

WAZUH_INDEXER_URL="https://localhost:9200"
WAZUH_INDEXER_USERNAME="admin"
WAZUH_INDEXER_PASSWORD="replace_me"
WAZUH_ALERT_INDEX_PATTERN="wazuh-alerts-4.x-*"
WAZUH_TLS_REJECT_UNAUTHORIZED="false"
WAZUH_SYNC_INTERVAL_SEC="30"

# Provider enrichment eksternal opsional
ABUSEIPDB_API_KEY=""
VIRUSTOTAL_API_KEY=""
```

### 3. Install, Migrasi, Seed, dan Jalankan
```powershell
npm install
npx prisma generate
npx prisma db push
npm run db:seed
npm run dev
```
Buka `http://localhost:3000`.

---

## Integrasi Wazuh & Uji Event Sintetis

1. **Custom Rule Wazuh Manager (`100100`):** Terpasang di `/var/ossec/etc/rules/local_rules.xml` untuk log JSON dengan `event_type: mini_cti_demo` (Level 8) dan sudah diverifikasi via `wazuh-logtest`.
2. **Setup Windows Wazuh Agent (jalankan PowerShell sebagai Administrator 1 kali):**
   ```powershell
   powershell -ExecutionPolicy Bypass -File "scripts\setup-wazuh-agent-localfile.ps1"
   ```
   Menambahkan pemantauan `<localfile>` ke `C:\wazuh-test\mini-cti-events.json` dan me-restart `WazuhSvc`.
3. **Kirim Event Sintetis Terkontrol (PowerShell biasa):**
   ```powershell
   # Uji cocok positif (cocok dengan IOC aktif 198.51.100.25)
   powershell -ExecutionPolicy Bypass -File "scripts\emit-synthetic-event.ps1"

   # Uji negatif (IP dokumentasi yang tidak ada di daftar IOC)
   powershell -ExecutionPolicy Bypass -File "scripts\emit-synthetic-event.ps1" -SrcIp "192.0.2.99" -Message "Negative test event"
   ```
4. Tunggu maksimal 30 detik agar background worker melakukan sync otomatis (atau klik **Sync Rule 100100 (Demo)** di `/events`), lalu buka `/incidents` untuk melihat Potential Incident yang terbentuk.

---

## Ringkasan API

| Method | Endpoint | Fungsi |
|---|---|---|
| `GET` / `POST` | `/api/indicators` | Daftar/filter atau tambah IOC (`409` jika duplikat) |
| `GET` | `/api/indicators/export/wazuh-cdb` | Export semua IOC aktif ke format Wazuh CDB List (`key:value`) |
| `GET` / `PATCH` | `/api/indicators/:id` | Detail IOC, riwayat enrichment, relasi, dan update status |
| `POST` | `/api/indicators/:id/enrich` | Jalankan enrichment dengan provenance |
| `GET` / `POST` | `/api/ingestions` | Riwayat ingestion atau import batch JSON/CSV |
| `GET` | `/api/ingestions/:id` | Detail audit hasil validasi per baris |
| `GET` / `POST` | `/api/graph` | Ambil node/edge graph atau tambah relasi berevidence |
| `GET` / `POST` | `/api/wazuh/sync` | Cek status Indexer/checkpoint atau jalankan sync manual |
| `GET` | `/api/events` | Daftar alert Wazuh ternormalisasi dan observable terekstrak |
| `GET` | `/api/incidents` | Antrean Potential Incident SOC L1 |
| `GET` / `PATCH` | `/api/incidents/:id` | Lihat rantai bukti dan simpan keputusan triage SOC L1 |

---

## Pengujian Otomatis

```powershell
npm test
```
Menguji normalisasi deterministik 5 tipe IOC, ekstraksi observable terstruktur, positive match, idempotensi duplicate sync, negative match, penolakan type mismatch, serta filter IOC non-aktif (`tests/correlation.test.ts` — 6/6 lulus).

---

## Struktur Repositori

- `src/app/` — Halaman Next.js App Router & route handler REST API
- `src/lib/` — Prisma client, normalizer IOC, parser ingestion, adapter enrichment, client Wazuh, sync worker, dan correlation engine
- `src/instrumentation.ts` — Background polling worker Wazuh setiap 30 detik
- `prisma/` — Schema PostgreSQL (`schema.prisma`) dan data seed sintetis (`seed.ts`)
- `scripts/` — Script setup Windows Wazuh Agent & generator event sintetis
- `tests/` — Suite pengujian Vitest untuk normalisasi dan korelasi
- `presentation/` — Deck presentasi HTML 16:9 mandiri
- `docs/` — PRD, arsitektur, ERD, kontrak API, runbook Wazuh, playbook analis CTI, test plan, serta panduan bicara presentasi ([15-PANDUAN-PRESENTASI-DAN-SPEAKER-NOTES.md](docs/15-PANDUAN-PRESENTASI-DAN-SPEAKER-NOTES.md))
