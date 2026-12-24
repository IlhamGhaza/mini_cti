import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

/**
 * Exports all ACTIVE indicators in Wazuh CDB List format (key:value).
 * Keys containing colons (e.g. URLs, IPv6) are double-quoted per Wazuh CDB spec.
 */
function formatCdbKey(value: string): string {
  if (value.includes(":") || value.includes('"')) {
    return `"${value.replace(/"/g, '\\"')}"`;
  }
  return value;
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type")?.trim();

    const where: Record<string, unknown> = { status: "active" };
    if (type && type !== "all") {
      where.type = type;
    }

    const indicators = await prisma.indicator.findMany({
      where,
      include: { source: true },
      orderBy: [{ type: "asc" }, { valueNormalized: "asc" }],
    });

    const lines = indicators.map((ioc) => {
      const key = formatCdbKey(ioc.valueNormalized);
      const val = `${ioc.type}|${ioc.severity}|conf=${ioc.confidence}|${ioc.source.name.replace(/[\r\n:]/g, "_")}`;
      return `${key}:${val}`;
    });

    const body = lines.join("\n") + (lines.length > 0 ? "\n" : "");
    const suffix = type && type !== "all" ? `-${type}` : "";

    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="mini-cti-iocs${suffix}.cdb"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        code: "CDB_EXPORT_ERROR",
        message:
          err instanceof Error ? err.message : "Failed to export Wazuh CDB list",
      },
      { status: 500 }
    );
  }
}
