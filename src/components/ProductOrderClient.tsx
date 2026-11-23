"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  GalleryHorizontal,
  LayoutGrid,
  Maximize2,
  X,
} from "lucide-react";
import type { ProductItem } from "@/lib/storage";
import {
  DEFAULT_LANG,
  LANG_STORAGE_KEY,
  TRANSLATIONS,
  type Lang,
} from "@/lib/i18n";
import { PRODUCT_NAMES_FR } from "@/lib/product-names-fr";
import QuantityControl, { parseDraftNumber } from "./QuantityControl";

interface ProductOrderClientProps {
  initialProducts: ProductItem[];
}

type ViewMode = "slider" | "list";

const CART_STORAGE_KEY = "aicha_cart";

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

interface ProductImageBoxProps {
  product: ProductItem;
  onZoom: () => void;
  zoomLabel: string;
  aspectClass?: string;
}

function ProductImageBox({
  product,
  onZoom,
  zoomLabel,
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
        aria-label={`${zoomLabel} ${product.name}`}
        className="absolute right-3 top-3 rounded-full bg-white/90 p-2 text-stone-700 shadow-sm backdrop-blur-sm transition hover:bg-white"
      >
        <Maximize2 className="h-4 w-4" />
      </button>
    </div>
  );
}

export default function ProductOrderClient({
  initialProducts,
}: ProductOrderClientProps) {
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [hydrated, setHydrated] = useState(false);
  const [lang, setLang] = useState<Lang>(DEFAULT_LANG);
  const t = TRANSLATIONS[lang];

  // Show French product names when the page is in French.
  const products = useMemo<ProductItem[]>(
    () =>
      lang === "fr"
        ? initialProducts.map((p) => ({
            ...p,
            name: PRODUCT_NAMES_FR[p.id] ?? p.nameFr ?? p.name,
          }))
        : initialProducts,
    [initialProducts, lang]
  );

  const changeLang = (next: Lang) => {
    setLang(next);
    writeStorage(LANG_STORAGE_KEY, next);
  };

  useEffect(() => {
    const stored = readStorage<string>(LANG_STORAGE_KEY, DEFAULT_LANG);
    if (stored === "fr" || stored === "en") setLang(stored);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [activeSlide, setActiveSlide] = useState(0);

  const [zoomedProduct, setZoomedProduct] = useState<ProductItem | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<{
    productId: string;
    message: string;
  } | null>(null);
  const [sentQuantities, setSentQuantities] = useState<Record<string, number>>(
    {}
  );

  // Restore quantities typed earlier in this browser (survives a refresh).
  useEffect(() => {
    const knownIds = new Set(initialProducts.map((p) => p.id));
    const storedCart = readStorage<Record<string, string>>(CART_STORAGE_KEY, {});
    const cleanCart: Record<string, string> = {};
    for (const [id, value] of Object.entries(storedCart)) {
      if (knownIds.has(id) && typeof value === "string" && /^\d+$/.test(value)) {
        cleanCart[id] = value;
      }
    }
    setDraftValues(cleanCart);

    setHydrated(true);
  }, [initialProducts]);

  useEffect(() => {
    if (hydrated) writeStorage(CART_STORAGE_KEY, draftValues);
  }, [draftValues, hydrated]);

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

  const handleChangeDraft = (productId: string, nextValue: string) => {
    setDraftValues((prev) => {
      const copy = { ...prev };
      if (nextValue === "") delete copy[productId];
      else copy[productId] = nextValue;
      return copy;
    });
    setSubmitError(null);
    setSentQuantities((prev) => {
      if (!(productId in prev)) return prev;
      const copy = { ...prev };
      delete copy[productId];
      return copy;
    });
  };

  const cartQuantities = useMemo(() => {
    const result: Record<string, number> = {};
    for (const product of products) {
      const qty = parseDraftNumber(draftValues[product.id] ?? "");
      if (qty > 0) result[product.id] = qty;
    }
    return result;
  }, [products, draftValues]);

  const totalProductsInCart = Object.keys(cartQuantities).length;

  // Sends every quantity currently entered as one new order.
  const handleSubmitOrder = async (fromProductId: string) => {
    if (isSubmitting || totalProductsInCart === 0) return;
    setIsSubmitting(true);
    setSubmitError(null);
    const fail = (message: string) =>
      setSubmitError({ productId: fromProductId, message });
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quantities: cartQuantities }),
      });
      if (!res.ok) {
        fail(t.submitError);
        return;
      }
      setSentQuantities(cartQuantities);
      setDraftValues({});
    } catch {
      fail(t.networkError);
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentSlideProduct = products[activeSlide] ?? null;

  return (
    <div className="min-h-screen pb-10">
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
            <div
              role="group"
              aria-label={t.switchLanguage}
              className="inline-flex rounded-xl border border-stone-200 bg-stone-100 p-0.5"
            >
              {(["fr", "en"] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => changeLang(code)}
                  aria-pressed={lang === code}
                  className={`rounded-lg px-2 py-1.5 text-xs font-bold uppercase transition ${
                    lang === code
                      ? "bg-white text-stone-900 shadow-sm"
                      : "text-stone-500 hover:text-stone-900"
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>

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
                <span>{t.list}</span>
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
                <span>{t.slider}</span>
              </button>
            </div>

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
 zoomLabel={t.zoom}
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
                          aria-label={t.previousProduct}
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
                          aria-label={t.nextProduct}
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
                        {t.prev}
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
                        {t.next}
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
 t={t}
                      productId={currentSlideProduct.id}
                      draftValue={draftValues[currentSlideProduct.id] ?? ""}
                      sentQuantity={sentQuantities[currentSlideProduct.id] ?? 0}
                      isSubmitting={isSubmitting}
                      errorMessage={
                        submitError?.productId === currentSlideProduct.id
                          ? submitError.message
                          : undefined
                      }
                      onChangeDraft={handleChangeDraft}
                      onSubmit={() => handleSubmitOrder(currentSlideProduct.id)}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Thumbnail strip */}
            <div className="flex gap-2.5 overflow-x-auto pb-2">
              {products.map((product, index) => {
                const isSelected = index === activeSlide;
                const savedQty = cartQuantities[product.id] ?? 0;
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
 zoomLabel={t.zoom}
                  product={product}
                  onZoom={() => setZoomedProduct(product)}
                />

                <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                  <h2 className="mb-2.5 text-sm font-bold text-stone-900 sm:text-base">
                    {product.name}
                  </h2>

                  <QuantityControl
 t={t}
                    productId={product.id}
                    draftValue={draftValues[product.id] ?? ""}
                    sentQuantity={sentQuantities[product.id] ?? 0}
                    isSubmitting={isSubmitting}
                    errorMessage={
                      submitError?.productId === product.id
                        ? submitError.message
                        : undefined
                    }
                    onChangeDraft={handleChangeDraft}
                    onSubmit={() => handleSubmitOrder(product.id)}
                  />
                </div>
              </article>
            ))}
          </section>
        )}
      </main>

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
              aria-label={t.closePreview}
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

    </div>
  );
}
