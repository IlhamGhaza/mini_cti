import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { IOC_STATUSES, SEVERITIES } from "@/lib/ioc-normalizer";

const patchIocSchema = z.object({
  confidence: z.coerce.number().int().min(0).max(100).optional(),
  severity: z.enum(SEVERITIES).optional(),
  status: z.enum(IOC_STATUSES).optional(),
  lastSeen: z.string().datetime().optional(),
  tags: z.array(z.string().trim().min(1)).optional(),
  notes: z.string().max(2000).nullable().optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const indicator = await prisma.indicator.findUnique({
      where: { id },
      include: {
        source: true,
        enrichmentResults: {
          orderBy: { queriedAt: "desc" },
        },
        relationships: {
          include: {
            entity: true,
            source: true,
          },
          orderBy: { createdAt: "desc" },
        },
        incidents: {
          include: {
            event: {
              select: {
                id: true,
                externalId: true,
                eventTimestamp: true,
                agentName: true,
                ruleId: true,
                ruleLevel: true,
                ruleDescription: true,
              },
            },
          },
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!indicator) {
      return NextResponse.json(
        { code: "NOT_FOUND", message: "Indicator not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(indicator);
  } catch (err) {
    return NextResponse.json(
      {
        code: "INDICATOR_DETAIL_ERROR",
        message: err instanceof Error ? err.message : "Failed to load indicator",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchIocSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          code: "VALIDATION_ERROR",
          message: "Invalid update payload",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const existing = await prisma.indicator.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { code: "NOT_FOUND", message: "Indicator not found" },
        { status: 404 }
      );
    }

    const data = parsed.data;
    const updated = await prisma.indicator.update({
      where: { id },
      data: {
        ...(data.confidence !== undefined ? { confidence: data.confidence } : {}),
        ...(data.severity !== undefined ? { severity: data.severity } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.lastSeen !== undefined ? { lastSeen: new Date(data.lastSeen) } : {}),
        ...(data.tags !== undefined ? { tags: data.tags } : {}),
        ...(data.notes !== undefined ? { notes: data.notes } : {}),
      },
      include: { source: true },
    });

    return NextResponse.json(updated);
  } catch (err) {
    return NextResponse.json(
      {
        code: "INDICATOR_UPDATE_ERROR",
        message: err instanceof Error ? err.message : "Failed to update indicator",
      },
      { status: 500 }
    );
  }
}
