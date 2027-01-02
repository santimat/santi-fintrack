"use client";

import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";

export type GlassSelectRowAccent = "blue" | "red" | "income" | "neutral";

export interface GlassSelectRowProps {
  id?: string;
  label: string;
  value: string;
  meta?: string;
  icon?: ReactNode;
  accent?: GlassSelectRowAccent;
  accentColor?: string;
  onClick?: () => void;
  disabled?: boolean;
  expanded?: boolean;
  className?: string;
}

const ACCENT_CLASSES: Record<GlassSelectRowAccent, string> = {
  blue: "bg-tag-blue text-on-accent",
  red: "bg-brand-red text-on-accent",
  income: "bg-income text-on-accent",
  neutral: "bg-pill text-foreground",
};

export function GlassSelectRow({
  id,
  label,
  value,
  meta,
  icon,
  accent = "blue",
  accentColor,
  onClick,
  disabled = false,
  expanded,
  className = "",
}: GlassSelectRowProps) {
  return (
    <button
      id={id}
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-expanded={expanded}
      className={`flex items-center justify-between gap-3 w-full px-3 py-2.5 rounded-[14px] bg-glass-strong border border-glass-border shadow-[0_2px_8px_rgba(74,62,54,0.05),0_0_0_1px_var(--glass-ring),inset_0_1px_0_var(--glass-inset)] text-foreground cursor-pointer transition-[transform,translate,scale,box-shadow,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:shadow-[0_4px_12px_rgba(74,62,54,0.08),0_0_0_1px_var(--glass-ring-hover),inset_0_1px_0_var(--glass-inset-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red/50 disabled:opacity-55 disabled:pointer-events-none ${
        expanded ? "border-brand-red" : ""
      } ${className}`}
    >
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        {icon ? (
          <span
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] overflow-hidden ${
              accentColor ? "text-[#FFFBF7]" : ACCENT_CLASSES[accent]
            }`}
            style={accentColor ? { backgroundColor: accentColor } : undefined}
          >
            {icon}
          </span>
        ) : null}
        <div className="flex flex-col gap-px min-w-0 text-left">
          <span className="text-[10px] font-semibold uppercase tracking-[0.05em] text-muted leading-tight">
            {label}
          </span>
          <span className="text-[13px] font-semibold text-foreground truncate leading-snug">
            {value}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {meta ? (
          <span className="font-mono text-[12px] font-semibold text-muted tabular-nums">
            {meta}
          </span>
        ) : null}
        <ChevronDown
          className={`h-[15px] w-[15px] text-muted shrink-0 transition-transform duration-200 ${
            expanded ? "rotate-180" : ""
          }`}
          strokeWidth={2}
        />
      </div>
    </button>
  );
}
