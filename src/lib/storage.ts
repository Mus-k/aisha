import fs from "node:fs";
import path from "node:path";

export const ROOT_DIR = process.cwd();
export const PUBLIC_DIR = path.join(ROOT_DIR, "public");
export const IMAGES_DIR = path.join(PUBLIC_DIR, "images");
export const DATA_DIR = path.join(ROOT_DIR, "data");
export const PRODUCTS_FILE = path.join(DATA_DIR, "products.json");
export const ORDERS_FILE = path.join(DATA_DIR, "orders.json");
export const DEFAULT_ORDER_ID = "turkey-order";

const IMAGE_MIME_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
};

const UPPERCASE_WORDS = new Set(["us", "lv", "rb", "lt1660", "t0607"]);

export interface ProductMetadata {
  name?: string;
  nameFr?: string;
  description?: string;
  category?: string;
  /** True for products added through the admin upload form. */
  uploaded?: boolean;
}

export interface ProductImage {
  relativePath: string;
  filename: string;
  url: string;
}

export interface ProductItem {
  id: string;
  category: string;
  categorySlug: string;
  filename: string;
  name: string;
  /** Optional French name entered by the admin for uploaded products. */
  nameFr?: string;
  description: string;
  imageUrl: string;
  /** True when the product was added through the admin upload form. */
  uploaded?: boolean;
  images: ProductImage[];
  isSample: boolean;
}

export interface OrderRecord {
  id: string;
  customerName: string;
  customerPhone: string;
  notes: string;
  quantities: Record<string, number>;
  createdAt: string;
  updatedAt: string | null;
  storageMode?: "mysql" | "local";
}

export type OrderData = OrderRecord;

export function ensureDirectories(): void {
  fs.mkdirSync(IMAGES_DIR, { recursive: true });
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export function isSupportedImage(filename: string): boolean {
  const ext = path.extname(filename).toLowerCase();
  return ext in IMAGE_MIME_TYPES;
}

export function getImageMimeType(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  return IMAGE_MIME_TYPES[ext] ?? "application/octet-stream";
}

function buildImageUrl(segments: string[]): string {
  return `/images/${segments.map((seg) => encodeURIComponent(seg)).join("/")}`;
}

/** URL served by the /api/images route (works for uploaded products too). */
export function buildApiImageUrl(productId: string): string {
  return `/api/images/${productId
    .split("/")
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join("/")}`;
}

export const CATEGORY_SLUGS = [
  "dress-shoes",
  "sandals-slides",
  "jeans",
  "pantolon",
  "shirts",
  "general",
] as const;

export function sortProducts(items: ProductItem[]): ProductItem[] {
  return items.sort((a, b) => {
    const catCmp = a.category.localeCompare(b.category);
    if (catCmp !== 0) return catCmp;
    return a.name.localeCompare(b.name, undefined, {
      numeric: true,
      sensitivity: "base",
    });
  });
}

export function resolveSafeImagePath(rawSegments: string[]): string | null {
  if (rawSegments.length === 0) return null;

  const cleanSegments: string[] = [];
  for (const segment of rawSegments) {
    const trimmed = segment.trim();
    if (
      !trimmed ||
      trimmed === "." ||
      trimmed === ".." ||
      trimmed.includes("/") ||
      trimmed.includes("\\")
    ) {
      return null;
    }
    cleanSegments.push(trimmed);
  }

  const filename = cleanSegments[cleanSegments.length - 1];
  if (!isSupportedImage(filename)) return null;

  const resolved = path.resolve(IMAGES_DIR, ...cleanSegments);
  const resolvedImagesRoot = path.resolve(IMAGES_DIR);
  if (!resolved.startsWith(resolvedImagesRoot + path.sep)) {
    return null;
  }
  if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
    return resolved;
  }
  return null;
}

export function formatProductName(rawName: string): string {
  const withoutExt = rawName.replace(/\.[^/.]+$/, "");
  const withoutSamplePrefix = withoutExt.replace(/^sample[-_]+/i, "");
  const words = withoutSamplePrefix
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => {
      const lower = word.toLowerCase();
      if (UPPERCASE_WORDS.has(lower)) return lower.toUpperCase();
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    });
  return words.length > 0 ? words.join(" ") : rawName;
}

