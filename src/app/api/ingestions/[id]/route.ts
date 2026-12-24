import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const run = await prisma.ingestionRun.findUnique({
      where: { id },
      include: {
        items: {
          orderBy: { rowNumber: "asc" },
          include: {
            indicator: {
              select: { id: true, type: true, value: true, status: true },
            },
          },
        },
      },
    });

    if (!run) {
      return NextResponse.json(
        { code: "NOT_FOUND", message: "Ingestion run not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(run);
  } catch (err) {
    return NextResponse.json(
      {
        code: "INGESTION_DETAIL_ERROR",
        message: err instanceof Error ? err.message : "Failed to load run detail",
      },
      { status: 500 }
    );
  }
}
