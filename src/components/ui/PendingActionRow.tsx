"use client";

import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";

export type PendingActionTone = "income" | "warning";

export interface PendingActionRowProps {
  icon: ReactNode;
  title: string;
  badge?: string;
  meta: string;
  amount: string;
  tone?: PendingActionTone;
  onSkip?: () => void;
  onConfirm?: () => void;
  skipLabel?: string;
  confirmLabel?: string;
  loading?: boolean;
  className?: string;
}

export function PendingActionRow({
  icon,
  title,
  badge,
  meta,
  amount,
  tone = "income",
  onSkip,
  onConfirm,
  skipLabel = "Omitir",
  confirmLabel = "Confirmar",
  loading = false,
  className = "",
}: PendingActionRowProps) {
  const isWarning = tone === "warning";

  return (
    <div
      data-tone={tone}
      className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3 rounded-[var(--radius-lg)] bg-glass border border-glass-border backdrop-blur-[20px] backdrop-saturate-[160%] shadow-[var(--glass-shadow-md),0_0_0_1px_var(--glass-ring),inset_0_1.5px_0_var(--glass-inset)] ${className}`}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <span
          className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-sm)] ${
            isWarning
              ? "bg-warning-soft text-warning"
              : "bg-income-soft text-income"
          }`}
        >
          {icon}
        </span>

        <div className="flex flex-col gap-0.5 min-w-0">
          <div className="flex items-center gap-[7px] min-w-0">
            <span className="text-[13px] font-semibold text-foreground truncate">
              {title}
            </span>
            {badge ? (
              <span
                className={`text-[10px] font-bold px-[7px] py-0.5 rounded-full shrink-0 ${
                  isWarning
                    ? "bg-warning-soft text-warning"
                    : "bg-income-soft text-income"
                }`}
              >
                {badge}
              </span>
            ) : null}
          </div>
          <span className="text-[11px] text-muted truncate">{meta}</span>
        </div>
      </div>

      <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
        <span className="font-mono text-[13px] font-bold text-income tabular-nums sm:mr-1">
          {amount}
        </span>

        <div className="flex items-center gap-2 shrink-0">
          {onSkip ? (
            <button
              type="button"
              onClick={onSkip}
              disabled={loading}
              className="h-8 px-3 rounded-[var(--radius-sm)] border border-border bg-glass-subtle text-muted text-[11px] font-semibold hover:text-foreground hover:bg-pill transition-all duration-180 cursor-pointer disabled:opacity-50"
            >
              {skipLabel}
            </button>
          ) : null}
          {onConfirm ? (
            <button
              type="button"
              onClick={onConfirm}
              disabled={loading}
              className="h-8 px-[13px] rounded-[var(--radius-sm)] bg-income text-[#FFFBF7] text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 shadow-[0_2px_8px_rgba(30,107,69,0.16)] hover:opacity-92 hover:-translate-y-px active:scale-[0.97] transition-all duration-180 cursor-pointer disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : null}
              <span>{confirmLabel}</span>
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
