"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

export interface FilterPillProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  icon?: ReactNode;
  label?: string;
  count?: number | string;
}

export function FilterPill({
  active = false,
  icon,
  label,
  count,
  type = "button",
  className = "",
  children,
  ...props
}: FilterPillProps) {
  return (
    <button
      type={type}
      aria-pressed={active}
      data-active={active ? "true" : "false"}
      className={`inline-flex items-center justify-center gap-1.5 h-[34px] px-[13px] rounded-full text-[12px] font-semibold tracking-[-0.01em] whitespace-nowrap cursor-pointer border transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red/50 active:scale-[0.97] ${
        active
          ? "bg-foreground text-background border-transparent shadow-[0_3px_8px_rgba(74,62,54,0.11),inset_0_1px_0_rgba(255,255,255,0.2)] dark:shadow-[0_3px_10px_rgba(12,10,9,0.30),inset_0_1px_0_rgba(255,255,255,0.18)]"
          : "bg-glass text-muted border-glass-border backdrop-blur-[14px] backdrop-saturate-[150%] shadow-[var(--glass-shadow-sm),0_0_0_1px_var(--glass-ring),inset_0_1px_0_var(--glass-inset)] hover:text-foreground hover:bg-glass-strong"
      } ${className}`}
      {...props}
    >
      {icon ? (
        <span className="inline-flex items-center justify-center shrink-0">
          {icon}
        </span>
      ) : null}
      <span>{children ?? label}</span>
      {count !== undefined ? (
        <span
          className={`font-mono text-[10px] font-bold tabular-nums px-1.5 py-0.5 rounded-full leading-none ${
            active
              ? "bg-background/20 text-background"
              : "bg-pill text-muted"
          }`}
        >
          {count}
        </span>
      ) : null}
    </button>
  );
}
