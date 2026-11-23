"use client";

import React, { useRef, useState } from "react";
import { ImagePlus, Trash2, Upload } from "lucide-react";
import type { ProductItem } from "@/lib/storage";

const CATEGORY_OPTIONS: { slug: string; label: string }[] = [
  { slug: "dress-shoes", label: "Dress Shoes" },
  { slug: "sandals-slides", label: "Sandals & Slides" },
  { slug: "jeans", label: "Jeans" },
  { slug: "pantolon", label: "Pantolon (Trousers)" },
  { slug: "shirts", label: "Shirts" },
  { slug: "general", label: "Other Products" },
];

const MAX_SIDE = 1600;

/**
 * Shrinks the chosen photo and converts it to JPEG in the browser, so phone
 * photos upload quickly and always work in the PDF.
 */
async function prepareImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("no blob"))),
      "image/jpeg",
      0.85
    );
  });
}

interface ProductManagerProps {
  products: ProductItem[];
  onProductsChange: (products: ProductItem[]) => void;
  onUnauthorized: () => void;
}

export default function ProductManager({
  products,
  onProductsChange,
  onUnauthorized,
}: ProductManagerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [nameFr, setNameFr] = useState("");
  const [category, setCategory] = useState(CATEGORY_OPTIONS[0].slug);
  const [isUploading, setIsUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [message, setMessage] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = e.target.files?.[0] ?? null;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(next);
    setPreviewUrl(next ? URL.createObjectURL(next) : null);
    setMessage(null);
  };

  const resetForm = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl(null);
    setName("");
    setNameFr("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !name.trim() || isUploading) return;
    setIsUploading(true);
    setMessage(null);

    try {
      let blob: Blob;
      try {
        blob = await prepareImage(file);
      } catch {
        setMessage({
          kind: "error",
          text: "This photo could not be read. Please use a JPEG or PNG image.",
        });
        return;
      }

      const body = new FormData();
      body.append("file", blob, "photo.jpg");
      body.append("name", name.trim());
      body.append("nameFr", nameFr.trim());
      body.append("category", category);

      const res = await fetch("/api/products", { method: "POST", body });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({
          kind: "error",
          text: data.error || "Could not upload the product.",
        });
        return;
      }
      onProductsChange(data.products || []);
      setMessage({ kind: "ok", text: `"${name.trim()}" was added to the shop.` });
      resetForm();
    } catch {
      setMessage({ kind: "error", text: "Network error while uploading." });
    } finally {
      setIsUploading(false);
    }
  };

  const handleDelete = async (product: ProductItem) => {
    if (
      !window.confirm(
        `Remove "${product.name}" from the shop? Its photo is deleted and this cannot be undone.`
      )
    ) {
      return;
    }
    setDeletingId(product.id);
    setMessage(null);
    try {
      const res = await fetch(
        `/api/products?id=${encodeURIComponent(product.id)}`,
        { method: "DELETE" }
      );
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({
          kind: "error",
          text: data.error || "Could not remove the product.",
        });
        return;
      }
      onProductsChange(data.products || []);
      setMessage({ kind: "ok", text: `"${product.name}" was removed.` });
    } catch {
      setMessage({ kind: "error", text: "Network error while removing." });
    } finally {
      setDeletingId(null);
    }
  };

  const inputClass =
    "w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-brand-500 focus:outline-none";

  return (
    <section className="overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm">
      <div className="border-b border-stone-100 bg-stone-50/70 px-5 py-4">
        <h2 className="text-sm font-extrabold text-stone-900 sm:text-base">
          Products ({products.length})
        </h2>
        <p className="text-xs text-stone-500">
          Add a new product photo or remove one from the shop.
        </p>
      </div>

      <form
        onSubmit={handleUpload}
        className="grid grid-cols-1 gap-4 border-b border-stone-100 p-5 sm:grid-cols-[160px_1fr]"
      >
        <label className="flex aspect-square cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-stone-300 bg-stone-50 text-center text-xs font-semibold text-stone-500 transition hover:border-brand-500 hover:text-brand-700">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Selected product photo"
              className="h-full w-full object-contain"
            />
          ) : (
            <>
              <ImagePlus className="mb-1.5 h-7 w-7" />
              Choose photo
            </>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="sr-only"
          />
        </label>

        <div className="space-y-2.5">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-semibold text-stone-600">
              Product name
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={120}
                placeholder="e.g. Black Leather Loafers"
                className={inputClass}
              />
            </label>
            <label className="space-y-1 text-xs font-semibold text-stone-600">
              French name (optional)
              <input
                type="text"
                value={nameFr}
                onChange={(e) => setNameFr(e.target.value)}
                maxLength={120}
                placeholder="ex. Mocassins en cuir noir"
                className={inputClass}
              />
            </label>
          </div>
          <label className="block space-y-1 text-xs font-semibold text-stone-600">
            Category
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className={inputClass}
            >
              {CATEGORY_OPTIONS.map((option) => (
                <option key={option.slug} value={option.slug}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={!file || !name.trim() || isUploading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Upload className="h-4 w-4" />
              {isUploading ? "Uploading…" : "Add Product"}
            </button>
            {message && (
              <p
                role="status"
                className={`text-xs font-semibold ${
                  message.kind === "ok" ? "text-emerald-700" : "text-rose-600"
                }`}
              >
                {message.text}
              </p>
            )}
          </div>
        </div>
      </form>

      <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-3 lg:grid-cols-4">
        {products.map((product) => (
          <div
            key={product.id}
            className="overflow-hidden rounded-2xl border border-stone-200"
          >
            <div className="relative aspect-square bg-stone-50">
              <img
                src={product.imageUrl}
                alt={product.name}
                loading="lazy"
                className="h-full w-full object-cover"
              />
              <button
                type="button"
                onClick={() => handleDelete(product)}
                disabled={deletingId === product.id}
                aria-label={`Remove ${product.name}`}
                className="absolute right-2 top-2 rounded-full bg-white/95 p-2 text-stone-600 shadow transition hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
            <div className="p-2.5">
              <p className="truncate text-xs font-bold text-stone-900">
                {product.name}
              </p>
              <p className="truncate text-[11px] text-stone-500">
                {product.category}
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
