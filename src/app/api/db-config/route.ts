import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { isMysqlConfigured, testAndSaveMysqlConfig } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({
    configured: isMysqlConfigured(),
    host: process.env.MYSQL_HOST || "",
    port: Number(process.env.MYSQL_PORT || 3306),
    database: process.env.MYSQL_DATABASE || "",
    user: process.env.MYSQL_USER || "",
    hasPassword: Boolean(process.env.MYSQL_PASSWORD),
    isVercel: Boolean(process.env.VERCEL),
  });
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (process.env.VERCEL) {
    return NextResponse.json(
      {
        error:
          "On Vercel, set MYSQL_HOST, MYSQL_PORT, MYSQL_DATABASE, MYSQL_USER, and MYSQL_PASSWORD in Project Settings → Environment Variables.",
      },
      { status: 400 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const payload = body as {
    host?: string;
    port?: number | string;
    database?: string;
    user?: string;
    password?: string;
  };

  const host = (payload.host ?? "").trim();
  const database = (payload.database ?? "").trim();
  const user = (payload.user ?? "").trim();
  const password = payload.password || process.env.MYSQL_PASSWORD || "";
  const port = Number(payload.port || 3306);

  if (!host || !database || !user || !password) {
    return NextResponse.json(
      {
        error:
          "Please fill in Remote MySQL Host, Database Name, Username, and Password.",
      },
      { status: 400 }
    );
  }

  try {
    await testAndSaveMysqlConfig({ host, port, database, user, password });
    return NextResponse.json({ connected: true, storageMode: "mysql" });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not connect to Hostinger MySQL";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
