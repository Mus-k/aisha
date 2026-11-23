import fs from "node:fs";
import { NextResponse } from "next/server";
import { getImageMimeType, resolveSafeImagePath } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ segments: string[] }> }
) {
  const { segments } = await context.params;
  const decodedSegments = segments.map((segment) => decodeURIComponent(segment));
  const filePath = resolveSafeImagePath(decodedSegments);

  if (!filePath) {
    return NextResponse.json({ error: "Image not found" }, { status: 404 });
  }

  const buffer = fs.readFileSync(filePath);
  const filename = decodedSegments[decodedSegments.length - 1];
  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": getImageMimeType(filename),
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
