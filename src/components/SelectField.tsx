"use client";

import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { WalletIcon } from "@/components/WalletIcon";
import type { WalletKind } from "@/lib/wallets";

export interface SelectOption {
  value: string;
  label: string;
  color?: string;
  walletKind?: WalletKind;
  meta?: string;
  muted?: boolean;
}

interface SelectFieldProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  surface?: "background" | "surface";
  compact?: boolean;
}

export function SelectField({
  id,
  value,
  onChange,
  options,
  placeholder = "Seleccionar...",
  ariaLabel,
  surface = "background",
  compact = false,
}: SelectFieldProps) {
  const [open, setOpen] = useState(false);

  const selected = options.find((opt) => opt.value === value) ?? null;
  const triggerBg = surface === "surface" ? "bg-surface" : "bg-background";
  const panelBg = surface === "surface" ? "bg-surface" : "bg-background";

  function handleSelect(nextValue: string) {
    onChange(nextValue);
    setOpen(false);
  }

  return (
    <div className="space-y-1.5">
      <button
        id={id}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        className={`w-full ${compact ? "h-10 px-3" : "h-11 px-3.5"} rounded-xl ${triggerBg} border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-red/40 ${
          open ? "border-brand-red" : "border-border hover:border-foreground/30"
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          {selected?.walletKind ? (
            <span className="inline-flex items-center gap-1.5 shrink-0">
              {selected.color ? (
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: selected.color }}
                />
              ) : null}
              <WalletIcon
                kind={selected.walletKind}
                className="h-4 w-4 text-foreground shrink-0"
              />
            </span>
          ) : selected?.color ? (
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full shrink-0"
              style={{ backgroundColor: selected.color }}
            />
          ) : null}

          <span
            className={`truncate ${compact ? "text-xs" : "text-sm"} font-medium ${
              selected && !selected.muted ? "text-foreground" : "text-muted"
            }`}
          >
            {selected ? selected.label : placeholder}
          </span>
        </span>

        <span className="flex items-center gap-2 shrink-0">
          {selected?.meta ? (
            <span className="text-xs font-medium tabular-nums text-muted">
              {selected.meta}
            </span>
          ) : null}
          <ChevronDown
            className={`h-4 w-4 text-muted shrink-0 transition-transform ${
              open ? "rotate-180" : ""
            }`}
          />
        </span>
      </button>

      {open ? (
        <div
          role="listbox"
          aria-label={ariaLabel ?? placeholder}
          onTouchStart={(e) => e.stopPropagation()}
          className={`animate-grow-up rounded-2xl ${panelBg} border border-border p-1.5 shadow-sm max-h-56 overflow-y-auto overscroll-y-contain space-y-0.5`}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value || "__empty__"}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => handleSelect(opt.value)}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-left text-xs font-medium transition-colors cursor-pointer ${
                  isSelected
                    ? "bg-foreground text-background"
                    : opt.muted
                      ? "text-muted hover:bg-pill hover:text-foreground"
                      : "text-foreground hover:bg-pill"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  {opt.walletKind ? (
                    <span className="inline-flex items-center gap-1.5 shrink-0">
                      {opt.color ? (
                        <span
                          aria-hidden="true"
                          className={`h-2 w-2 rounded-full shrink-0 ${
                            isSelected ? "ring-1 ring-background/40" : ""
                          }`}
                          style={{ backgroundColor: opt.color }}
                        />
                      ) : null}
                      <WalletIcon kind={opt.walletKind} className="h-3.5 w-3.5 shrink-0" />
                    </span>
                  ) : opt.color ? (
                    <span
                      aria-hidden="true"
                      className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                        isSelected ? "ring-1 ring-background/40" : ""
                      }`}
                      style={{ backgroundColor: opt.color }}
                    />
                  ) : null}
                  <span className="truncate">{opt.label}</span>
                </span>

                <span className="flex items-center gap-2 shrink-0">
                  {opt.meta ? (
                    <span
                      className={`text-[11px] tabular-nums ${
                        isSelected ? "text-background/75" : "text-muted"
                      }`}
                    >
                      {opt.meta}
                    </span>
                  ) : null}
                  {isSelected ? <Check className="h-3.5 w-3.5 shrink-0" /> : null}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
