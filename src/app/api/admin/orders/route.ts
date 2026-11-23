import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import {
  deleteOrderById,
  getAllProducts,
  isMysqlConfigured,
  listAllOrders,
} from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const [orders, products] = await Promise.all([
      listAllOrders(),
      getAllProducts(),
    ]);
    return NextResponse.json({
      orders,
      products,
      storageMode: isMysqlConfigured() ? "mysql" : "local",
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not load orders";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const id = url.searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "Missing order id" }, { status: 400 });
  }

  try {
    await deleteOrderById(id);
    const orders = await listAllOrders();
    return NextResponse.json({ deleted: id, orders });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not delete order";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
