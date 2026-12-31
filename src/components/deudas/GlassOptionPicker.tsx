"use client";

import { useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import {
  GlassSelectRow,
  type GlassSelectRowAccent,
} from "@/components/ui/GlassSelectRow";
import { WalletIcon } from "@/components/WalletIcon";
import type { WalletKind } from "@/lib/wallets";

export interface GlassPickerOption {
  value: string;
  label: string;
  color?: string;
  walletKind?: WalletKind;
  meta?: string;
  muted?: boolean;
}

interface GlassOptionPickerProps {
  id?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: GlassPickerOption[];
  placeholder?: string;
  accent?: GlassSelectRowAccent;
  icon?: ReactNode;
  disabled?: boolean;
}

export function GlassOptionPicker({
  id,
  label,
  value,
  onChange,
  options,
  placeholder = "Seleccionar...",
  accent = "neutral",
  icon,
  disabled = false,
}: GlassOptionPickerProps) {
  const [open, setOpen] = useState(false);
  const selected = options.find((opt) => opt.value === value) ?? null;

  const resolvedIcon = selected?.walletKind ? (
    <WalletIcon
      kind={selected.walletKind}
      name={selected.label}
      className="h-[15px] w-[15px]"
    />
  ) : (
    icon
  );

  return (
    <div className="space-y-1.5">
      <GlassSelectRow
        id={id}
        label={label}
        value={selected ? selected.label : placeholder}
        meta={selected?.meta}
        icon={resolvedIcon}
        accent={selected?.color ? "blue" : accent}
        accentColor={selected?.color}
        expanded={open}
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
      />

      {open ? (
        <div
          role="listbox"
          aria-label={label}
          onTouchStart={(e) => e.stopPropagation()}
          className="animate-grow-up rounded-[var(--radius-md)] glass-popover p-1.5 max-h-52 overflow-y-auto overscroll-y-contain space-y-0.5"
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value || "__empty__"}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-[var(--radius-sm)] text-left text-xs font-medium transition-colors cursor-pointer ${
                  isSelected
                    ? "bg-foreground text-background"
                    : opt.muted
                      ? "text-muted hover:bg-pill hover:text-foreground"
                      : "text-foreground hover:bg-pill"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  {opt.walletKind ? (
                    <span
                      className={`inline-flex h-5 w-5 items-center justify-center rounded-[5px] shrink-0 overflow-hidden ${
                        isSelected ? "ring-1 ring-background/30" : ""
                      }`}
                      style={
                        opt.color
                          ? { backgroundColor: opt.color, color: "#FFFBF7" }
                          : undefined
                      }
                    >
                      <WalletIcon
                        kind={opt.walletKind}
                        name={opt.label}
                        className="h-3 w-3 shrink-0"
                      />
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
                      className={`font-mono text-[11px] tabular-nums ${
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
