import { NextResponse } from "next/server";
import { getProductImage } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ segments: string[] }> }
) {
  const { segments } = await context.params;
  const productId = segments
    .map((segment) => decodeURIComponent(segment))
    .join("/");

  try {
    const image = await getProductImage(productId);
    if (!image) {
      return NextResponse.json({ error: "Image not found" }, { status: 404 });
    }
    return new NextResponse(new Uint8Array(image.bytes), {
      status: 200,
      headers: {
        "Content-Type": image.mime,
        // Uploaded files get a unique name, so the image never changes.
        "Cache-Control": "public, max-age=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("Image load failed:", err);
    return NextResponse.json({ error: "Image not available" }, { status: 500 });
  }
}
