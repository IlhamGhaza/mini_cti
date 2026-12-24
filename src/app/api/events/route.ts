import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q")?.trim();
    const ruleId = searchParams.get("ruleId")?.trim();
    const matchedOnly = searchParams.get("matchedOnly") === "true";
    const page = Math.max(1, Number(searchParams.get("page") ?? 1));
    const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize") ?? 25)));

    const where: Record<string, unknown> = {};
    if (ruleId) where.ruleId = ruleId;
    if (matchedOnly) where.incidents = { some: {} };
    if (q) {
      where.OR = [
        { externalId: { contains: q, mode: "insensitive" } },
        { agentName: { contains: q, mode: "insensitive" } },
        { ruleDescription: { contains: q, mode: "insensitive" } },
        { ruleId: { contains: q } },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.wazuhEvent.findMany({
        where,
        include: {
          incidents: {
            select: {
              id: true,
              status: true,
              matchedField: true,
              matchedValue: true,
              severity: true,
              confidence: true,
              indicatorId: true,
            },
          },
        },
        orderBy: { eventTimestamp: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.wazuhEvent.count({ where }),
    ]);

    return NextResponse.json({
      items,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        code: "EVENTS_LIST_ERROR",
        message: err instanceof Error ? err.message : "Failed to load events",
      },
      { status: 500 }
    );
  }
}