export function formatCategoryLabel(slug: string): string {
  const map: Record<string, string> = {
    pantolon: "Pantolon (Trousers)",
    jeans: "Jeans",
    shirts: "Shirts",
    "dress-shoes": "Dress Shoes",
    "sandals-slides": "Sandals & Slides",
    general: "Other Products",
  };
  return map[slug] ?? formatProductName(slug);
}

export function sanitizeSegment(rawName: string): string {
  const cleaned = rawName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return cleaned || "general";
}

export function sanitizeImageFilename(rawName: string): string {
  const base = path.basename(rawName).trim();
  const ext = path.extname(base).toLowerCase();
  const stem = base.slice(0, base.length - ext.length);
  return `${sanitizeSegment(stem)}${ext}`;
}

export function sanitizeOrderId(raw: unknown, fallback = DEFAULT_ORDER_ID): string {
  if (typeof raw !== "string") return fallback;
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64);
  return cleaned || fallback;
}

export function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, "utf-8");
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJsonFile<T>(filePath: string, data: T): void {
  ensureDirectories();
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
}

export function readProductMetadataMap(): Record<string, ProductMetadata> {
  return readJsonFile<Record<string, ProductMetadata>>(PRODUCTS_FILE, {});
}

export function writeProductMetadataMap(
  map: Record<string, ProductMetadata>
): void {
  writeJsonFile(PRODUCTS_FILE, map);
}

function walkCategoryImages(
  dir: string,
  segments: string[],
  categorySlug: string,
  metadataMap: Record<string, ProductMetadata>,
  items: ProductItem[]
): void {
  if (!fs.existsSync(dir)) return;
  const entries = fs
    .readdirSync(dir, { withFileTypes: true })
    .sort((a, b) =>
      a.name.localeCompare(b.name, undefined, {
        numeric: true,
        sensitivity: "base",
      })
    );

  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const nextSlug = segments.length === 0 ? entry.name : categorySlug;
      walkCategoryImages(
        fullPath,
        [...segments, entry.name],
        nextSlug,
        metadataMap,
        items
      );
    } else if (entry.isFile() && isSupportedImage(entry.name)) {
      const relSegments = [...segments, entry.name];
      const id = relSegments.join("/");
      const meta = metadataMap[id] ?? metadataMap[entry.name];
      const imageUrl = meta?.uploaded
        ? buildApiImageUrl(id)
        : buildImageUrl(relSegments);

      items.push({
        id,
        category: meta?.category?.trim() || formatCategoryLabel(categorySlug),
        categorySlug,
        filename: entry.name,
        name: meta?.name?.trim() || formatProductName(entry.name),
        nameFr: meta?.nameFr?.trim() || undefined,
        uploaded: meta?.uploaded ? true : undefined,
        description: meta?.description?.trim() || "",
        imageUrl,
        images: [
          {
            relativePath: id,
            filename: entry.name,
            url: imageUrl,
          },
        ],
        isSample: entry.name.startsWith("sample-"),
      });
    }
  }
}

export function listProducts(): ProductItem[] {
  // Read-only: must not create folders here, because hosted platforms such
  // as Vercel have a read-only filesystem and would crash the page.
  const metadataMap = readProductMetadataMap();
  const discovered: ProductItem[] = [];

  walkCategoryImages(IMAGES_DIR, [], "general", metadataMap, discovered);

  const realProducts = discovered.filter((item) => !item.isSample);
  const activeProducts = realProducts.length > 0 ? realProducts : discovered;

  return sortProducts(activeProducts);
}

function cleanQuantitiesRecord(raw: unknown): Record<string, number> {
  const clean: Record<string, number> = {};
  if (!raw || typeof raw !== "object") return clean;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const parsedQty = parseStrictQuantity(value);
    if (parsedQty !== null && parsedQty > 0) {
      clean[key] = parsedQty;
    }
  }
  return clean;
}

export function createEmptyOrder(
  orderId: string,
  storageMode: "mysql" | "local" = "local"
): OrderRecord {
  return {
    id: orderId,
    customerName: "",
    customerPhone: "",
    notes: "",
    quantities: {},
    createdAt: new Date().toISOString(),
    updatedAt: null,
    storageMode,
  };
}

