import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { processIngestion } from "@/lib/ingestion";

const ingestSchema = z.object({
  filename: z.string().min(1).max(200),
  format: z.enum(["json", "csv"]),
  content: z.string().min(1),
  defaultSourceName: z.string().max(120).optional(),
});

export async function GET() {
  try {
    const runs = await prisma.ingestionRun.findMany({
      orderBy: { startedAt: "desc" },
      take: 30,
      include: {
        _count: { select: { items: true } },
      },
    });
    return NextResponse.json({ items: runs });
  } catch (err) {
    return NextResponse.json(
      {
        code: "INGESTION_LIST_ERROR",
        message: err instanceof Error ? err.message : "Failed to load ingestions",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") ?? "";
    let filename = "upload";
    let format: "json" | "csv" = "json";
    let content = "";
    let defaultSourceName: string | undefined;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      if (!file || !(file instanceof File)) {
        return NextResponse.json(
          { code: "VALIDATION_ERROR", message: "Missing file in form data." },
          { status: 400 }
        );
      }
      filename = file.name;
      content = await file.text();
      const explicitFormat = formData.get("format");
      if (explicitFormat === "csv" || explicitFormat === "json") {
        format = explicitFormat;
      } else {
        format = filename.toLowerCase().endsWith(".csv") ? "csv" : "json";
      }
      const src = formData.get("defaultSourceName");
      if (typeof src === "string" && src.trim()) {
        defaultSourceName = src.trim();
      }
    } else {
      const body = await req.json();
      const parsed = ingestSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          {
            code: "VALIDATION_ERROR",
            message: "Invalid ingestion payload",
            details: parsed.error.flatten().fieldErrors,
          },
          { status: 400 }
        );
      }
      filename = parsed.data.filename;
      format = parsed.data.format;
      content = parsed.data.content;
      defaultSourceName = parsed.data.defaultSourceName;
    }

    const result = await processIngestion({
      filename,
      format,
      content,
      defaultSourceName,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        code: "INGESTION_ERROR",
        message: err instanceof Error ? err.message : "Failed to process ingestion",
      },
      { status: 400 }
    );
  }
}
