import fs from "node:fs";
import path from "node:path";
import mysql, { type Pool, type RowDataPacket } from "mysql2/promise";
import crypto from "node:crypto";
import {
  DEFAULT_ORDER_ID,
  IMAGES_DIR,
  ROOT_DIR,
  buildApiImageUrl,
  formatCategoryLabel,
  getImageMimeType,
  readProductMetadataMap,
  resolveSafeImagePath,
  sanitizeSegment,
  sortProducts,
  writeProductMetadataMap,
  type ProductItem,
  createEmptyOrder,
  deleteLocalOrderById,
  listLocalOrders,
  listProducts,
  readLocalOrderById,
  sanitizeOrderId,
  writeLocalOrder,
  type OrderRecord,
} from "./storage";

declare global {
  var __aichaMysqlPool: Pool | undefined;
  var __aichaSchemaReady: Promise<void> | undefined;
}

export interface MysqlConfigInput {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
}

export function isMysqlConfigured(): boolean {
  return Boolean(
    process.env.MYSQL_HOST?.trim() &&
      process.env.MYSQL_DATABASE?.trim() &&
      process.env.MYSQL_USER?.trim() &&
      process.env.MYSQL_PASSWORD !== undefined &&
      process.env.MYSQL_PASSWORD !== ""
  );
}

function createPoolFromConfig(cfg: MysqlConfigInput): Pool {
  return mysql.createPool({
    host: cfg.host.trim(),
    port: cfg.port || 3306,
    user: cfg.user.trim(),
    password: cfg.password,
    database: cfg.database.trim(),
    waitForConnections: true,
    connectionLimit: 5,
    connectTimeout: 10000,
  });
}

function getMysqlPool(): Pool {
  if (!globalThis.__aichaMysqlPool) {
    globalThis.__aichaMysqlPool = createPoolFromConfig({
      host: process.env.MYSQL_HOST!.trim(),
      port: Number(process.env.MYSQL_PORT || 3306),
      user: process.env.MYSQL_USER!.trim(),
      password: process.env.MYSQL_PASSWORD!,
      database: process.env.MYSQL_DATABASE!.trim(),
    });
  }
  return globalThis.__aichaMysqlPool;
}

async function addColumnIfMissing(
  pool: Pool,
  table: string,
  column: string,
  definition: string
): Promise<void> {
  try {
    await pool.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  } catch (err) {
    const code = (err as { errno?: number; code?: string })?.errno;
    if (code !== 1060) throw err;
  }
}

