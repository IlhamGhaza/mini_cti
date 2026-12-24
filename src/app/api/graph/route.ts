import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";

const createRelSchema = z.object({
  indicatorId: z.string().uuid(),
  entityType: z.enum(["malware", "threat_actor", "campaign", "tool", "infrastructure"]),
  entityName: z.string().min(1).max(120),
  entityDescription: z.string().max(1000).optional(),
  relationshipType: z.enum([
    "indicates",
    "attributed_to",
    "part_of",
    "communicates_with",
    "drops",
  ]),
  sourceName: z.string().min(1).max(120),
  evidence: z.string().min(5).max(2000),
  confidence: z.coerce.number().int().min(0).max(100).default(70),
  isDemo: z.boolean().default(false),
});

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const entityType = searchParams.get("entityType")?.trim();

    const relationships = await prisma.relationship.findMany({
      where:
        entityType && entityType !== "all"
          ? { entity: { entityType } }
          : undefined,
      include: {
        indicator: {
          include: { source: true },
        },
        entity: true,
        source: true,
      },
      orderBy: { createdAt: "desc" },
    });

    const nodeMap = new Map<string, Record<string, unknown>>();

    for (const rel of relationships) {
      const indNodeId = `ioc:${rel.indicator.id}`;
      if (!nodeMap.has(indNodeId)) {
        nodeMap.set(indNodeId, {
          id: indNodeId,
          kind: "indicator",
          recordId: rel.indicator.id,
          label: rel.indicator.value,
          sublabel: rel.indicator.type.toUpperCase(),
          severity: rel.indicator.severity,
          confidence: rel.indicator.confidence,
          status: rel.indicator.status,
          sourceName: rel.indicator.source.name,
        });
      }

      const entNodeId = `ent:${rel.entity.id}`;
      if (!nodeMap.has(entNodeId)) {
        nodeMap.set(entNodeId, {
          id: entNodeId,
          kind: "entity",
          recordId: rel.entity.id,
          label: rel.entity.name,
          sublabel: rel.entity.entityType.replace("_", " ").toUpperCase(),
          entityType: rel.entity.entityType,
          description: rel.entity.description,
          isDemo: rel.entity.isDemo,
        });
      }
    }

    const edges = relationships.map((rel) => ({
      id: rel.id,
      source: `ioc:${rel.indicator.id}`,
      target: `ent:${rel.entity.id}`,
      label: rel.relationshipType.replace("_", " "),
      relationshipType: rel.relationshipType,
      sourceName: rel.source.name,
      evidence: rel.evidence,
      confidence: rel.confidence,
      isDemo: rel.isDemo,
      createdAt: rel.createdAt.toISOString(),
    }));

    return NextResponse.json({
      nodes: Array.from(nodeMap.values()),
      edges,
    });
  } catch (err) {
    return NextResponse.json(
      {
        code: "GRAPH_LOAD_ERROR",
        message: err instanceof Error ? err.message : "Failed to load graph",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = createRelSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          code: "VALIDATION_ERROR",
          message: "Relationship requires valid indicator, entity, source, and evidence.",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const indicator = await prisma.indicator.findUnique({
      where: { id: d.indicatorId },
    });
    if (!indicator) {
      return NextResponse.json(
        { code: "NOT_FOUND", message: "Indicator not found." },
        { status: 404 }
      );
    }

    const [source, entity] = await Promise.all([
      prisma.intelSource.upsert({
        where: { name: d.sourceName },
        update: {},
        create: { name: d.sourceName, kind: d.isDemo ? "demo" : "manual" },
      }),
      prisma.threatEntity.upsert({
        where: {
          entityType_name: {
            entityType: d.entityType,
            name: d.entityName,
          },
        },
        update: {},
        create: {
          entityType: d.entityType,
          name: d.entityName,
          description: d.entityDescription ?? null,
          isDemo: d.isDemo,
        },
      }),
    ]);

    const rel = await prisma.relationship.upsert({
      where: {
        indicatorId_entityId_relationshipType: {
          indicatorId: indicator.id,
          entityId: entity.id,
          relationshipType: d.relationshipType,
        },
      },
      update: {
        evidence: d.evidence,
        confidence: d.confidence,
        sourceId: source.id,
        isDemo: d.isDemo,
      },
      create: {
        indicatorId: indicator.id,
        entityId: entity.id,
        relationshipType: d.relationshipType,
        sourceId: source.id,
        evidence: d.evidence,
        confidence: d.confidence,
        isDemo: d.isDemo,
      },
      include: {
        indicator: true,
        entity: true,
        source: true,
      },
    });

    return NextResponse.json(rel, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        code: "RELATIONSHIP_CREATE_ERROR",
        message: err instanceof Error ? err.message : "Failed to create relationship",
      },
      { status: 500 }
    );
  }
}
