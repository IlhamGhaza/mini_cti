import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { INCIDENT_STATUSES } from "@/lib/ioc-normalizer";

const patchIncidentSchema = z.object({
  status: z.enum(INCIDENT_STATUSES).optional(),
  analystNotes: z.string().max(4000).optional(),
  dispositionReason: z.string().max(1000).optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const incident = await prisma.incident.findUnique({
      where: { id },
      include: {
        event: true,
        indicator: {
          include: {
            source: true,
            enrichmentResults: {
              orderBy: { queriedAt: "desc" },
              take: 5,
            },
            relationships: {
              include: { entity: true, source: true },
            },
          },
        },
        evidence: {
          orderBy: { createdAt: "asc" },
        },
      },
    });

    if (!incident) {
      return NextResponse.json(
        { code: "NOT_FOUND", message: "Incident not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(incident);
  } catch (err) {
    return NextResponse.json(
      {
        code: "INCIDENT_DETAIL_ERROR",
        message: err instanceof Error ? err.message : "Failed to load incident",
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
    const parsed = patchIncidentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          code: "VALIDATION_ERROR",
          message: "Invalid triage update payload",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const existing = await prisma.incident.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { code: "NOT_FOUND", message: "Incident not found" },
        { status: 404 }
      );
    }

    const d = parsed.data;
    if (
      (d.status === "false_positive" || d.status === "escalated") &&
      !(d.dispositionReason?.trim() || existing.dispositionReason?.trim())
    ) {
      return NextResponse.json(
        {
          code: "REASON_REQUIRED",
          message: `A documented disposition reason is required when marking an incident as '${d.status}'.`,
        },
        { status: 400 }
      );
    }

    const updated = await prisma.incident.update({
      where: { id },
      data: {
        ...(d.status !== undefined ? { status: d.status } : {}),
        ...(d.analystNotes !== undefined ? { analystNotes: d.analystNotes } : {}),
        ...(d.dispositionReason !== undefined
          ? { dispositionReason: d.dispositionReason }
          : {}),
      },
      include: {
        event: true,
        indicator: { include: { source: true } },
        evidence: { orderBy: { createdAt: "asc" } },
      },
    });

    // Record triage action in evidence audit trail
    if (d.status !== undefined || d.analystNotes !== undefined || d.dispositionReason !== undefined) {
      await prisma.incidentEvidence.create({
        data: {
          incidentId: id,
          evidenceType: "analyst_note",
          description: `SOC L1 triage updated status to '${updated.status}'.${d.dispositionReason ? ` Reason: ${d.dispositionReason}` : ""}`,
          evidenceData: {
            previousStatus: existing.status,
            newStatus: updated.status,
            dispositionReason: updated.dispositionReason,
            analystNotes: updated.analystNotes,
            updatedAt: new Date().toISOString(),
          },
        },
      });
    }

    const refreshed = await prisma.incident.findUnique({
      where: { id },
      include: {
        event: true,
        indicator: {
          include: {
            source: true,
            enrichmentResults: { orderBy: { queriedAt: "desc" }, take: 5 },
            relationships: { include: { entity: true, source: true } },
          },
        },
        evidence: { orderBy: { createdAt: "asc" } },
      },
    });

    return NextResponse.json(refreshed);
  } catch (err) {
    return NextResponse.json(
      {
        code: "INCIDENT_UPDATE_ERROR",
        message: err instanceof Error ? err.message : "Failed to update incident",
      },
      { status: 500 }
    );
  }
}
