import crypto from "node:crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE_NAME = "aicha_admin_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

function getAdminConfig() {
  const username = process.env.ADMIN_USERNAME?.trim() || "admin";
  // No fallback password: if ADMIN_PASSWORD is not set, admin login is disabled.
  const password = process.env.ADMIN_PASSWORD || "";
  const secret =
    process.env.ADMIN_SESSION_SECRET?.trim() ||
    (password
      ? crypto
          .createHash("sha256")
          .update(`${username}:${password}:aicha-shop`)
          .digest("hex")
      : "");

  return { username, password, secret };
}

function safeEqualText(a: string, b: string): boolean {
  const digestA = crypto.createHash("sha256").update(a).digest();
  const digestB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

export function verifyAdminCredentials(
  username: string,
  password: string
): boolean {
  const cfg = getAdminConfig();
  if (!cfg.password) return false;
  return (
    safeEqualText(username.trim().toLowerCase(), cfg.username.toLowerCase()) &&
    safeEqualText(password, cfg.password)
  );
}

export function createSessionToken(): string {
  const cfg = getAdminConfig();
  const payload = Buffer.from(
    JSON.stringify({
      u: cfg.username,
      exp: Date.now() + SESSION_TTL_MS,
    }),
    "utf-8"
  ).toString("base64url");

  const sig = crypto
    .createHmac("sha256", cfg.secret)
    .update(payload)
    .digest("hex");

  return `${payload}.${sig}`;
}

export function verifySessionToken(
  token: string | undefined | null
): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;

  const [payload, providedSig] = parts;
  if (!payload || !providedSig) return false;

  const cfg = getAdminConfig();
  if (!cfg.password || !cfg.secret) return false;
  const expectedSig = crypto
    .createHmac("sha256", cfg.secret)
    .update(payload)
    .digest("hex");

  if (!safeEqualText(providedSig, expectedSig)) return false;

  try {
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf-8")
    ) as { u?: string; exp?: number };
    if (typeof parsed.u !== "string" || typeof parsed.exp !== "number") {
      return false;
    }
    return safeEqualText(parsed.u, cfg.username) && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}
