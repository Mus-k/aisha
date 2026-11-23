"use client";

import React from "react";
import { Check, Minus, Plus } from "lucide-react";

const QUICK_PRESETS = [10, 25, 50, 100, 200];

interface QuantityControlProps {
  productId: string;
  draftValue: string;
  onChangeDraft: (productId: string, nextValue: string) => void;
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
  draftValue,
  onChangeDraft,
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
          Pieces Needed (Numbers Only)
        </label>
        {numericQty > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
            <Check className="h-3.5 w-3.5" />
            Added: {numericQty.toLocaleString()} pcs
          </span>
        ) : (
          <span className="text-xs text-stone-400">Not ordered yet</span>
        )}
      </div>

      {/* Mobile-friendly numbers-only input + stepper */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
        <div className="flex flex-1 items-center overflow-hidden rounded-xl border border-stone-300 bg-white shadow-sm focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-200">
          <button
            type="button"
            onClick={() => handleStep(-1)}
            disabled={numericQty <= 0}
            aria-label="Decrease pieces"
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
            placeholder="e.g. 50"
            value={draftValue}
            onChange={(e) =>
              onChangeDraft(productId, sanitizeNumericInput(e.target.value))
            }
            className="h-12 w-full min-w-0 bg-transparent px-3 text-center text-lg font-bold text-stone-900 placeholder:font-normal placeholder:text-stone-300 focus:outline-none sm:h-11"
          />

          <span className="pr-2.5 text-xs font-medium text-stone-400 select-none">
            pcs
          </span>

          <button
            type="button"
            onClick={() => handleStep(1)}
            aria-label="Increase pieces"
            className="flex h-12 w-12 shrink-0 items-center justify-center border-l border-stone-200 text-stone-600 transition hover:bg-stone-50 active:bg-stone-100 sm:h-11 sm:w-10"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

      </div>

      {/* Synchronized quantity slider */}
      <div className="space-y-1.5 pt-1">
        <input
          type="range"
          min={0}
          max={sliderMax}
          step={1}
          value={numericQty}
          aria-label="Slide to choose number of pieces"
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
          <span>{sliderMax} pcs</span>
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
              {preset} pcs
            </button>
          );
        })}

        {numericQty > 0 && (
          <button
            type="button"
            onClick={() => onChangeDraft(productId, "")}
            className="ml-auto min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-medium text-stone-500 transition hover:bg-rose-50 hover:text-rose-700"
          >
            Clear
          </button>
        )}
      </div>

    </div>
  );
}
