"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Loader2 } from "lucide-react";

export type GlassButtonTone =
  | "primary"
  | "glass"
  | "danger"
  | "warning"
  | "soft-red"
  | "soft-income";

export type GlassButtonSize = "sm" | "md";

export interface GlassButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: GlassButtonTone;
  size?: GlassButtonSize;
  icon?: ReactNode;
  label?: string;
  loading?: boolean;
  fullWidth?: boolean;
}

const SIZE_CLASSES: Record<GlassButtonSize, string> = {
  sm: "h-[34px] px-[13px] text-[12px] gap-1.5",
  md: "h-10 px-4 text-[13px] gap-2",
};

const TONE_CLASSES: Record<GlassButtonTone, string> = {
  primary:
    "bg-foreground text-background border-transparent shadow-[0_3px_10px_rgba(74,62,54,0.12),inset_0_1px_0_rgba(255,255,255,0.22)] hover:bg-ink-soft hover:shadow-[0_5px_12px_rgba(74,62,54,0.14),inset_0_1px_0_rgba(255,255,255,0.28)] dark:shadow-[0_3px_10px_rgba(12,10,9,0.30),inset_0_1px_0_rgba(255,255,255,0.2)]",
  glass:
    "bg-glass-strong text-foreground border-glass-border backdrop-blur-[16px] backdrop-saturate-[160%] shadow-[var(--glass-shadow-sm),0_0_0_1px_var(--glass-ring),inset_0_1px_0_var(--glass-inset)] hover:bg-surface hover:shadow-[var(--glass-shadow-md),0_0_0_1px_var(--glass-ring-hover),inset_0_1px_0_var(--glass-inset-strong)]",
  danger:
    "bg-brand-red text-on-accent border-[rgba(138,27,27,0.28)] shadow-[0_3px_10px_rgba(168,35,35,0.18),inset_0_1px_0_rgba(255,255,255,0.22)] hover:bg-brand-red-hover hover:shadow-[0_5px_12px_rgba(168,35,35,0.22),inset_0_1px_0_rgba(255,255,255,0.26)]",
  warning:
    "bg-warning text-on-accent border-[rgba(146,84,12,0.24)] shadow-[0_3px_10px_rgba(184,110,20,0.16),inset_0_1px_0_rgba(255,255,255,0.24)] hover:opacity-95",
  "soft-red":
    "bg-brand-red-soft text-brand-red border-[rgba(168,35,35,0.14)] hover:opacity-90",
  "soft-income":
    "bg-income-soft text-income border-[rgba(30,107,69,0.16)] hover:opacity-90",
};

export function GlassButton({
  tone = "primary",
  size = "md",
  icon,
  label,
  loading = false,
  fullWidth = false,
  disabled,
  type = "button",
  className = "",
  children,
  ...props
}: GlassButtonProps) {
  const hasExplicitDisplay = /(^|\s)(hidden|flex|inline-flex|block|inline-block|grid)(\s|$)/.test(
    className
  );

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`${hasExplicitDisplay ? "" : "inline-flex"} items-center justify-center rounded-full border font-semibold tracking-[-0.01em] whitespace-nowrap cursor-pointer transition-[transform,translate,scale,background-color,box-shadow,border-color,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-px active:scale-[0.97] disabled:opacity-55 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red/50 ${SIZE_CLASSES[size]} ${TONE_CLASSES[tone]} ${fullWidth ? "w-full" : ""} ${className}`}
      {...props}
    >
      {loading ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
      ) : icon ? (
        <span className="inline-flex items-center justify-center shrink-0">
          {icon}
        </span>
      ) : null}
      {children ?? (label ? <span>{label}</span> : null)}
    </button>
  );
}
