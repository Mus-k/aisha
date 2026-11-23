"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  GalleryHorizontal,
  LayoutGrid,
  Maximize2,
  PackageCheck,
  SaveAll,
  X,
} from "lucide-react";
import type { OrderRecord, ProductItem } from "@/lib/storage";
import QuantityControl, { parseDraftNumber } from "./QuantityControl";
import OrderSummaryModal from "./OrderSummaryModal";

interface ProductOrderClientProps {
  initialProducts: ProductItem[];
  initialOrder: OrderRecord;
}

type ViewMode = "slider" | "list";

const ORDER_ID_STORAGE_KEY = "aicha_order_id";

function generateVisitorOrderId(): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `cust-${Date.now().toString(36)}-${rand}`;
}

interface ProductImageBoxProps {
  product: ProductItem;
  onZoom: () => void;
  aspectClass?: string;
}

function ProductImageBox({
  product,
  onZoom,
  aspectClass = "aspect-square sm:aspect-[4/3]",
}: ProductImageBoxProps) {
  const [src, setSrc] = useState(product.imageUrl);

  useEffect(() => {
    setSrc(product.imageUrl);
  }, [product.imageUrl]);

  return (
    <div
      className={`relative ${aspectClass} w-full overflow-hidden bg-stone-50`}
    >
      <img
        src={src}
        alt={product.name}
        loading="eager"
        onError={() => {
          const fallback = `/api${product.imageUrl}`;
          if (src !== fallback) setSrc(fallback);
        }}
        onClick={onZoom}
        className="h-full w-full cursor-zoom-in object-contain p-2 transition duration-300"
      />

      <button
        type="button"
        onClick={onZoom}
        aria-label={`Zoom ${product.name}`}
        className="absolute right-3 top-3 rounded-full bg-white/90 p-2 text-stone-700 shadow-sm backdrop-blur-sm transition hover:bg-white"
      >
        <Maximize2 className="h-4 w-4" />
      </button>
    </div>
  );
}

