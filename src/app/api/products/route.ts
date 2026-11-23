import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { deleteProduct, getAllProducts, saveUploadedProduct } from "@/lib/db";
import { CATEGORY_SLUGS } from "@/lib/storage";

export const dynamic = "force-dynamic";

const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // stays under hosting request limits

function detectImageExtension(bytes: Buffer): ".jpg" | ".png" | null {
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return ".jpg";
  }
  if (
    bytes.length > 8 &&
    bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return ".png";
  }
  return null;
}

function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

export async function GET() {
  return NextResponse.json({ products: await getAllProducts() });
}

/** Admin: add a product (multipart form: file, name, nameFr, category). */
export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) return unauthorized();

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid upload." }, { status: 400 });
  }

  const file = formData.get("file");
  const name = String(formData.get("name") ?? "").trim().slice(0, 120);
  const nameFr = String(formData.get("nameFr") ?? "").trim().slice(0, 120);
  const category = String(formData.get("category") ?? "general");

  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Please choose a photo." }, { status: 400 });
  }
  if (!name) {
    return NextResponse.json(
      { error: "Please enter a product name." },
      { status: 400 }
    );
  }
  if (!(CATEGORY_SLUGS as readonly string[]).includes(category)) {
    return NextResponse.json({ error: "Unknown category." }, { status: 400 });
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return NextResponse.json(
      { error: "Photo is too large (max 4 MB)." },
      { status: 400 }
    );
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const extension = detectImageExtension(bytes);
  if (!extension) {
    return NextResponse.json(
      { error: "Photo must be a JPEG or PNG image." },
      { status: 400 }
    );
  }

  try {
    const id = await saveUploadedProduct({
      bytes,
      extension,
      name,
      nameFr,
      categorySlug: category,
    });
    return NextResponse.json({ id, products: await getAllProducts() });
  } catch (err) {
    console.error("Product upload failed:", err);
    const readOnly = (err as { code?: string })?.code === "EROFS";
    return NextResponse.json(
      {
        error: readOnly
          ? "This hosting cannot save files. Connect the MySQL database to upload products."
          : "Could not save the product. Please try again.",
      },
      { status: 500 }
    );
  }
}

/** Admin: remove a product by id. */
export async function DELETE(request: Request) {
  if (!(await isAdminAuthenticated())) return unauthorized();

  const id = new URL(request.url).searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "Missing product id" }, { status: 400 });
  }

  try {
    const removed = await deleteProduct(id);
    if (!removed) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }
    return NextResponse.json({ products: await getAllProducts() });
  } catch (err) {
    console.error("Product delete failed:", err);
    const readOnly = ["EROFS", "EACCES", "EPERM"].includes(
      (err as { code?: string })?.code ?? ""
    );
    return NextResponse.json(
      {
        error: readOnly
          ? "Built-in products cannot be removed on this hosting. Delete the image from the project and redeploy."
          : "Could not delete the product.",
      },
      { status: 500 }
    );
  }
}
