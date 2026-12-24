import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { checkWazuhHealth } from "@/lib/wazuh-client";
import { runWazuhSync } from "@/lib/wazuh-sync";

const syncBodySchema = z
  .object({
    lookbackMinutes: z.coerce.number().int().min(1).max(10080).optional(),
    size: z.coerce.number().int().min(1).max(500).optional(),
    ruleId: z.string().trim().optional(),
    useCheckpoint: z.boolean().optional(),
  })
  .optional();

export async function GET() {
  try {
    const [health, syncState, eventCount] = await Promise.all([
      checkWazuhHealth(),
      prisma.wazuhSyncState.findUnique({ where: { id: "default" } }),
      prisma.wazuhEvent.count(),
    ]);

    return NextResponse.json({
      health,
      syncState: syncState ?? {
        id: "default",
        lastSyncedAt: null,
        lastAlertTimestamp: null,
        lastStatus: "idle",
        lastError: null,
        totalEventsSynced: eventCount,
      },
      storedEvents: eventCount,
      autoSyncIntervalSec: Number(process.env.WAZUH_SYNC_INTERVAL_SEC ?? 30),
    });
  } catch (err) {
    return NextResponse.json(
      {
        code: "WAZUH_STATUS_ERROR",
        message: err instanceof Error ? err.message : "Failed to inspect Wazuh status",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  let bodyRaw: unknown = undefined;
  try {
    const text = await req.text();
    if (text.trim()) bodyRaw = JSON.parse(text);
  } catch {
    return NextResponse.json(
      { code: "INVALID_JSON", message: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const parsed = syncBodySchema.safeParse(bodyRaw);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: "Invalid sync options",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  try {
    const result = await runWazuhSync(parsed.data ?? {});
    return NextResponse.json(result);
  } catch (err) {
    const safeMessage =
      err instanceof Error ? err.message : "Wazuh Indexer sync failed.";
    const isUnconfigured = safeMessage.includes("not configured");
    return NextResponse.json(
      {
        code: isUnconfigured ? "WAZUH_NOT_CONFIGURED" : "WAZUH_SYNC_FAILED",
        message: safeMessage,
      },
      { status: isUnconfigured ? 503 : 502 }
    );
  }
}
