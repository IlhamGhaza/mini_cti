import { prisma } from "@/lib/db";
import { normalizeIoc, type IocType } from "@/lib/ioc-normalizer";
import type { WazuhIndexerHit } from "@/lib/wazuh-client";

export interface ExtractedObservable {
  fieldPath: string;
  expectedType: "ip" | IocType;
  rawValue: string;
  normalizedType: IocType | null;
  normalizedValue: string | null;
  valid: boolean;
  error?: string;
}

/**
 * Explicit observable field mappings per docs/13-IOC-CORRELATION-SPEC.md §3.
 * Only known structured paths are extracted; never scans arbitrary free-text.
 */
export const OBSERVABLE_FIELD_MAPPINGS: Array<{
  path: string;
  type: "ip" | IocType;
}> = [
  { path: "data.srcip", type: "ip" },
  { path: "data.dstip", type: "ip" },
  { path: "data.win.eventdata.ipAddress", type: "ip" },
  { path: "data.win.eventdata.sourceIp", type: "ip" },
  { path: "data.win.eventdata.destinationIp", type: "ip" },
  { path: "data.domain", type: "domain" },
  { path: "data.url", type: "url" },
  { path: "data.md5", type: "md5" },
  { path: "data.sha1", type: "sha1" },
  { path: "data.sha256", type: "sha256" },
  { path: "syscheck.md5_after", type: "md5" },
  { path: "syscheck.sha1_after", type: "sha1" },
  { path: "syscheck.sha256_after", type: "sha256" },
  { path: "data.email", type: "email" },
];