function normalizeLocalOrderRecord(
  id: string,
  raw: Partial<OrderRecord>
): OrderRecord {
  return {
    id,
    customerName:
      typeof raw.customerName === "string" ? raw.customerName : "",
    customerPhone:
      typeof raw.customerPhone === "string" ? raw.customerPhone : "",
    notes: typeof raw.notes === "string" ? raw.notes : "",
    quantities: cleanQuantitiesRecord(raw.quantities),
    createdAt:
      typeof raw.createdAt === "string"
        ? raw.createdAt
        : typeof raw.updatedAt === "string"
        ? raw.updatedAt
        : new Date().toISOString(),
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : null,
    storageMode: "local",
  };
}

function readLocalOrdersMap(): Record<string, OrderRecord> {
  const parsed = readJsonFile<Record<string, unknown>>(ORDERS_FILE, {});
  const result: Record<string, OrderRecord> = {};

  if (parsed.orders && typeof parsed.orders === "object") {
    for (const [rawId, rawOrder] of Object.entries(
      parsed.orders as Record<string, unknown>
    )) {
      if (rawOrder && typeof rawOrder === "object") {
        const safeId = sanitizeOrderId(rawId);
        result[safeId] = normalizeLocalOrderRecord(
          safeId,
          rawOrder as Partial<OrderRecord>
        );
      }
    }
    return result;
  }

  // Migrate legacy single-order JSON if present
  if (parsed.quantities && typeof parsed.quantities === "object") {
    const legacy = normalizeLocalOrderRecord(
      DEFAULT_ORDER_ID,
      parsed as Partial<OrderRecord>
    );
    if (
      Object.keys(legacy.quantities).length > 0 ||
      legacy.customerName ||
      legacy.notes
    ) {
      result[DEFAULT_ORDER_ID] = legacy;
    }
  }

  return result;
}

function writeLocalOrdersMap(orders: Record<string, OrderRecord>): void {
  const cleanOrders: Record<string, Omit<OrderRecord, "storageMode">> = {};
  for (const [id, order] of Object.entries(orders)) {
    cleanOrders[id] = {
      id: order.id,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      notes: order.notes,
      quantities: order.quantities,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
    };
  }
  writeJsonFile(ORDERS_FILE, { orders: cleanOrders });
}

export function readLocalOrderById(orderId: string): OrderRecord {
  const safeId = sanitizeOrderId(orderId);
  const map = readLocalOrdersMap();
  return map[safeId] ?? createEmptyOrder(safeId, "local");
}

export function writeLocalOrder(order: OrderRecord): OrderRecord {
  const safeId = sanitizeOrderId(order.id);
  const map = readLocalOrdersMap();
  const saved: OrderRecord = {
    ...order,
    id: safeId,
    quantities: cleanQuantitiesRecord(order.quantities),
    storageMode: "local",
  };
  map[safeId] = saved;
  writeLocalOrdersMap(map);
  return saved;
}

export function listLocalOrders(): OrderRecord[] {
  const map = readLocalOrdersMap();
  return Object.values(map)
    .filter(
      (order) =>
        Object.keys(order.quantities).length > 0 ||
        Boolean(order.customerName.trim()) ||
        Boolean(order.customerPhone.trim())
    )
    .sort((a, b) => {
      const timeA = Date.parse(a.updatedAt ?? a.createdAt) || 0;
      const timeB = Date.parse(b.updatedAt ?? b.createdAt) || 0;
      return timeB - timeA;
    });
}

export function deleteLocalOrderById(orderId: string): void {
  const safeId = sanitizeOrderId(orderId);
  const map = readLocalOrdersMap();
  if (safeId in map) {
    delete map[safeId];
    writeLocalOrdersMap(map);
  }
}

/**
 * Accepts only non-negative whole integers (digits-only strings or integer numbers).
 */
export function parseStrictQuantity(value: unknown): number | null {
  if (typeof value === "number") {
    if (!Number.isInteger(value) || value < 0 || value > 1_000_000) return null;
    return value;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") return 0;
    if (!/^\d+$/.test(trimmed)) return null;
    const num = Number.parseInt(trimmed, 10);
    if (!Number.isSafeInteger(num) || num < 0 || num > 1_000_000) return null;
    return num;
  }
  return null;
}
