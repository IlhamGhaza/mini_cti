import { prisma } from "@/lib/db";
import {
  IOC_STATUSES,
  SEVERITIES,
  normalizeIoc,
  type IocStatus,
  type Severity,
} from "@/lib/ioc-normalizer";

export interface RawIngestionRow {
  type?: string;
  value?: string;
  source?: string;
  sourceName?: string;
  confidence?: string | number;
  severity?: string;
  status?: string;
  first_seen?: string;
  firstSeen?: string;
  last_seen?: string;
  lastSeen?: string;
  notes?: string;
  tags?: string | string[];
}

export function parseCsvRows(csvText: string): RawIngestionRow[] {
  const lines = csvText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) return [];

  const splitCsvLine = (line: string): string[] => {
    const out: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === "," && !inQuotes) {
        out.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    out.push(current.trim());
    return out;
  };

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase().trim());
  const rows: RawIngestionRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = cols[idx] ?? "";
    });
    rows.push(row as unknown as RawIngestionRow);
  }

  return rows;
}

export async function processIngestion(params: {
  filename: string;
  format: "json" | "csv";
  content: string;
  defaultSourceName?: string;
}) {
  let rows: RawIngestionRow[];

  if (params.format === "json") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(params.content);
    } catch {
      throw new Error("Invalid JSON payload.");
    }
    if (!Array.isArray(parsed)) {
      throw new Error("JSON ingestion expects an array of IOC objects.");
    }
    rows = parsed as RawIngestionRow[];
  } else {
    rows = parseCsvRows(params.content);
    if (rows.length === 0) {
      throw new Error("CSV has no data rows (requires header + at least 1 row).");
    }
  }

  const run = await prisma.ingestionRun.create({
    data: {
      filename: params.filename,
      format: params.format,
      status: "running",
    },
  });

  let acceptedCount = 0;
  let duplicateCount = 0;
  let rejectedCount = 0;

  for (let idx = 0; idx < rows.length; idx++) {
    const row = rows[idx];
    const rowNumber = idx + 1;
    const rawValue = String(row.value ?? "").trim();
    const rawType = String(row.type ?? "").trim();

    if (!rawType || !rawValue) {
      rejectedCount += 1;
      await prisma.ingestionItem.create({
        data: {
          runId: run.id,
          rowNumber,
          rawValue: rawValue || "(empty)",
          rowStatus: "rejected",
          errorMessage: "Missing required 'type' or 'value' field.",
        },
      });
      continue;
    }

    const norm = normalizeIoc(rawType, rawValue);
    if (!norm.ok) {
      rejectedCount += 1;
      await prisma.ingestionItem.create({
        data: {
          runId: run.id,
          rowNumber,
          rawValue,
          rowStatus: "rejected",
          errorMessage: norm.error,
        },
      });
      continue;
    }

    const confidenceNum = Number(row.confidence ?? 60);
    if (Number.isNaN(confidenceNum) || confidenceNum < 0 || confidenceNum > 100) {
      rejectedCount += 1;
      await prisma.ingestionItem.create({
        data: {
          runId: run.id,
          rowNumber,
          rawValue,
          rowStatus: "rejected",
          errorMessage: `Invalid confidence '${row.confidence}' (must be 0–100).`,
        },
      });
      continue;
    }

    const rawSev = String(row.severity ?? "medium").toLowerCase().trim();
    const severity: Severity = (SEVERITIES as readonly string[]).includes(rawSev)
      ? (rawSev as Severity)
      : "medium";

    const rawStatus = String(row.status ?? "active").toLowerCase().trim();
    const status: IocStatus = (IOC_STATUSES as readonly string[]).includes(
      rawStatus
    )
      ? (rawStatus as IocStatus)
      : "active";

    const sourceName =
      String(row.source ?? row.sourceName ?? params.defaultSourceName ?? "").trim() ||
      `Imported (${params.filename})`;

    const firstSeenRaw = row.first_seen ?? row.firstSeen;
    const lastSeenRaw = row.last_seen ?? row.lastSeen;
    const firstSeen =
      firstSeenRaw && !Number.isNaN(new Date(firstSeenRaw).getTime())
        ? new Date(firstSeenRaw)
        : new Date();
    const lastSeen =
      lastSeenRaw && !Number.isNaN(new Date(lastSeenRaw).getTime())
        ? new Date(lastSeenRaw)
        : firstSeen;

    const tags = Array.isArray(row.tags)
      ? row.tags.map((t) => String(t).trim()).filter(Boolean)
      : typeof row.tags === "string"
        ? row.tags
            .split(/[;|]/)
            .map((t) => t.trim())
            .filter(Boolean)
        : [];

    const existing = await prisma.indicator.findUnique({
      where: {
        type_valueNormalized: {
          type: norm.type,
          valueNormalized: norm.normalized,
        },
      },
    });

    if (existing) {
      duplicateCount += 1;
      // Policy: update lastSeen if newer, preserve existing record without creating duplicate
      if (lastSeen > existing.lastSeen) {
        await prisma.indicator.update({
          where: { id: existing.id },
          data: { lastSeen },
        });
      }
      await prisma.ingestionItem.create({
        data: {
          runId: run.id,
          indicatorId: existing.id,
          rowNumber,
          rawValue,
          rowStatus: "duplicate",
          errorMessage: `Duplicate of existing ${norm.type} '${norm.normalized}'.`,
        },
      });
      continue;
    }

    const source = await prisma.intelSource.upsert({
      where: { name: sourceName },
      update: {},
      create: {
        name: sourceName,
        kind: params.format === "json" ? "json_import" : "csv_import",
      },
    });

    const created = await prisma.indicator.create({
      data: {
        type: norm.type,
        value: norm.display,
        valueNormalized: norm.normalized,
        sourceId: source.id,
        confidence: Math.round(confidenceNum),
        severity,
        firstSeen,
        lastSeen,
        status,
        tags,
        notes: row.notes ? String(row.notes).trim() : null,
      },
    });

    acceptedCount += 1;
    await prisma.ingestionItem.create({
      data: {
        runId: run.id,
        indicatorId: created.id,
        rowNumber,
        rawValue,
        rowStatus: "accepted",
      },
    });
  }

  const finalStatus =
    acceptedCount === 0 && duplicateCount === 0 && rejectedCount > 0
      ? "failed"
      : rejectedCount > 0
        ? "partial"
        : "completed";

  const finishedRun = await prisma.ingestionRun.update({
    where: { id: run.id },
    data: {
      status: finalStatus,
      acceptedCount,
      duplicateCount,
      rejectedCount,
      finishedAt: new Date(),
    },
    include: {
      items: {
        orderBy: { rowNumber: "asc" },
      },
    },
  });

  return finishedRun;
}