export function getNestedValue(
  obj: Record<string, unknown>,
  dotPath: string
): unknown {
  const parts = dotPath.split(".");
  let current: unknown = obj;
  for (const part of parts) {
    if (
      current === null ||
      current === undefined ||
      typeof current !== "object"
    ) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

export function extractObservablesFromEvent(
  rawEvent: Record<string, unknown>
): ExtractedObservable[] {
  const extracted: ExtractedObservable[] = [];

  for (const mapping of OBSERVABLE_FIELD_MAPPINGS) {
    const val = getNestedValue(rawEvent, mapping.path);
    if (typeof val !== "string" || !val.trim()) continue;

    const norm = normalizeIoc(mapping.type, val);
    if (norm.ok) {
      extracted.push({
        fieldPath: mapping.path,
        expectedType: mapping.type,
        rawValue: val,
        normalizedType: norm.type,
        normalizedValue: norm.normalized,
        valid: true,
      });
    } else {
      extracted.push({
        fieldPath: mapping.path,
        expectedType: mapping.type,
        rawValue: val,
        normalizedType: null,
        normalizedValue: null,
        valid: false,
        error: norm.error,
      });
    }
  }

  return extracted;
}

export function buildSocRecommendation(
  agentName: string,
  matchedField: string,
  matchedValue: string
): string {
  return [
    `1. Validate whether activity involving ${matchedValue} (field ${matchedField}) on asset '${agentName}' was expected or part of a controlled test.`,
    `2. Inspect adjacent Wazuh events for '${agentName}' around the same timestamp for corroborating telemetry.`,
    `3. Verify IOC source provenance, confidence score, freshness (first/last seen), and enrichment status.`,
    `4. Preserve the raw Wazuh alert document and correlation evidence.`,
    `5. Escalate to SOC L2 / Incident Response per SOP if suspicious context remains or operational impact is unclear.`,
  ].join("\n");
}

export interface ProcessEventResult {
  eventId: string;
  externalId: string;
  isNewEvent: boolean;
  extractedCount: number;
  matchesFound: number;
  incidentsCreated: number;
  incidentsReused: number;
}

/**
 * Persists a Wazuh alert idempotently and correlates its extracted observables
 * against Active IOCs using exact (type, valueNormalized) equality.
 */
export async function processAndCorrelateWazuhHit(
  hit: WazuhIndexerHit
): Promise<ProcessEventResult> {
  const source = hit._source ?? {};
  const externalId = hit._id;
  const indexName = hit._index ?? null;

  const rawTs =
    (source["@timestamp"] as string | undefined) ||
    (source["timestamp"] as string | undefined);
  const eventTimestamp = rawTs ? new Date(rawTs) : new Date();

  const agent = (source.agent ?? {}) as { id?: string; name?: string };
  const rule = (source.rule ?? {}) as {
    id?: string;
    level?: number;
    description?: string;
    groups?: string[];
  };

  const agentId = agent.id ?? null;
  const agentName = agent.name ?? "unknown-agent";
  const ruleId = String(rule.id ?? "0");
  const ruleLevel = Number(rule.level ?? 0);
  const ruleDescription = rule.description ?? null;
  const ruleGroups = Array.isArray(rule.groups)
    ? rule.groups.map(String)
    : [];

  const observables = extractObservablesFromEvent(source);

  const existingEvent = await prisma.wazuhEvent.findUnique({
    where: { externalId },
  });

  const isNewEvent = !existingEvent;
  const wazuhEvent = existingEvent
    ? existingEvent
    : await prisma.wazuhEvent.create({
        data: {
          externalId,
          indexName,
          eventTimestamp: Number.isNaN(eventTimestamp.getTime())
            ? new Date()
            : eventTimestamp,
          agentId,
          agentName,
          ruleId,
          ruleLevel,
          ruleDescription,
          ruleGroups,
          extractedObservables: observables as unknown as object,
          rawEvent: source as object,
        },
      });

  const validObservables = observables.filter(
    (o): o is ExtractedObservable & {
      normalizedType: IocType;
      normalizedValue: string;
    } => o.valid && o.normalizedType !== null && o.normalizedValue !== null
  );

  let matchesFound = 0;
  let incidentsCreated = 0;
  let incidentsReused = 0;

  for (const obs of validObservables) {
    // Exact type-aware match against ACTIVE indicators only
    const indicator = await prisma.indicator.findFirst({
      where: {
        type: obs.normalizedType,
        valueNormalized: obs.normalizedValue,
        status: "active",
      },
      include: { source: true },
    });

    if (!indicator) continue;
    matchesFound += 1;

    // Idempotent incident creation keyed by (eventId, indicatorId)
    const existingIncident = await prisma.incident.findUnique({
      where: {
        eventId_indicatorId: {
          eventId: wazuhEvent.id,
          indicatorId: indicator.id,
        },
      },
    });

    if (existingIncident) {
      incidentsReused += 1;
      continue;
    }

    await prisma.incident.create({
      data: {
        eventId: wazuhEvent.id,
        indicatorId: indicator.id,
        status: "new",
        severity: indicator.severity,
        wazuhRuleLevel: wazuhEvent.ruleLevel,
        confidence: indicator.confidence,
        matchedField: obs.fieldPath,
        matchedValue: obs.normalizedValue,
        recommendation: buildSocRecommendation(
          wazuhEvent.agentName,
          obs.fieldPath,
          obs.normalizedValue
        ),
        evidence: {
          create: [
            {
              evidenceType: "exact_match",
              description: `Exact ${obs.normalizedType} match in Wazuh alert field '${obs.fieldPath}' (${obs.rawValue} -> ${obs.normalizedValue}).`,
              evidenceData: {
                matchMethod: "exact",
                fieldPath: obs.fieldPath,
                rawValue: obs.rawValue,
                normalizedValue: obs.normalizedValue,
                observableType: obs.normalizedType,
                wazuhDocumentId: wazuhEvent.externalId,
                correlatedAt: new Date().toISOString(),
              },
            },
            {
              evidenceType: "wazuh_alert",
              description: `Wazuh Rule ${wazuhEvent.ruleId} (Level ${wazuhEvent.ruleLevel}) on agent '${wazuhEvent.agentName}': ${wazuhEvent.ruleDescription ?? "No description"}.`,
              evidenceData: {
                indexName: wazuhEvent.indexName,
                documentId: wazuhEvent.externalId,
                eventTimestamp: wazuhEvent.eventTimestamp.toISOString(),
                agentId: wazuhEvent.agentId,
                agentName: wazuhEvent.agentName,
                ruleId: wazuhEvent.ruleId,
                ruleLevel: wazuhEvent.ruleLevel,
                ruleGroups: wazuhEvent.ruleGroups,
              },
            },
            {
              evidenceType: "ioc_provenance",
              description: `Matched active IOC '${indicator.value}' (${indicator.type}) from source '${indicator.source.name}' (Confidence: ${indicator.confidence}/100, Severity: ${indicator.severity}).`,
              evidenceData: {
                indicatorId: indicator.id,
                sourceName: indicator.source.name,
                sourceKind: indicator.source.kind,
                confidence: indicator.confidence,
                severity: indicator.severity,
                firstSeen: indicator.firstSeen.toISOString(),
                lastSeen: indicator.lastSeen.toISOString(),
                status: indicator.status,
              },
            },
          ],
        },
      },
    });

    incidentsCreated += 1;
  }

  return {
    eventId: wazuhEvent.id,
    externalId: wazuhEvent.externalId,
    isNewEvent,
    extractedCount: observables.length,
    matchesFound,
    incidentsCreated,
    incidentsReused,
  };
}
