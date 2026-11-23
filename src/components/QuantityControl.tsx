"use client";

import React from "react";
import { Check, Minus, Plus, Send } from "lucide-react";
import type { Translations } from "@/lib/i18n";

const QUICK_PRESETS = [10, 25, 50, 100, 200];

interface QuantityControlProps {
  productId: string;
  t: Translations;
  draftValue: string;
  sentQuantity: number;
  isSubmitting: boolean;
  errorMessage?: string;
  onChangeDraft: (productId: string, nextValue: string) => void;
  onSubmit: () => void;
}

export function sanitizeNumericInput(raw: string): string {
  const digitsOnly = raw.replace(/\D/g, "");
  if (digitsOnly === "") return "";
  return digitsOnly.replace(/^0+(?=\d)/, "");
}

export function parseDraftNumber(draft: string): number {
  if (!draft) return 0;
  const parsed = Number.parseInt(draft, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export default function QuantityControl({
  productId,
  t,
  draftValue,
  sentQuantity,
  isSubmitting,
  errorMessage,
  onChangeDraft,
  onSubmit,
}: QuantityControlProps) {
  const numericQty = parseDraftNumber(draftValue);
  const sliderMax = Math.max(500, Math.ceil((numericQty || 1) / 100) * 100);
  const sliderPercent = Math.min(100, Math.round((numericQty / sliderMax) * 100));

  const handleStep = (delta: number) => {
    const next = Math.max(0, numericQty + delta);
    onChangeDraft(productId, next === 0 ? "" : String(next));
  };

  return (
    <div className="space-y-3.5">
      {/* Label + status */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={`qty-input-${productId}`}
          className="text-[11px] font-semibold uppercase tracking-wider text-stone-500"
        >
          {t.piecesNeeded}
        </label>
        {sentQuantity > 0 && numericQty === 0 ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
            <Check className="h-3.5 w-3.5" />
            {t.sent} : {sentQuantity.toLocaleString()} {t.pcs}
          </span>
        ) : null}
      </div>

      {/* Mobile-friendly numbers-only input + stepper */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
        <div className="flex flex-1 items-center overflow-hidden rounded-xl border border-stone-300 bg-white shadow-sm focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-200">
          <button
            type="button"
            onClick={() => handleStep(-1)}
            disabled={numericQty <= 0}
            aria-label={t.decrease}
            className="flex h-12 w-12 shrink-0 items-center justify-center border-r border-stone-200 text-stone-600 transition hover:bg-stone-50 active:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-40 sm:h-11 sm:w-10"
          >
            <Minus className="h-4 w-4" />
          </button>

          <input
            id={`qty-input-${productId}`}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            placeholder={t.placeholder}
            value={draftValue}
            onChange={(e) =>
              onChangeDraft(productId, sanitizeNumericInput(e.target.value))
            }
            onKeyDown={(e) => {
              if (e.key === "Enter" && numericQty > 0) {
                e.preventDefault();
                onSubmit();
              }
            }}
            className="h-12 w-full min-w-0 bg-transparent px-3 text-center text-lg font-bold text-stone-900 placeholder:font-normal placeholder:text-stone-300 focus:outline-none sm:h-11"
          />

          <span className="pr-2.5 text-xs font-medium text-stone-400 select-none">
            {t.pcs}
          </span>

          <button
            type="button"
            onClick={() => handleStep(1)}
            aria-label={t.increase}
            className="flex h-12 w-12 shrink-0 items-center justify-center border-l border-stone-200 text-stone-600 transition hover:bg-stone-50 active:bg-stone-100 sm:h-11 sm:w-10"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={onSubmit}
          disabled={numericQty <= 0 || isSubmitting}
          className="inline-flex h-12 w-full shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 sm:h-11 sm:w-auto"
        >
          <Send className="h-4 w-4" />
          <span>{isSubmitting ? t.sending : t.submit}</span>
        </button>

      </div>

      {/* Synchronized quantity slider */}
      <div className="space-y-1.5 pt-1">
        <input
          type="range"
          min={0}
          max={sliderMax}
          step={1}
          value={numericQty}
          aria-label={t.sliderLabel}
          onChange={(e) => {
            const val = Number.parseInt(e.target.value, 10);
            onChangeDraft(productId, val === 0 ? "" : String(val));
          }}
          style={{
            background: `linear-gradient(to right, #c74f29 0%, #c74f29 ${sliderPercent}%, #e7e5e4 ${sliderPercent}%, #e7e5e4 100%)`,
          }}
          className="quantity-slider w-full"
        />
        <div className="flex justify-between text-[11px] font-medium text-stone-400">
          <span>0</span>
          <span>{Math.round(sliderMax / 4)}</span>
          <span>{Math.round(sliderMax / 2)}</span>
          <span>{Math.round((sliderMax * 3) / 4)}</span>
          <span>{sliderMax} {t.pcs}</span>
        </div>
      </div>

      {/* Quick piece chips */}
      <div className="flex flex-wrap items-center gap-1.5">
        {QUICK_PRESETS.map((preset) => {
          const isActive = numericQty === preset;
          return (
            <button
              key={preset}
              type="button"
              onClick={() => onChangeDraft(productId, String(preset))}
              className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-semibold transition ${
                isActive
                  ? "bg-brand-600 text-white shadow-sm"
                  : "bg-stone-100 text-stone-700 hover:bg-brand-100 hover:text-brand-800"
              }`}
            >
              {preset} {t.pcs}
            </button>
          );
        })}

        {numericQty > 0 && (
          <button
            type="button"
            onClick={() => onChangeDraft(productId, "")}
            className="ml-auto min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-medium text-stone-500 transition hover:bg-rose-50 hover:text-rose-700"
          >
            {t.clear}
          </button>
        )}
      </div>


      {errorMessage && (
        <p className="text-xs font-medium text-rose-600">{errorMessage}</p>
      )}
    </div>
  );
}
