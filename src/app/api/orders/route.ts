import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getAllProducts, writeOrder } from "@/lib/db";
import { parseStrictQuantity } from "@/lib/storage";

export const dynamic = "force-dynamic";

function generateOrderId(now: Date): string {
  const stamp = now
    .toISOString()
    .replace(/[-:]/g, "")
    .replace("T", "-")
    .slice(0, 15); // YYYYMMDD-HHMMSS
  return `order-${stamp}-${crypto.randomBytes(3).toString("hex")}`;
}

/**
 * Customer submits a complete order. Every submission creates a NEW order
 * record, so earlier submissions are never overwritten.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid order payload" }, { status: 400 });
  }

  const payload = body as {
    quantities?: unknown;
    customerName?: unknown;
    customerPhone?: unknown;
    notes?: unknown;
  };

  if (!payload.quantities || typeof payload.quantities !== "object") {
    return NextResponse.json(
      { error: "Please enter at least one quantity." },
      { status: 400 }
    );
  }

  const knownProductIds = new Set((await getAllProducts()).map((p) => p.id));
  const quantities: Record<string, number> = {};

  for (const [productId, rawQty] of Object.entries(
    payload.quantities as Record<string, unknown>
  )) {
    if (!knownProductIds.has(productId)) continue;
    const qty = parseStrictQuantity(rawQty);
    if (qty === null) {
      return NextResponse.json(
        { error: "Quantities must be whole numbers." },
        { status: 400 }
      );
    }
    if (qty > 0) quantities[productId] = qty;
  }

  if (Object.keys(quantities).length === 0) {
    return NextResponse.json(
      { error: "Please enter at least one quantity." },
      { status: 400 }
    );
  }

  const now = new Date();
  try {
    const saved = await writeOrder({
      id: generateOrderId(now),
      customerName:
        typeof payload.customerName === "string"
          ? payload.customerName.trim().slice(0, 120)
          : "",
      customerPhone:
        typeof payload.customerPhone === "string"
          ? payload.customerPhone.trim().slice(0, 64)
          : "",
      notes:
        typeof payload.notes === "string"
          ? payload.notes.trim().slice(0, 1000)
          : "",
      quantities,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    });

    return NextResponse.json({
      order: {
        id: saved.id,
        createdAt: saved.createdAt,
        totalPieces: Object.values(quantities).reduce((s, q) => s + q, 0),
        productCount: Object.keys(quantities).length,
      },
    });
  } catch (err) {
    console.error("Order submit failed:", err);
    return NextResponse.json(
      { error: "Could not send the order. Please try again." },
      { status: 500 }
    );
  }
}
