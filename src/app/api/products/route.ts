import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { readOrderData, writeOrderData } from "@/lib/db";
import {
  IMAGES_DIR,
  ensureDirectories,
  formatProductName,
  isSupportedImage,
  listProducts,
  readProductMetadataMap,
  resolveSafeImagePath,
  sanitizeImageFilename,
  sanitizeSegment,
  writeProductMetadataMap,
} from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET() {
  const products = listProducts();
  return NextResponse.json({
    products,
    imagesDirectory: "public/images",
  });
}

export async function POST(request: Request) {
  ensureDirectories();
  const contentType = request.headers.get("content-type") || "";

  if (contentType.includes("application/json")) {
    const body = (await request.json()) as {
      id?: string;
      name?: string;
      description?: string;
      category?: string;
    };
    const key = (body.id || "").trim();
    if (!key) {
      return NextResponse.json(
        { error: "Missing product identifier" },
        { status: 400 }
      );
    }

    const segments = key.split("/").filter(Boolean);
    if (!resolveSafeImagePath(segments)) {
      return NextResponse.json(
        { error: "Product image not found" },
        { status: 404 }
      );
    }

    const metadataMap = readProductMetadataMap();
    metadataMap[key] = {
      name:
        typeof body.name === "string"
          ? body.name.trim()
          : metadataMap[key]?.name,
      description:
        typeof body.description === "string"
          ? body.description.trim()
          : metadataMap[key]?.description,
      category:
        typeof body.category === "string"
          ? body.category.trim()
          : metadataMap[key]?.category,
    };
    writeProductMetadataMap(metadataMap);

    return NextResponse.json({ products: listProducts() });
  }

  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    const files = formData.getAll("files");
    const folderRaw = formData.get("folder");
    const customName = formData.get("name");
    const customDescription = formData.get("description");

    if (files.length === 0) {
      return NextResponse.json(
        { error: "No image files provided" },
        { status: 400 }
      );
    }

    const folderName =
      typeof folderRaw === "string" && folderRaw.trim()
        ? sanitizeSegment(folderRaw)
        : "general";
    const targetDir = path.join(IMAGES_DIR, folderName);
    fs.mkdirSync(targetDir, { recursive: true });

    const metadataMap = readProductMetadataMap();
    const uploadedFilenames: string[] = [];

    for (const item of files) {
      if (!(item instanceof File)) continue;
      if (!isSupportedImage(item.name)) {
        return NextResponse.json(
          { error: `Unsupported image format: ${item.name}` },
          { status: 400 }
        );
      }

      let safeName = sanitizeImageFilename(item.name);
      if (fs.existsSync(path.join(targetDir, safeName))) {
        const ext = path.extname(safeName);
        const stem = safeName.slice(0, safeName.length - ext.length);
        safeName = `${stem}-${Date.now()}${ext}`;
      }

      const arrayBuffer = await item.arrayBuffer();
      fs.writeFileSync(
        path.join(targetDir, safeName),
        Buffer.from(arrayBuffer)
      );
      const id = `${folderName}/${safeName}`;
      uploadedFilenames.push(id);

      if (
        files.length === 1 &&
        (typeof customName === "string" || typeof customDescription === "string")
      ) {
        metadataMap[id] = {
          name:
            typeof customName === "string" && customName.trim()
              ? customName.trim()
              : formatProductName(safeName),
          description:
            typeof customDescription === "string"
              ? customDescription.trim()
              : "",
        };
      }
    }

    writeProductMetadataMap(metadataMap);

    return NextResponse.json({
      uploaded: uploadedFilenames,
      products: listProducts(),
    });
  }

  return NextResponse.json(
    { error: "Unsupported request body" },
    { status: 400 }
  );
}

export async function DELETE(request: Request) {
  ensureDirectories();
  const url = new URL(request.url);
  const clearSamples = url.searchParams.get("clearSamples") === "true";
  const targetId = url.searchParams.get("id");

  const metadataMap = readProductMetadataMap();
  const orderData = await readOrderData();

  if (clearSamples) {
    const entries = fs.readdirSync(IMAGES_DIR, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isFile() && entry.name.startsWith("sample-")) {
        fs.unlinkSync(path.join(IMAGES_DIR, entry.name));
        delete metadataMap[entry.name];
        delete orderData.quantities[entry.name];
      }
    }
    writeProductMetadataMap(metadataMap);
    await writeOrderData(orderData);
    return NextResponse.json({ products: listProducts(), order: orderData });
  }

  if (!targetId) {
    return NextResponse.json({ error: "Missing product id" }, { status: 400 });
  }

  const segments = targetId.split("/").filter(Boolean);
  const filePath = resolveSafeImagePath(segments);
  if (filePath) {
    fs.unlinkSync(filePath);
  }

  delete metadataMap[targetId];
  delete orderData.quantities[targetId];
  writeProductMetadataMap(metadataMap);
  await writeOrderData(orderData);

  return NextResponse.json({ products: listProducts(), order: orderData });
}
