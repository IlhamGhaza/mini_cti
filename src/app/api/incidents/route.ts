import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status")?.trim();
    const severity = searchParams.get("severity")?.trim();
    const page = Math.max(1, Number(searchParams.get("page") ?? 1));
    const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize") ?? 25)));

    const where: Record<string, unknown> = {};
    if (status && status !== "all") where.status = status;
    if (severity && severity !== "all") where.severity = severity;

    const [items, total] = await Promise.all([
      prisma.incident.findMany({
        where,
        include: {
          event: {
            select: {
              id: true,
              externalId: true,
              indexName: true,
              eventTimestamp: true,
              agentId: true,
              agentName: true,
              ruleId: true,
              ruleLevel: true,
              ruleDescription: true,
            },
          },
          indicator: {
            include: { source: true },
          },
          _count: {
            select: { evidence: true },
          },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.incident.count({ where }),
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
        code: "INCIDENTS_LIST_ERROR",
        message: err instanceof Error ? err.message : "Failed to load incidents",
      },
      { status: 500 }
    );
  }
}
