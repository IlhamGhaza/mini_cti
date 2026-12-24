import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { checkWazuhHealth } from "@/lib/wazuh-client";

export async function GET() {
  try {
    const [
      activeIndicators,
      totalIndicators,
      ingestionRunsCount,
      wazuhEventsCount,
      totalIncidents,
      openIncidents,
      relationshipsCount,
      recentIncidents,
      recentIngestions,
      syncState,
      wazuhHealth,
    ] = await Promise.all([
      prisma.indicator.count({ where: { status: "active" } }),
      prisma.indicator.count(),
      prisma.ingestionRun.count(),
      prisma.wazuhEvent.count(),
      prisma.incident.count(),
      prisma.incident.count({
        where: { status: { in: ["new", "under_review", "escalated"] } },
      }),
      prisma.relationship.count(),
      prisma.incident.findMany({
        take: 6,
        orderBy: { createdAt: "desc" },
        include: {
          event: {
            select: {
              externalId: true,
              eventTimestamp: true,
              agentName: true,
              ruleId: true,
              ruleLevel: true,
              ruleDescription: true,
            },
          },
          indicator: {
            include: { source: true },
          },
        },
      }),
      prisma.ingestionRun.findMany({
        take: 5,
        orderBy: { startedAt: "desc" },
      }),
      prisma.wazuhSyncState.findUnique({ where: { id: "default" } }),
      checkWazuhHealth(),
    ]);

    return NextResponse.json({
      counts: {
        activeIndicators,
        totalIndicators,
        ingestionRunsCount,
        wazuhEventsCount,
        totalIncidents,
        openIncidents,
        relationshipsCount,
      },
      recentIncidents,
      recentIngestions,
      syncState,
      wazuhHealth,
    });
  } catch (err) {
    return NextResponse.json(
      {
        code: "DASHBOARD_ERROR",
        message: err instanceof Error ? err.message : "Failed to load dashboard",
      },
      { status: 500 }
    );
  }
}