async function ensureSchema(pool: Pool): Promise<void> {
  if (!globalThis.__aichaSchemaReady) {
    globalThis.__aichaSchemaReady = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS aicha_orders (
          id VARCHAR(64) NOT NULL PRIMARY KEY,
          customer_name VARCHAR(255) NOT NULL DEFAULT '',
          customer_phone VARCHAR(64) NOT NULL DEFAULT '',
          notes TEXT NOT NULL,
          created_at DATETIME NULL,
          updated_at DATETIME NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);

      await addColumnIfMissing(
        pool,
        "aicha_orders",
        "customer_phone",
        "VARCHAR(64) NOT NULL DEFAULT ''"
      );
      await addColumnIfMissing(
        pool,
        "aicha_orders",
        "created_at",
        "DATETIME NULL"
      );

      await pool.query(`
        CREATE TABLE IF NOT EXISTS aicha_order_items (
          order_id VARCHAR(64) NOT NULL,
          product_id VARCHAR(255) NOT NULL,
          product_name VARCHAR(255) NOT NULL DEFAULT '',
          category VARCHAR(120) NOT NULL DEFAULT '',
          quantity INT NOT NULL DEFAULT 0,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (order_id, product_id),
          CONSTRAINT fk_aicha_order
            FOREIGN KEY (order_id) REFERENCES aicha_orders(id)
            ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS aicha_products (
          id VARCHAR(255) NOT NULL PRIMARY KEY,
          name VARCHAR(255) NOT NULL DEFAULT '',
          name_fr VARCHAR(255) NOT NULL DEFAULT '',
          category_slug VARCHAR(120) NOT NULL DEFAULT 'general',
          mime VARCHAR(64) NOT NULL DEFAULT 'image/jpeg',
          image MEDIUMBLOB NOT NULL,
          created_at DATETIME NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);
    })().catch((err) => {
      globalThis.__aichaSchemaReady = undefined;
      throw err;
    });
  }
  await globalThis.__aichaSchemaReady;
}

export async function testAndSaveMysqlConfig(
  cfg: MysqlConfigInput
): Promise<void> {
  const testPool = createPoolFromConfig(cfg);
  try {
    await testPool.query("SELECT 1");
    globalThis.__aichaSchemaReady = undefined;
    await ensureSchema(testPool);
  } catch (err) {
    await testPool.end().catch(() => {});
    throw err;
  }

  if (globalThis.__aichaMysqlPool) {
    await globalThis.__aichaMysqlPool.end().catch(() => {});
  }
  globalThis.__aichaMysqlPool = testPool;

  process.env.MYSQL_HOST = cfg.host.trim();
  process.env.MYSQL_PORT = String(cfg.port || 3306);
  process.env.MYSQL_DATABASE = cfg.database.trim();
  process.env.MYSQL_USER = cfg.user.trim();
  process.env.MYSQL_PASSWORD = cfg.password;

  const envPath = path.join(ROOT_DIR, ".env.local");
  const existingLines = fs.existsSync(envPath)
    ? fs.readFileSync(envPath, "utf-8").split(/\r?\n/)
    : [];

  const updates = new Map<string, string>([
    ["MYSQL_HOST", `MYSQL_HOST=${JSON.stringify(cfg.host.trim())}`],
    ["MYSQL_PORT", `MYSQL_PORT=${cfg.port || 3306}`],
    ["MYSQL_DATABASE", `MYSQL_DATABASE=${JSON.stringify(cfg.database.trim())}`],
    ["MYSQL_USER", `MYSQL_USER=${JSON.stringify(cfg.user.trim())}`],
    ["MYSQL_PASSWORD", `MYSQL_PASSWORD=${JSON.stringify(cfg.password)}`],
  ]);

  const merged: string[] = [];
  for (const line of existingLines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const eqIdx = trimmed.indexOf("=");
    const key = eqIdx > 0 ? trimmed.slice(0, eqIdx).trim() : "";
    if (key && updates.has(key)) {
      merged.push(updates.get(key)!);
      updates.delete(key);
    } else {
      merged.push(line);
    }
  }
  for (const remaining of updates.values()) {
    merged.push(remaining);
  }

  fs.writeFileSync(envPath, merged.join("\n") + "\n", "utf-8");
}

interface OrderRow extends RowDataPacket {
  id: string;
  customer_name: string;
  customer_phone: string;
  notes: string;
  created_at: Date | string | null;
  updated_at: Date | string | null;
}

interface OrderItemRow extends RowDataPacket {
  order_id: string;
  product_id: string;
  quantity: number;
}

export async function readOrderById(
  orderId = DEFAULT_ORDER_ID
): Promise<OrderRecord> {
  const safeId = sanitizeOrderId(orderId);
  if (!isMysqlConfigured()) {
    return readLocalOrderById(safeId);
  }

  const pool = getMysqlPool();
  await ensureSchema(pool);

  const [orderRows] = await pool.query<OrderRow[]>(
    `SELECT id, customer_name, customer_phone, notes, created_at, updated_at
     FROM aicha_orders WHERE id = ? LIMIT 1`,
    [safeId]
  );

  if (!orderRows[0]) {
    return createEmptyOrder(safeId, "mysql");
  }

  const [itemRows] = await pool.query<OrderItemRow[]>(
    `SELECT order_id, product_id, quantity
     FROM aicha_order_items WHERE order_id = ? AND quantity > 0`,
    [safeId]
  );

  const header = orderRows[0];
  const quantities: Record<string, number> = {};
  for (const row of itemRows) {
    if (row.quantity > 0) {
      quantities[row.product_id] = row.quantity;
    }
  }

  return {
    id: safeId,
    customerName: header.customer_name ?? "",
    customerPhone: header.customer_phone ?? "",
    notes: header.notes ?? "",
    quantities,
    createdAt: header.created_at
      ? new Date(header.created_at).toISOString()
      : header.updated_at
      ? new Date(header.updated_at).toISOString()
      : new Date().toISOString(),
    updatedAt: header.updated_at
      ? new Date(header.updated_at).toISOString()
      : null,
    storageMode: "mysql",
  };
}

export async function writeOrder(order: OrderRecord): Promise<OrderRecord> {
  const safeId = sanitizeOrderId(order.id);
  if (!isMysqlConfigured()) {
    return writeLocalOrder({ ...order, id: safeId });
  }

  const pool = getMysqlPool();
  await ensureSchema(pool);

  const products = await getAllProducts();
  const productLookup = new Map(products.map((p) => [p.id, p]));
  const now = new Date();
  const createdAt = order.createdAt ? new Date(order.createdAt) : now;

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(
      `INSERT INTO aicha_orders (id, customer_name, customer_phone, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         customer_name = VALUES(customer_name),
         customer_phone = VALUES(customer_phone),
         notes = VALUES(notes),
         updated_at = VALUES(updated_at)`,
      [
        safeId,
        order.customerName,
        order.customerPhone,
        order.notes,
        createdAt,
        now,
      ]
    );

    await conn.query(`DELETE FROM aicha_order_items WHERE order_id = ?`, [
      safeId,
    ]);

    const entries = Object.entries(order.quantities).filter(
      ([, qty]) => qty > 0
    );
    for (const [productId, quantity] of entries) {
      const product = productLookup.get(productId);
      await conn.query(
        `INSERT INTO aicha_order_items (order_id, product_id, product_name, category, quantity)
         VALUES (?, ?, ?, ?, ?)`,
        [
          safeId,
          productId,
          product?.name ?? productId,
          product?.category ?? "",
          quantity,
        ]
      );
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  return {
    ...order,
    id: safeId,
    createdAt: createdAt.toISOString(),
    updatedAt: now.toISOString(),
    storageMode: "mysql",
  };
}

export async function listAllOrders(): Promise<OrderRecord[]> {
  if (!isMysqlConfigured()) {
    return listLocalOrders();
  }

  const pool = getMysqlPool();
  await ensureSchema(pool);

  const [orderRows] = await pool.query<OrderRow[]>(
    `SELECT id, customer_name, customer_phone, notes, created_at, updated_at
     FROM aicha_orders
     ORDER BY COALESCE(updated_at, created_at) DESC`
  );
  const [itemRows] = await pool.query<OrderItemRow[]>(
    `SELECT order_id, product_id, quantity
     FROM aicha_order_items WHERE quantity > 0`
  );

  const itemsByOrder = new Map<string, Record<string, number>>();
  for (const row of itemRows) {
    const map = itemsByOrder.get(row.order_id) ?? {};
    map[row.product_id] = row.quantity;
    itemsByOrder.set(row.order_id, map);
  }

  return orderRows
    .map((row) => ({
      id: row.id,
      customerName: row.customer_name ?? "",
      customerPhone: row.customer_phone ?? "",
      notes: row.notes ?? "",
      quantities: itemsByOrder.get(row.id) ?? {},
      createdAt: row.created_at
        ? new Date(row.created_at).toISOString()
        : row.updated_at
        ? new Date(row.updated_at).toISOString()
        : new Date().toISOString(),
      updatedAt: row.updated_at
        ? new Date(row.updated_at).toISOString()
        : null,
      storageMode: "mysql" as const,
    }))
    .filter(
      (order) =>
        Object.keys(order.quantities).length > 0 ||
        Boolean(order.customerName.trim()) ||
        Boolean(order.customerPhone.trim())
    );
}

export async function deleteOrderById(orderId: string): Promise<void> {
  const safeId = sanitizeOrderId(orderId);
  if (!isMysqlConfigured()) {
    deleteLocalOrderById(safeId);
    return;
  }

  const pool = getMysqlPool();
  await ensureSchema(pool);
  await pool.query(`DELETE FROM aicha_orders WHERE id = ?`, [safeId]);
}

// ---------------------------------------------------------------------------
// Products: built-in photos live in public/images. Products uploaded from the
// admin are stored in MySQL when it is configured (so they survive on Vercel /
// Netlify, where the filesystem is read-only) and on disk otherwise.
// ---------------------------------------------------------------------------

interface ProductRow extends RowDataPacket {
  id: string;
  name: string;
  name_fr: string;
  category_slug: string;
}

interface ProductImageRow extends RowDataPacket {
  mime: string;
  image: Buffer;
}

async function listDbProducts(): Promise<ProductItem[]> {
  const pool = getMysqlPool();
  await ensureSchema(pool);
  const [rows] = await pool.query<ProductRow[]>(
    `SELECT id, name, name_fr, category_slug FROM aicha_products`
  );
  return rows.map((row) => {
    const filename = row.id.split("/").pop() ?? row.id;
    const imageUrl = buildApiImageUrl(row.id);
    return {
      id: row.id,
      category: formatCategoryLabel(row.category_slug),
      categorySlug: row.category_slug,
      filename,
      name: row.name || filename,
      nameFr: row.name_fr || undefined,
      description: "",
      imageUrl,
      images: [{ relativePath: row.id, filename, url: imageUrl }],
      isSample: false,
      uploaded: true,
    };
  });
}

export async function getAllProducts(): Promise<ProductItem[]> {
  const fileProducts = listProducts();
  if (!isMysqlConfigured()) return fileProducts;
  try {
    const dbProducts = await listDbProducts();
    const fileIds = new Set(fileProducts.map((p) => p.id));
    return sortProducts([
      ...fileProducts,
      ...dbProducts.filter((p) => !fileIds.has(p.id)),
    ]);
  } catch (err) {
    console.error("Could not load uploaded products from MySQL:", err);
    return fileProducts;
  }
}

export interface NewProductInput {
  bytes: Buffer;
  extension: ".jpg" | ".png";
  name: string;
  nameFr: string;
  categorySlug: string;
}

export async function saveUploadedProduct(
  input: NewProductInput
): Promise<string> {
  const slug = sanitizeSegment(input.categorySlug);
  const stem = sanitizeSegment(input.name).slice(0, 60);
  const filename = `${stem}-${crypto.randomBytes(3).toString("hex")}${
    input.extension
  }`;
  const id = `${slug}/${filename}`;

  if (isMysqlConfigured()) {
    const pool = getMysqlPool();
    await ensureSchema(pool);
    await pool.query(
      `INSERT INTO aicha_products (id, name, name_fr, category_slug, mime, image, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.name,
        input.nameFr,
        slug,
        getImageMimeType(filename),
        input.bytes,
        new Date(),
      ]
    );
    return id;
  }

  const targetDir = path.join(IMAGES_DIR, slug);
  fs.mkdirSync(targetDir, { recursive: true });
  fs.writeFileSync(path.join(targetDir, filename), input.bytes);
  const meta = readProductMetadataMap();
  meta[id] = {
    name: input.name,
    nameFr: input.nameFr || undefined,
    uploaded: true,
  };
  writeProductMetadataMap(meta);
  return id;
}

/** Removes a product. Past orders keep their quantities for that product. */
export async function deleteProduct(productId: string): Promise<boolean> {
  let removed = false;

  if (isMysqlConfigured()) {
    const pool = getMysqlPool();
    await ensureSchema(pool);
    const [result] = await pool.query(
      `DELETE FROM aicha_products WHERE id = ?`,
      [productId]
    );
    removed = (result as { affectedRows?: number }).affectedRows === 1;
  }

  const filePath = resolveSafeImagePath(productId.split("/").filter(Boolean));
  if (filePath) {
    fs.unlinkSync(filePath);
    const meta = readProductMetadataMap();
    if (productId in meta) {
      delete meta[productId];
      writeProductMetadataMap(meta);
    }
    removed = true;
  }

  return removed;
}

export async function getProductImage(
  productId: string
): Promise<{ bytes: Buffer; mime: string } | null> {
  const filePath = resolveSafeImagePath(productId.split("/").filter(Boolean));
  if (filePath) {
    return { bytes: fs.readFileSync(filePath), mime: getImageMimeType(filePath) };
  }
  if (!isMysqlConfigured()) return null;

  const pool = getMysqlPool();
  await ensureSchema(pool);
  const [rows] = await pool.query<ProductImageRow[]>(
    `SELECT mime, image FROM aicha_products WHERE id = ? LIMIT 1`,
    [productId]
  );
  if (!rows[0]) return null;
  return { bytes: Buffer.from(rows[0].image), mime: rows[0].mime };
}
