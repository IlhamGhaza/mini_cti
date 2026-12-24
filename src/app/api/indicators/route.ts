import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  IOC_STATUSES,
  SEVERITIES,
  normalizeIoc,
} from "@/lib/ioc-normalizer";

const createIocSchema = z.object({
  type: z.string().min(1),
  value: z.string().min(1),
  sourceName: z.string().min(1).max(120).default("Manual Analyst Entry"),
  sourceKind: z.string().max(40).default("manual"),
  confidence: z.coerce.number().int().min(0).max(100).default(70),
  severity: z.enum(SEVERITIES).default("medium"),
  status: z.enum(IOC_STATUSES).default("active"),
  firstSeen: z.string().datetime().optional(),
  lastSeen: z.string().datetime().optional(),
  tags: z.array(z.string().trim().min(1)).optional().default([]),
  notes: z.string().max(2000).optional().nullable(),
});

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q")?.trim();
    const type = searchParams.get("type")?.trim();
    const severity = searchParams.get("severity")?.trim();
    const status = searchParams.get("status")?.trim();
    const page = Math.max(1, Number(searchParams.get("page") ?? 1));
    const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize") ?? 25)));

    const where: Record<string, unknown> = {};
    if (type && type !== "all") where.type = type;
    if (severity && severity !== "all") where.severity = severity;
    if (status && status !== "all") where.status = status;
    if (q) {
      where.OR = [
        { value: { contains: q, mode: "insensitive" } },
        { valueNormalized: { contains: q.toLowerCase() } },
        { notes: { contains: q, mode: "insensitive" } },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.indicator.findMany({
        where,
        include: {
          source: true,
          _count: {
            select: {
              enrichmentResults: true,
              relationships: true,
              incidents: true,
            },
          },
        },
        orderBy: { updatedAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.indicator.count({ where }),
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
        code: "INDICATORS_LIST_ERROR",
        message: err instanceof Error ? err.message : "Failed to load indicators",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = createIocSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          code: "VALIDATION_ERROR",
          message: "Invalid IOC payload",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const norm = normalizeIoc(data.type, data.value);
    if (!norm.ok) {
      return NextResponse.json(
        { code: "INVALID_IOC_VALUE", message: norm.error },
        { status: 400 }
      );
    }

    const existing = await prisma.indicator.findUnique({
      where: {
        type_valueNormalized: {
          type: norm.type,
          valueNormalized: norm.normalized,
        },
      },
      include: { source: true },
    });

    if (existing) {
      return NextResponse.json(
        {
          code: "DUPLICATE_IOC",
          message: `Indicator ${norm.type} '${norm.normalized}' already exists.`,
          existingId: existing.id,
        },
        { status: 409 }
      );
    }

    const source = await prisma.intelSource.upsert({
      where: { name: data.sourceName },
      update: {},
      create: {
        name: data.sourceName,
        kind: data.sourceKind,
      },
    });

    const now = new Date();
    const firstSeen = data.firstSeen ? new Date(data.firstSeen) : now;
    const lastSeen = data.lastSeen ? new Date(data.lastSeen) : firstSeen;

    const created = await prisma.indicator.create({
      data: {
        type: norm.type,
        value: norm.display,
        valueNormalized: norm.normalized,
        sourceId: source.id,
        confidence: data.confidence,
        severity: data.severity,
        status: data.status,
        firstSeen,
        lastSeen,
        tags: data.tags,
        notes: data.notes ?? null,
      },
      include: { source: true },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        code: "INDICATOR_CREATE_ERROR",
        message: err instanceof Error ? err.message : "Failed to create indicator",
      },
      { status: 500 }
    );
  }
}
