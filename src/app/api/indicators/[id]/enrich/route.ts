import { NextRequest, NextResponse } from "next/server";
import { runEnrichmentForIndicator } from "@/lib/enrichment";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const results = await runEnrichmentForIndicator(id);
    return NextResponse.json({
      indicatorId: id,
      results,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Enrichment failed";
    const status = msg.includes("not found") ? 404 : 500;
    return NextResponse.json(
      { code: "ENRICHMENT_ERROR", message: msg },
      { status }
    );
  }
}
