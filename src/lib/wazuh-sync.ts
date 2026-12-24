import { prisma } from "@/lib/db";
import { fetchWazuhAlerts } from "@/lib/wazuh-client";
import { processAndCorrelateWazuhHit } from "@/lib/correlator";

export interface SyncOptions {
  lookbackMinutes?: number;
  size?: number;
  ruleId?: string;
  useCheckpoint?: boolean;
}

let inFlight = false;

export async function runWazuhSync(opts: SyncOptions = {}) {
  if (inFlight) {
    return { skipped: true as const, reason: "Sync already in progress" as const };
  }
  inFlight = true;

  try {
    const syncState = await prisma.wazuhSyncState.upsert({
      where: { id: "default" },
      update: {},
      create: { id: "default", lastStatus: "idle" },
    });

    let sinceIso: string | undefined;
    if (opts.lookbackMinutes) {
      sinceIso = new Date(
        Date.now() - opts.lookbackMinutes * 60 * 1000
      ).toISOString();
    } else if (opts.useCheckpoint && syncState.lastAlertTimestamp) {
      // Overlap 5 seconds to avoid missing alerts at exact timestamp boundary
      sinceIso = new Date(
        syncState.lastAlertTimestamp.getTime() - 5000
      ).toISOString();
    } else {
      sinceIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    }

    try {
      const { hits, total, indexPattern } = await fetchWazuhAlerts({
        sinceIso,
        size: opts.size ?? 100,
        ruleId: opts.ruleId || undefined,
      });

      let newEvents = 0;
      let duplicateEvents = 0;
      let matchesFound = 0;
      let incidentsCreated = 0;
      let incidentsReused = 0;
      let newestTs: Date | null = syncState.lastAlertTimestamp;

      for (const hit of hits) {
        const res = await processAndCorrelateWazuhHit(hit);
        if (res.isNewEvent) newEvents += 1;
        else duplicateEvents += 1;
        matchesFound += res.matchesFound;
        incidentsCreated += res.incidentsCreated;
        incidentsReused += res.incidentsReused;

        const rawTs =
          (hit._source?.["@timestamp"] as string | undefined) ||
          (hit._source?.["timestamp"] as string | undefined);
        if (rawTs) {
          const d = new Date(rawTs);
          if (!Number.isNaN(d.getTime()) && (!newestTs || d > newestTs)) {
            newestTs = d;
          }
        }
      }

      const totalStored = await prisma.wazuhEvent.count();
      const updatedState = await prisma.wazuhSyncState.update({
        where: { id: "default" },
        data: {
          lastSyncedAt: new Date(),
          lastAlertTimestamp: newestTs,
          lastStatus: "ok",
          lastError: null,
          totalEventsSynced: totalStored,
        },
      });

      return {
        skipped: false as const,
        indexPattern,
        sinceIso,
        fetchedCount: hits.length,
        totalInWindow: total,
        newEvents,
        duplicateEvents,
        matchesFound,
        incidentsCreated,
        incidentsReused,
        syncState: updatedState,
      };
    } catch (err) {
      const safeMessage =
        err instanceof Error ? err.message : "Wazuh Indexer sync failed.";

      // Never advance lastAlertTimestamp on failure
      await prisma.wazuhSyncState.update({
        where: { id: "default" },
        data: {
          lastStatus: "error",
          lastError: safeMessage,
        },
      });

      throw new Error(safeMessage);
    }
  } finally {
    inFlight = false;
  }
}
