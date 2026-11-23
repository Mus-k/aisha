import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";
import { getProductImage } from "./db";
import type { OrderRecord, ProductItem } from "./storage";

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 40;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

const BRAND_COLOR = rgb(199 / 255, 79 / 255, 41 / 255);
const DARK_TEXT = rgb(28 / 255, 25 / 255, 23 / 255);
const MUTED_TEXT = rgb(120 / 255, 113 / 255, 108 / 255);
const BORDER_COLOR = rgb(231 / 255, 229 / 255, 228 / 255);
const LIGHT_BG = rgb(250 / 255, 247 / 255, 244 / 255);
const EMERALD_BG = rgb(236 / 255, 253 / 255, 245 / 255);
const EMERALD_TEXT = rgb(6 / 255, 95 / 255, 70 / 255);

export function toWinAnsi(input: string): string {
  return input
    .replace(/[\u2022\u2023\u25E6]/g, "-")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "")
    .trim();
}

function formatDateLabel(iso: string | null | undefined): string {
  if (!iso) return "N/A";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "N/A";
  return d.toISOString().replace("T", " ").slice(0, 16) + " UTC";
}

function fitText(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string {
  const clean = toWinAnsi(text);
  if (font.widthOfTextAtSize(clean, fontSize) <= maxWidth) return clean;
  let truncated = clean;
  while (
    truncated.length > 3 &&
    font.widthOfTextAtSize(`${truncated}...`, fontSize) > maxWidth
  ) {
    truncated = truncated.slice(0, -1);
  }
  return `${truncated}...`;
}

async function loadEmbeddedImage(
  pdfDoc: PDFDocument,
  productId: string,
  cache: Map<string, PDFImage | null>
): Promise<PDFImage | null> {
  if (cache.has(productId)) {
    return cache.get(productId) ?? null;
  }

  try {
    const image = await getProductImage(productId);
    let embedded: PDFImage | null = null;
    if (image?.mime === "image/jpeg") {
      embedded = await pdfDoc.embedJpg(image.bytes);
    } else if (image?.mime === "image/png") {
      embedded = await pdfDoc.embedPng(image.bytes);
    }
    cache.set(productId, embedded);
    return embedded;
  } catch {
    cache.set(productId, null);
    return null;
  }
}

interface OrderSectionItem {
  index: number;
  productId: string;
  name: string;
  category: string;
  quantity: number;
}

function buildSectionItems(
  order: OrderRecord,
  productMap: Map<string, ProductItem>
): OrderSectionItem[] {
  const entries = Object.entries(order.quantities).filter(([, qty]) => qty > 0);
  entries.sort(([idA], [idB]) => {
    const nameA = productMap.get(idA)?.name ?? idA;
    const nameB = productMap.get(idB)?.name ?? idB;
    return nameA.localeCompare(nameB);
  });

  return entries.map(([productId, quantity], idx) => {
    const product = productMap.get(productId);
    return {
      index: idx + 1,
      productId,
      name: product?.name ?? productId,
      category: product?.category ?? "Product",
      quantity,
    };
  });
}

async function renderOrderIntoDocument(
  pdfDoc: PDFDocument,
  order: OrderRecord,
  productMap: Map<string, ProductItem>,
  fonts: { regular: PDFFont; bold: PDFFont },
  imageCache: Map<string, PDFImage | null>,
  subtitle: string
): Promise<void> {
  const items = buildSectionItems(order, productMap);
  const totalPieces = items.reduce((sum, item) => sum + item.quantity, 0);

  let page: PDFPage = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN;

  const drawHeader = (isContinuation: boolean) => {
    // Brand top bar
    page.drawRectangle({
      x: MARGIN,
      y: y - 48,
      width: CONTENT_WIDTH,
      height: 48,
      color: BRAND_COLOR,
    });

    page.drawText(
      toWinAnsi(
        isContinuation
          ? "AICHA SHOP - Turkey Product Order (Continued)"
          : "AICHA SHOP - Turkey Product Order"
      ),
      {
        x: MARGIN + 14,
        y: y - 22,
        size: 14,
        font: fonts.bold,
        color: rgb(1, 1, 1),
      }
    );

    page.drawText(toWinAnsi(subtitle), {
      x: MARGIN + 14,
      y: y - 38,
      size: 9,
      font: fonts.regular,
      color: rgb(1, 0.93, 0.9),
    });

    y -= 62;

    if (!isContinuation) {
      // Customer & summary card
      page.drawRectangle({
        x: MARGIN,
        y: y - 62,
        width: CONTENT_WIDTH,
        height: 62,
        color: LIGHT_BG,
        borderColor: BORDER_COLOR,
        borderWidth: 1,
      });

      const customerLabel = order.customerName.trim() || "Walk-in / Unnamed Customer";
      const isCombined = order.id === "all-orders";
      const phoneLabel = order.customerPhone.trim() || "Not provided";
      const savedLabel = formatDateLabel(order.createdAt);

      page.drawText(
        fitText(isCombined ? customerLabel : `Customer: ${customerLabel}`, fonts.bold, 10, 300),
        { x: MARGIN + 12, y: y - 18, size: 10, font: fonts.bold, color: DARK_TEXT }
      );
      page.drawText(
        fitText(
          isCombined
            ? "Quantities from all submissions are added together"
            : `Phone / WhatsApp: ${phoneLabel}`,
          fonts.regular,
          9,
          300
        ),
        { x: MARGIN + 12, y: y - 34, size: 9, font: fonts.regular, color: MUTED_TEXT }
      );
      page.drawText(
        fitText(
          isCombined
            ? `Last submission: ${savedLabel}`
            : `Order ID: ${order.id}   |   Submitted: ${savedLabel}`,
          fonts.regular,
          8.5,
          340
        ),
        { x: MARGIN + 12, y: y - 50, size: 8.5, font: fonts.regular, color: MUTED_TEXT }
      );

      // Totals badge on right
      page.drawRectangle({
        x: PAGE_WIDTH - MARGIN - 160,
        y: y - 52,
        width: 148,
        height: 42,
        color: EMERALD_BG,
        borderColor: rgb(167 / 255, 243 / 255, 208 / 255),
        borderWidth: 1,
      });
      page.drawText(toWinAnsi(`${totalPieces.toLocaleString()} pcs`), {
        x: PAGE_WIDTH - MARGIN - 148,
        y: y - 26,
        size: 13,
        font: fonts.bold,
        color: EMERALD_TEXT,
      });
      page.drawText(toWinAnsi(`${items.length} products selected`), {
        x: PAGE_WIDTH - MARGIN - 148,
        y: y - 42,
        size: 8.5,
        font: fonts.regular,
        color: EMERALD_TEXT,
      });

      y -= 76;

      const notes = order.notes.replace(/\s+/g, " ").trim();
      if (notes) {
        page.drawText(fitText(`Notes: ${notes}`, fonts.regular, 9, CONTENT_WIDTH - 12), {
          x: MARGIN + 6,
          y: y - 4,
          size: 9,
          font: fonts.regular,
          color: DARK_TEXT,
        });
        y -= 18;
      }
    }

    // Table header
    page.drawRectangle({
      x: MARGIN,
      y: y - 24,
      width: CONTENT_WIDTH,
      height: 24,
      color: rgb(245 / 255, 245 / 255, 244 / 255),
      borderColor: BORDER_COLOR,
      borderWidth: 1,
    });
    page.drawText("#", {
      x: MARGIN + 10,
      y: y - 16,
      size: 9,
      font: fonts.bold,
      color: MUTED_TEXT,
    });
    page.drawText("PHOTO", {
      x: MARGIN + 34,
      y: y - 16,
      size: 9,
      font: fonts.bold,
      color: MUTED_TEXT,
    });
    page.drawText("PRODUCT", {
      x: MARGIN + 96,
      y: y - 16,
      size: 9,
      font: fonts.bold,
      color: MUTED_TEXT,
    });
    page.drawText("PIECES NEEDED", {
      x: PAGE_WIDTH - MARGIN - 98,
      y: y - 16,
      size: 9,
      font: fonts.bold,
      color: MUTED_TEXT,
    });
    y -= 24;
  };

  drawHeader(false);

  if (items.length === 0) {
    page.drawText("No product quantities recorded in this order.", {
      x: MARGIN + 14,
      y: y - 26,
      size: 10,
      font: fonts.regular,
      color: MUTED_TEXT,
    });
    return;
  }

  const rowHeight = 56;
  for (const item of items) {
    if (y - rowHeight < MARGIN + 30) {
      page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      y = PAGE_HEIGHT - MARGIN;
      drawHeader(true);
    }

    // Row box
    page.drawRectangle({
      x: MARGIN,
      y: y - rowHeight,
      width: CONTENT_WIDTH,
      height: rowHeight,
      borderColor: BORDER_COLOR,
      borderWidth: 0.75,
    });

    // Index
    page.drawText(String(item.index), {
      x: MARGIN + 10,
      y: y - 32,
      size: 10,
      font: fonts.bold,
      color: MUTED_TEXT,
    });

    // Embedded Thumbnail
    const thumbSize = 44;
    const thumbX = MARGIN + 34;
    const thumbY = y - rowHeight + 6;
    const img = await loadEmbeddedImage(pdfDoc, item.productId, imageCache);
    if (img) {
      const dims = img.scaleToFit(thumbSize, thumbSize);
      const dx = thumbX + (thumbSize - dims.width) / 2;
      const dy = thumbY + (thumbSize - dims.height) / 2;
      page.drawImage(img, {
        x: dx,
        y: dy,
        width: dims.width,
        height: dims.height,
      });
    } else {
      page.drawRectangle({
        x: thumbX,
        y: thumbY,
        width: thumbSize,
        height: thumbSize,
        color: LIGHT_BG,
        borderColor: BORDER_COLOR,
        borderWidth: 0.5,
      });
    }

    // Product Name + Category
    page.drawText(fitText(item.name, fonts.bold, 10.5, 290), {
      x: MARGIN + 96,
      y: y - 24,
      size: 10.5,
      font: fonts.bold,
      color: DARK_TEXT,
    });
    page.drawText(fitText(item.category, fonts.regular, 8.5, 290), {
      x: MARGIN + 96,
      y: y - 40,
      size: 8.5,
      font: fonts.regular,
      color: MUTED_TEXT,
    });

    // Pieces Needed pill
    const qtyLabel = toWinAnsi(`${item.quantity.toLocaleString()} pcs`);
    page.drawRectangle({
      x: PAGE_WIDTH - MARGIN - 102,
      y: y - 39,
      width: 90,
      height: 24,
      color: EMERALD_BG,
      borderColor: rgb(167 / 255, 243 / 255, 208 / 255),
      borderWidth: 0.75,
    });
    const textWidth = fonts.bold.widthOfTextAtSize(qtyLabel, 10.5);
    page.drawText(qtyLabel, {
      x: PAGE_WIDTH - MARGIN - 102 + Math.max(8, (90 - textWidth) / 2),
      y: y - 31,
      size: 10.5,
      font: fonts.bold,
      color: EMERALD_TEXT,
    });

    y -= rowHeight;
  }
}

function addPageNumbers(pdfDoc: PDFDocument, font: PDFFont): void {
  const pages = pdfDoc.getPages();
  const total = pages.length;
  pages.forEach((p, idx) => {
    const label = `Aicha Shop - Turkey Order Report   |   Page ${idx + 1} of ${total}`;
    p.drawText(toWinAnsi(label), {
      x: MARGIN,
      y: 18,
      size: 8,
      font,
      color: MUTED_TEXT,
    });
  });
}

export async function generateOrderPdf(
  order: OrderRecord,
  products: ProductItem[]
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const productMap = new Map(products.map((p) => [p.id, p]));
  const imageCache = new Map<string, PDFImage | null>();

  await renderOrderIntoDocument(
    pdfDoc,
    order,
    productMap,
    { regular, bold },
    imageCache,
    `Customer Order Sheet - Generated ${formatDateLabel(new Date().toISOString())}`
  );
  addPageNumbers(pdfDoc, regular);

  return pdfDoc.save();
}

export async function generateAllOrdersPdf(
  orders: OrderRecord[],
  products: ProductItem[]
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const productMap = new Map(products.map((p) => [p.id, p]));
  const imageCache = new Map<string, PDFImage | null>();

  if (orders.length === 0) {
    const page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    page.drawText("AICHA SHOP - Turkey Product Orders", {
      x: MARGIN,
      y: PAGE_HEIGHT - 60,
      size: 15,
      font: bold,
      color: DARK_TEXT,
    });
    page.drawText("No customer orders have been submitted yet.", {
      x: MARGIN,
      y: PAGE_HEIGHT - 90,
      size: 10,
      font: regular,
      color: MUTED_TEXT,
    });
  } else {
    // One combined list: every product from every submission, quantities
    // added together, so nothing is hidden on a later page.
    const combined: Record<string, number> = {};
    let latest = 0;
    for (const order of orders) {
      for (const [productId, qty] of Object.entries(order.quantities)) {
        if (qty > 0) combined[productId] = (combined[productId] ?? 0) + qty;
      }
      latest = Math.max(
        latest,
        Date.parse(order.updatedAt ?? order.createdAt) || 0
      );
    }
    const latestIso = new Date(latest || Date.now()).toISOString();
    const count = orders.length;

    await renderOrderIntoDocument(
      pdfDoc,
      {
        id: "all-orders",
        customerName: `All orders combined (${count} submission${
          count === 1 ? "" : "s"
        })`,
        customerPhone: "",
        notes: "",
        quantities: combined,
        createdAt: latestIso,
        updatedAt: latestIso,
      },
      productMap,
      { regular, bold },
      imageCache,
      `All Orders - Generated ${formatDateLabel(new Date().toISOString())}`
    );
  }

  addPageNumbers(pdfDoc, regular);
  return pdfDoc.save();
}