export default function ProductOrderClient({
  initialProducts,
  initialOrder,
}: ProductOrderClientProps) {
  const [products] = useState<ProductItem[]>(initialProducts);
  const [orderId, setOrderId] = useState(initialOrder.id);
  const [customerName, setCustomerName] = useState(initialOrder.customerName);
  const [customerPhone, setCustomerPhone] = useState(
    initialOrder.customerPhone
  );
  const [savedQuantities, setSavedQuantities] = useState<Record<string, number>>(
    initialOrder.quantities
  );
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [updatedAt, setUpdatedAt] = useState<string | null>(
    initialOrder.updatedAt
  );
  const [storageMode, setStorageMode] = useState<"mysql" | "local">(
    initialOrder.storageMode ?? "local"
  );

  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [activeSlide, setActiveSlide] = useState(0);
  const [savingMap, setSavingMap] = useState<Record<string, boolean>>({});
  const [justSavedMap, setJustSavedMap] = useState<Record<string, boolean>>({});
  const [errorMap, setErrorMap] = useState<Record<string, string>>({});
  const [isSavingAll, setIsSavingAll] = useState(false);

  const [zoomedProduct, setZoomedProduct] = useState<ProductItem | null>(null);
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (message: string) => {
    setToast(message);
    setTimeout(() => {
      setToast((current) => (current === message ? null : current));
    }, 3000);
  };

  // Initialize per-visitor orderId and restore their saved quantities
  useEffect(() => {
    let visitorId = "";
    try {
      visitorId = localStorage.getItem(ORDER_ID_STORAGE_KEY) || "";
      if (!visitorId) {
        visitorId = generateVisitorOrderId();
        localStorage.setItem(ORDER_ID_STORAGE_KEY, visitorId);
      }
    } catch {
      visitorId = generateVisitorOrderId();
    }

    setOrderId(visitorId);

    fetch(`/api/orders?orderId=${encodeURIComponent(visitorId)}`, {
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((order: OrderRecord | null) => {
        if (!order) return;
        setCustomerName(order.customerName || "");
        setCustomerPhone(order.customerPhone || "");
        setSavedQuantities(order.quantities || {});
        setUpdatedAt(order.updatedAt || null);
        if (order.storageMode) setStorageMode(order.storageMode);

        const nextDrafts: Record<string, string> = {};
        for (const [id, qty] of Object.entries(order.quantities || {})) {
          if (qty > 0) nextDrafts[id] = String(qty);
        }
        setDraftValues(nextDrafts);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (viewMode !== "slider" || products.length <= 1) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "ArrowLeft") {
        setActiveSlide((prev) => (prev - 1 + products.length) % products.length);
      } else if (e.key === "ArrowRight") {
        setActiveSlide((prev) => (prev + 1) % products.length);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [viewMode, products.length]);

  const ensureOrderId = (): string => {
    if (orderId) return orderId;
    const generated = generateVisitorOrderId();
    setOrderId(generated);
    try {
      localStorage.setItem(ORDER_ID_STORAGE_KEY, generated);
    } catch {}
    return generated;
  };

  const handleChangeDraft = (productId: string, nextValue: string) => {
    setDraftValues((prev) => ({ ...prev, [productId]: nextValue }));
    setErrorMap((prev) => {
      if (!prev[productId]) return prev;
      const copy = { ...prev };
      delete copy[productId];
      return copy;
    });
  };

  const handleSaveSingle = async (productId: string, overrideQty?: number) => {
    const qty =
      overrideQty !== undefined
        ? overrideQty
        : parseDraftNumber(draftValues[productId] ?? "");

    if (
      overrideQty === undefined &&
      (draftValues[productId] ?? "") === "" &&
      !(savedQuantities[productId] > 0)
    ) {
      setErrorMap((prev) => ({
        ...prev,
        [productId]: "Enter the number of pieces needed (e.g. 50) first.",
      }));
      return;
    }

    setSavingMap((prev) => ({ ...prev, [productId]: true }));
    setErrorMap((prev) => {
      const copy = { ...prev };
      delete copy[productId];
      return copy;
    });

    try {
      const activeId = ensureOrderId();
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: activeId,
          productId,
          quantity: qty,
          customerName,
          customerPhone,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMap((prev) => ({
          ...prev,
          [productId]: data.error || "Could not save quantity.",
        }));
        return;
      }

      setSavedQuantities(data.order.quantities);
      setUpdatedAt(data.order.updatedAt);
      if (data.order.storageMode) setStorageMode(data.order.storageMode);

      setJustSavedMap((prev) => ({ ...prev, [productId]: true }));
      setTimeout(() => {
        setJustSavedMap((prev) => ({ ...prev, [productId]: false }));
      }, 2200);

      const productName =
        products.find((p) => p.id === productId)?.name ?? "Product";
      showToast(
        qty > 0
          ? `Saved ${qty.toLocaleString()} pcs for ${productName}`
          : `Cleared quantity for ${productName}`
      );
    } catch {
      setErrorMap((prev) => ({
        ...prev,
        [productId]: "Network error while saving.",
      }));
    } finally {
      setSavingMap((prev) => ({ ...prev, [productId]: false }));
    }
  };

  const unsavedCount = useMemo(() => {
    return products.filter((p) => {
      const draftQty = parseDraftNumber(draftValues[p.id] ?? "");
      const savedQty = savedQuantities[p.id] ?? 0;
      return draftQty !== savedQty;
    }).length;
  }, [products, draftValues, savedQuantities]);

  const handleSaveAll = async () => {
    setIsSavingAll(true);
    try {
      const nextQuantities: Record<string, number> = {};
      for (const product of products) {
        nextQuantities[product.id] = parseDraftNumber(
          draftValues[product.id] ?? ""
        );
      }

      const activeId = ensureOrderId();
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: activeId,
          quantities: nextQuantities,
          customerName,
          customerPhone,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not save all quantities.");
        return;
      }
      setSavedQuantities(data.order.quantities);
      setUpdatedAt(data.order.updatedAt);
      if (data.order.storageMode) setStorageMode(data.order.storageMode);
      showToast("All quantities saved!");
    } catch {
      showToast("Network error while saving.");
    } finally {
      setIsSavingAll(false);
    }
  };

  const handleSaveCustomerInfo = async (
    nextName: string,
    nextPhone: string
  ): Promise<boolean> => {
    try {
      const activeId = ensureOrderId();
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: activeId,
          customerName: nextName,
          customerPhone: nextPhone,
        }),
      });
      if (!res.ok) {
        showToast("Could not save customer details.");
        return false;
      }
      const data = await res.json();
      setCustomerName(data.order.customerName);
      setCustomerPhone(data.order.customerPhone);
      setUpdatedAt(data.order.updatedAt);
      showToast("Customer details saved!");
      return true;
    } catch {
      showToast("Network error while saving details.");
      return false;
    }
  };

  const totalProductsSaved = useMemo(
    () =>
      products.filter((product) => (savedQuantities[product.id] ?? 0) > 0)
        .length,
    [products, savedQuantities]
  );

  const totalPiecesSaved = useMemo(
    () =>
      products.reduce(
        (sum, product) => sum + (savedQuantities[product.id] ?? 0),
        0
      ),
    [products, savedQuantities]
  );

  const currentSlideProduct = products[activeSlide] ?? null;

  return (
    <div className="min-h-screen pb-24">
      {/* Minimal Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-1.5 sm:gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-xs font-extrabold text-white sm:h-8 sm:w-8 sm:text-sm">
              A
            </div>
            <h1 className="whitespace-nowrap text-xs font-bold tracking-tight text-stone-900 sm:text-lg sm:font-extrabold">
              Aicha Shop
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl border border-stone-200 bg-stone-100 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  viewMode === "list"
                    ? "bg-white text-stone-900 shadow-sm"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>List</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("slider")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  viewMode === "slider"
                    ? "bg-white text-stone-900 shadow-sm"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                <GalleryHorizontal className="h-3.5 w-3.5" />
                <span>Slider</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsSummaryOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700"
            >
              <PackageCheck className="h-3.5 w-3.5" />
              <span>{totalPiecesSaved.toLocaleString()} pcs</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pt-4 sm:px-6 sm:pt-6">
        {viewMode === "slider" && currentSlideProduct ? (
          /* SLIDER VIEW */
          <section className="space-y-4">
            <div className="overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm">
              <div className="grid grid-cols-1 lg:grid-cols-12">
                <div className="relative bg-stone-50 lg:col-span-7">
                  <div className="relative">
                    <ProductImageBox
                      product={currentSlideProduct}
                      onZoom={() => setZoomedProduct(currentSlideProduct)}
                      aspectClass="h-[300px] sm:h-[420px]"
                    />

                    {products.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setActiveSlide(
                              (prev) =>
                                (prev - 1 + products.length) % products.length
                            )
                          }
                          aria-label="Previous product"
                          className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-stone-900/80 p-2.5 text-white shadow-lg ring-2 ring-white/80 backdrop-blur-sm transition hover:bg-stone-900 active:scale-95"
                        >
                          <ChevronLeft className="h-5 w-5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setActiveSlide(
                              (prev) => (prev + 1) % products.length
                            )
                          }
                          aria-label="Next product"
                          className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-stone-900/80 p-2.5 text-white shadow-lg ring-2 ring-white/80 backdrop-blur-sm transition hover:bg-stone-900 active:scale-95"
                        >
                          <ChevronRight className="h-5 w-5" />
                        </button>
                      </>
                    )}
                  </div>

                  {products.length > 1 && (
                    <div className="flex items-center justify-between border-t border-stone-200 bg-white px-4 py-3">
                      <button
                        type="button"
                        onClick={() =>
                          setActiveSlide(
                            (prev) =>
                              (prev - 1 + products.length) % products.length
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-stone-800 active:scale-95"
                      >
                        <ChevronLeft className="h-4 w-4" />
                        Prev
                      </button>
                      <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-bold text-stone-700">
                        {activeSlide + 1} / {products.length}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveSlide((prev) => (prev + 1) % products.length)
                        }
                        className="inline-flex items-center gap-1 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700 active:scale-95"
                      >
                        Next
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-col justify-between p-4 sm:p-5 lg:col-span-5">
                  <div className="space-y-1">
                    <h2 className="text-sm font-bold text-stone-900 sm:text-base">
                      {currentSlideProduct.name}
                    </h2>
                  </div>

                  <div className="mt-3 border-t border-stone-100 pt-3">
                    <QuantityControl
                      productId={currentSlideProduct.id}
                      draftValue={draftValues[currentSlideProduct.id] ?? ""}
                      savedQuantity={
                        savedQuantities[currentSlideProduct.id] ?? 0
                      }
                      isSaving={Boolean(savingMap[currentSlideProduct.id])}
                      justSaved={Boolean(justSavedMap[currentSlideProduct.id])}
                      errorMessage={errorMap[currentSlideProduct.id]}
                      onChangeDraft={handleChangeDraft}
                      onSave={handleSaveSingle}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Thumbnail strip */}
            <div className="flex gap-2.5 overflow-x-auto pb-2">
              {products.map((product, index) => {
                const isSelected = index === activeSlide;
                const savedQty = savedQuantities[product.id] ?? 0;
                return (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => setActiveSlide(index)}
                    className={`relative flex w-28 shrink-0 flex-col overflow-hidden rounded-2xl border bg-white text-left transition sm:w-32 ${
                      isSelected
                        ? "border-brand-600 ring-2 ring-brand-200"
                        : "border-stone-200 hover:border-stone-300"
                    }`}
                  >
                    <div className="relative h-20 w-full bg-stone-50">
                      <img
                        src={product.imageUrl}
                        alt={product.name}
                        className="h-full w-full object-cover"
                      />
                      {savedQty > 0 && (
                        <span className="absolute right-1.5 top-1.5 rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white shadow">
                          {savedQty}
                        </span>
                      )}
                    </div>
                    <div className="p-1.5">
                      <p className="truncate text-[11px] font-semibold text-stone-800">
                        {product.name}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        ) : (
          /* MOBILE-FIRST LIST / GRID VIEW */
          <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => (
              <article
                key={product.id}
                className="flex flex-col overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm"
              >
                <ProductImageBox
                  product={product}
                  onZoom={() => setZoomedProduct(product)}
                />

                <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                  <h2 className="mb-2.5 text-sm font-bold text-stone-900 sm:text-base">
                    {product.name}
                  </h2>

                  <QuantityControl
                    productId={product.id}
                    draftValue={draftValues[product.id] ?? ""}
                    savedQuantity={savedQuantities[product.id] ?? 0}
                    isSaving={Boolean(savingMap[product.id])}
                    justSaved={Boolean(justSavedMap[product.id])}
                    errorMessage={errorMap[product.id]}
                    onChangeDraft={handleChangeDraft}
                    onSave={handleSaveSingle}
                  />
                </div>
              </article>
            ))}
          </section>
        )}
      </main>

      {/* Sticky Bottom Action Bar */}
      {products.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
            <div className="flex items-center gap-2 text-xs sm:text-sm">
              <span className="font-bold text-stone-900">
                {totalPiecesSaved.toLocaleString()} pcs saved
              </span>
              <span className="hidden text-stone-400 sm:inline">•</span>
              <span className="hidden text-xs text-stone-500 sm:inline">
                {totalProductsSaved} / {products.length} products
              </span>
              {unsavedCount > 0 && (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                  {unsavedCount} unsaved
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {unsavedCount > 0 && (
                <button
                  type="button"
                  onClick={handleSaveAll}
                  disabled={isSavingAll}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-60"
                >
                  <SaveAll className="h-3.5 w-3.5" />
                  {isSavingAll ? "Saving…" : `Save All (${unsavedCount})`}
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsSummaryOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 transition hover:bg-stone-50"
              >
                <PackageCheck className="h-3.5 w-3.5 text-emerald-600" />
                Summary
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Zoom Lightbox */}
      {zoomedProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/85 p-3 backdrop-blur-sm"
          onClick={() => setZoomedProduct(null)}
        >
          <div
            className="relative max-h-[90vh] w-full max-w-2xl overflow-hidden rounded-2xl bg-white p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setZoomedProduct(null)}
              aria-label="Close preview"
              className="absolute right-4 top-4 z-10 rounded-full bg-stone-900/75 p-2 text-white hover:bg-stone-900"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={zoomedProduct.imageUrl}
              alt={zoomedProduct.name}
              className="mx-auto max-h-[75vh] w-auto rounded-xl object-contain"
            />
            <p className="px-2 pt-2 text-center text-sm font-bold text-stone-800">
              {zoomedProduct.name}
            </p>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-16 right-4 z-50 rounded-xl bg-stone-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg sm:right-6">
          {toast}
        </div>
      )}

      {/* Order Summary Modal */}
      <OrderSummaryModal
        isOpen={isSummaryOpen}
        orderId={orderId}
        products={products}
        savedQuantities={savedQuantities}
        customerName={customerName}
        customerPhone={customerPhone}
        updatedAt={updatedAt}
        storageMode={storageMode}
        onSaveCustomerInfo={handleSaveCustomerInfo}
        onClose={() => setIsSummaryOpen(false)}
      />
    </div>
  );
}
