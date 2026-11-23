"use client";

import React, { useRef, useState } from "react";
import { FolderOpen, ImagePlus, Trash2, X } from "lucide-react";
import type { ProductItem } from "@/lib/storage";

interface PhotoManagerModalProps {
  isOpen: boolean;
  products: ProductItem[];
  onClose: () => void;
  onProductsUpdated: (products: ProductItem[]) => void;
}

export default function PhotoManagerModal({
  isOpen,
  products,
  onClose,
  onProductsUpdated,
}: PhotoManagerModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [folderInput, setFolderInput] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");

  if (!isOpen) return null;

  const hasSamples = products.some((p) => p.isSample);

  const handleUploadFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setIsUploading(true);
    setStatusMessage(null);

    try {
      const formData = new FormData();
      if (folderInput.trim()) {
        formData.append("folder", folderInput.trim());
      }
      Array.from(fileList).forEach((file) => {
        formData.append("files", file);
      });

      const res = await fetch("/api/products", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMessage(data.error || "Upload failed");
        return;
      }

      onProductsUpdated(data.products);
      setStatusMessage(
        `Uploaded ${data.uploaded.length} image${data.uploaded.length === 1 ? "" : "s"} to public/images/${folderInput.trim() ? `${folderInput.trim()}/` : ""}`
      );
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch {
      setStatusMessage("Network error while uploading images.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(
      `/api/products?id=${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      const data = await res.json();
      onProductsUpdated(data.products);
    }
  };

  const handleClearSamples = async () => {
    const res = await fetch("/api/products?clearSamples=true", {
      method: "DELETE",
    });
    if (res.ok) {
      const data = await res.json();
      onProductsUpdated(data.products);
      setStatusMessage("Removed all sample placeholder images.");
    }
  };

  const handleSaveDetails = async (id: string) => {
    const res = await fetch("/api/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        name: editName,
        description: editDesc,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      onProductsUpdated(data.products);
      setEditingId(null);
      setStatusMessage("Updated product label.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-200 px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-stone-900">
              Manage Turkey Product Images
            </h2>
            <p className="text-xs text-stone-500">
              Drop photos into{" "}
              <code className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-stone-800">
                public/images/
              </code>{" "}
              (or subfolders like{" "}
              <code className="rounded bg-stone-100 px-1 py-0.5 font-mono text-stone-800">
                public/images/pantolon/
              </code>
              ) or upload below.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-stone-500 transition hover:bg-stone-100 hover:text-stone-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Upload box */}
          <div className="rounded-2xl border-2 border-dashed border-brand-300 bg-brand-50/50 p-6 text-center">
            <ImagePlus className="mx-auto mb-2 h-8 w-8 text-brand-600" />
            <p className="text-sm font-semibold text-stone-800">
              Add Product Photos (.jpg, .png, .webp, .svg)
            </p>
            <p className="mt-1 text-xs text-stone-500">
              Optional: group multiple photos under one product folder (e.g.{" "}
              <code className="font-mono text-stone-700">pantolon</code>).
            </p>

            <div className="mx-auto mt-3 max-w-xs">
              <input
                type="text"
                value={folderInput}
                onChange={(e) => setFolderInput(e.target.value)}
                placeholder="Optional product folder (e.g. pantolon)"
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-center text-xs text-stone-900 placeholder:text-stone-400 focus:border-brand-500 focus:outline-none"
              />
            </div>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*"
              onChange={(e) => handleUploadFiles(e.target.files)}
              className="hidden"
            />
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                disabled={isUploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-60"
              >
                <FolderOpen className="h-4 w-4" />
                {isUploading ? "Uploading…" : "Choose Product Images"}
              </button>
              {hasSamples && (
                <button
                  type="button"
                  onClick={handleClearSamples}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-50"
                >
                  <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                  Remove Sample Images
                </button>
              )}
            </div>
            {statusMessage && (
              <p className="mt-3 text-xs font-semibold text-emerald-700">
                {statusMessage}
              </p>
            )}
          </div>

          {/* Current products list */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Current Products ({products.length})
            </h3>
            {products.length === 0 ? (
              <p className="rounded-xl bg-stone-50 p-4 text-center text-sm text-stone-500">
                No product images yet. Upload above or place files into{" "}
                <code>public/images/</code>.
              </p>
            ) : (
              <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200">
                {products.map((product) => (
                  <li key={product.id} className="p-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={product.imageUrl}
                        alt={product.name}
                        className="h-14 w-14 shrink-0 rounded-lg border border-stone-200 bg-stone-50 object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-semibold text-stone-900">
                            {product.name}
                          </p>
                          {product.isSample && (
                            <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-stone-500">
                              Sample
                            </span>
                          )}
                          {product.images.length > 1 && (
                            <span className="rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold text-brand-700">
                              {product.images.length} photos
                            </span>
                          )}
                        </div>
                        <p className="truncate font-mono text-xs text-stone-400">
                          {product.filename}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (editingId === product.id) {
                              setEditingId(null);
                            } else {
                              setEditingId(product.id);
                              setEditName(product.name);
                              setEditDesc(product.description);
                            }
                          }}
                          className="rounded-lg border border-stone-200 px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50"
                        >
                          {editingId === product.id ? "Cancel" : "Rename"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(product.id)}
                          aria-label={`Delete ${product.name}`}
                          className="rounded-lg p-1.5 text-stone-400 transition hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {editingId === product.id && (
                      <div className="mt-3 flex flex-col gap-2 rounded-lg bg-stone-50 p-3 sm:flex-row">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder="Product name"
                          className="flex-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={editDesc}
                          onChange={(e) => setEditDesc(e.target.value)}
                          placeholder="Short note (optional, e.g. color/size)"
                          className="flex-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveDetails(product.id)}
                          className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800"
                        >
                          Save Label
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
