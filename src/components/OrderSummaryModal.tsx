"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy, Download, PackageCheck, Save, X } from "lucide-react";
import type { ProductItem } from "@/lib/storage";

interface OrderSummaryModalProps {
  isOpen: boolean;
  orderId: string;
  products: ProductItem[];
  savedQuantities: Record<string, number>;
  customerName: string;
  customerPhone: string;
  updatedAt: string | null;
  storageMode?: "mysql" | "local";
  onSaveCustomerInfo: (name: string, phone: string) => Promise<boolean>;
  onClose: () => void;
}

export default function OrderSummaryModal({
  isOpen,
  orderId,
  products,
  savedQuantities,
  customerName,
  customerPhone,
  updatedAt,
  storageMode = "local",
  onSaveCustomerInfo,
  onClose,
}: OrderSummaryModalProps) {
  const [nameDraft, setNameDraft] = useState(customerName);
  const [phoneDraft, setPhoneDraft] = useState(customerPhone);
  const [isSavingInfo, setIsSavingInfo] = useState(false);
  const [infoSaved, setInfoSaved] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setNameDraft(customerName);
      setPhoneDraft(customerPhone);
      setInfoSaved(false);
    }
  }, [isOpen, customerName, customerPhone]);

  if (!isOpen) return null;

  const orderedItems = products
    .map((product) => ({
      product,
      quantity: savedQuantities[product.id] ?? 0,
    }))
    .filter((entry) => entry.quantity > 0);

  const totalPieces = orderedItems.reduce((sum, item) => sum + item.quantity, 0);

  const handleSaveInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingInfo(true);
    const ok = await onSaveCustomerInfo(nameDraft, phoneDraft);
    setIsSavingInfo(false);
    if (ok) {
      setInfoSaved(true);
      setTimeout(() => setInfoSaved(false), 2200);
    }
  };

  const buildOrderText = () => {
    const lines = [
      "Aicha Shop — Turkey Product Order",
      orderId ? `Order ID: ${orderId}` : null,
      nameDraft ? `Customer: ${nameDraft}` : null,
      phoneDraft ? `Phone / WhatsApp: ${phoneDraft}` : null,
      updatedAt ? `Saved: ${new Date(updatedAt).toLocaleString()}` : null,
      "",
      ...orderedItems.map(
        ({ product, quantity }, idx) =>
          `${idx + 1}. [${product.category}] ${product.name}: ${quantity} pieces`
      ),
      "",
      `Total Products: ${orderedItems.length}`,
      `Total Pieces: ${totalPieces}`,
    ].filter((line): line is string => line !== null);

    return lines.join("\n");
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(buildOrderText());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadCsv = () => {
    const header = "Category,Product Name,Image File,Pieces Needed\n";
    const rows = orderedItems
      .map(
        ({ product, quantity }) =>
          `"${product.category.replace(/"/g, '""')}","${product.name.replace(/"/g, '""')}","${product.filename}",${quantity}`
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "turkey-product-order.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <PackageCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-stone-900 sm:text-lg">
                Your Order Summary
              </h2>
              <p className="text-xs text-stone-500">
                {orderedItems.length} product
                {orderedItems.length === 1 ? "" : "s"} •{" "}
                {totalPieces.toLocaleString()} total pieces
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close summary"
            className="rounded-lg p-1.5 text-stone-500 transition hover:bg-stone-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5 sm:p-6">
          {/* Customer Details Form */}
          <form
            onSubmit={handleSaveInfo}
            className="space-y-2.5 rounded-2xl border border-stone-200 bg-stone-50 p-3.5"
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Customer Details (Optional)
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="text"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                placeholder="Your Name"
                className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-brand-500 focus:outline-none"
              />
              <input
                type="tel"
                value={phoneDraft}
                onChange={(e) => setPhoneDraft(e.target.value)}
                placeholder="Phone / WhatsApp"
                className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-brand-500 focus:outline-none"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-stone-500">
                Saved directly for Aicha Shop to see in Admin &amp; PDF.
              </span>
              <button
                type="submit"
                disabled={isSavingInfo}
                className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-semibold text-white transition ${
                  infoSaved
                    ? "bg-emerald-600"
                    : "bg-stone-900 hover:bg-stone-800"
                }`}
              >
                {infoSaved ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Saved
                  </>
                ) : (
                  <>
                    <Save className="h-3.5 w-3.5" />
                    {isSavingInfo ? "Saving…" : "Save Info"}
                  </>
                )}
              </button>
            </div>
          </form>

          {orderedItems.length === 0 ? (
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-6 text-center text-sm text-stone-500">
              No quantities saved yet. Enter the number of pieces for any product
              and click <strong>Save</strong>.
            </div>
          ) : (
            <div className="space-y-2.5">
              {orderedItems.map(({ product, quantity }) => (
                <div
                  key={product.id}
                  className="flex items-center gap-3 rounded-xl border border-stone-200 p-3"
                >
                  <img
                    src={product.imageUrl}
                    alt={product.name}
                    className="h-14 w-14 shrink-0 rounded-lg border border-stone-100 object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-brand-700">
                      {product.category}
                    </span>
                    <p className="truncate text-sm font-semibold text-stone-900">
                      {product.name}
                    </p>
                  </div>
                  <div className="rounded-lg bg-emerald-50 px-3 py-1.5 text-right text-sm font-bold text-emerald-800">
                    {quantity.toLocaleString()} pcs
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 bg-stone-50 px-5 py-3.5 sm:px-6">
          <div className="text-xs text-stone-500">
            {updatedAt
              ? `Saved ${new Date(updatedAt).toLocaleTimeString()} • ${
                  storageMode === "mysql" ? "Hostinger MySQL" : "Local JSON"
                }`
              : storageMode === "mysql"
              ? "Connected to Hostinger MySQL"
              : "Saved locally in data/orders.json"}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={orderedItems.length === 0}
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-100 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
            <button
              type="button"
              disabled={orderedItems.length === 0}
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-50"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Order
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
