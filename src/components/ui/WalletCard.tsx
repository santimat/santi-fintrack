"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

export type WalletCardAccent = "blue" | "red" | "income" | "charcoal" | "plum";

export interface WalletCardProps {
  name: string;
  kind: string;
  balance: string;
  balanceLabel?: string;
  subbalance?: string;
  available: string;
  totalLabel?: string;
  reserved: string;
  reservedLabel?: string;
  icon: ReactNode;
  accent?: WalletCardAccent;
  accentColor?: string;
  yieldRate?: string;
  yieldProjection?: string;
  showYield?: boolean;
  href?: string;
  onSelect?: () => void;
  onReserve?: () => void;
  onSpend?: () => void;
  reserveLabel?: string;
  spendLabel?: string;
  actions?: ReactNode;
  className?: string;
}

const ACCENT_CLASSES: Record<WalletCardAccent, string> = {
  blue: "bg-tag-blue",
  red: "bg-brand-red",
  income: "bg-income",
  charcoal: "bg-tag-charcoal",
  plum: "bg-tag-plum",
};

export function WalletCard({
  name,
  kind,
  balance,
  balanceLabel = "Libre para gastar",
  subbalance,
  available,
  totalLabel = "Total",
  reserved,
  reservedLabel = "Reservado",
  icon,
  accent = "blue",
  accentColor,
  yieldRate,
  yieldProjection,
  showYield = false,
  href,
  onSelect,
  onReserve,
  onSpend,
  reserveLabel = "Reservar",
  spendLabel = "Gastar",
  actions,
  className = "",
}: WalletCardProps) {
  const headerContent = (
    <>
      <div className="flex items-center gap-[11px] min-w-0">
        <span
          className={`inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[12px] text-[#FFFBF7] shadow-[0_2px_6px_rgba(74,62,54,0.09),inset_0_1px_0_rgba(255,255,255,0.28)] overflow-hidden ${
            accentColor ? "" : ACCENT_CLASSES[accent]
          }`}
          style={accentColor ? { backgroundColor: accentColor } : undefined}
        >
          {icon}
        </span>
        <div className="flex flex-col gap-px min-w-0 text-left">
          <h3 className="text-[15px] font-bold tracking-[-0.015em] text-foreground truncate m-0">
            {name}
          </h3>
          <span className="text-[11px] text-muted truncate">{kind}</span>
        </div>
      </div>
      {href || onSelect ? (
        <ChevronRight
          className="h-4 w-4 text-muted shrink-0"
          strokeWidth={2}
        />
      ) : null}
    </>
  );

  const hasActions = Boolean(actions || onReserve || onSpend);

  return (
    <article
      className={`flex flex-col justify-between flex-1 h-full box-border gap-3.5 p-4 rounded-[var(--radius-xl)] bg-glass border border-glass-border backdrop-blur-[24px] backdrop-saturate-[165%] shadow-[var(--glass-shadow-md),0_0_0_1px_var(--glass-ring),inset_0_1.5px_0_var(--glass-inset)] text-foreground transition-[transform,translate,scale,box-shadow,background-color] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-[3px] hover:bg-glass-strong hover:shadow-[var(--glass-shadow-lg),0_0_0_1px_var(--glass-ring-hover),inset_0_1.5px_0_var(--glass-inset-strong)] ${className}`}
    >
      {href ? (
        <Link
          href={href}
          className="flex items-center justify-between gap-2 no-underline text-inherit rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red"
        >
          {headerContent}
        </Link>
      ) : onSelect ? (
        <button
          type="button"
          onClick={onSelect}
          className="w-full flex items-center justify-between gap-2 cursor-pointer rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red"
        >
          {headerContent}
        </button>
      ) : (
        <div className="flex items-center justify-between gap-2">
          {headerContent}
        </div>
      )}

      <div className="flex flex-col gap-0.5">
        <div className="text-[10px] font-semibold uppercase tracking-[0.05em] text-muted">
          {balanceLabel}
        </div>
        <div className="font-mono text-[22px] font-bold tracking-[-0.03em] tabular-nums leading-[1.15] text-foreground">
          {balance}
        </div>
        {subbalance ? (
          <div className="font-mono text-[12px] font-semibold text-income tabular-nums">
            {subbalance}
          </div>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5 px-3 py-2.5 rounded-[12px] bg-glass-subtle border border-border/75 shadow-[0_2px_6px_rgba(74,62,54,0.04),inset_0_1px_0_var(--glass-inset)]">
        <div className="flex items-center justify-between text-[12px]">
          <span className="text-muted">{totalLabel}</span>
          <span className="font-mono font-semibold tabular-nums text-foreground">
            {available}
          </span>
        </div>
        <div className="flex items-center justify-between text-[12px]">
          <span className="text-muted">{reservedLabel}</span>
          <span className="font-mono font-semibold tabular-nums text-income">
            {reserved}
          </span>
        </div>
      </div>

      {showYield && (yieldRate || yieldProjection) ? (
        <div className="flex items-center justify-between gap-2 px-[11px] py-[7px] rounded-[12px] bg-income-soft border border-[rgba(30,107,69,0.16)] text-[11px]">
          <span
            className="h-1.5 w-1.5 rounded-full bg-income shrink-0"
            aria-hidden="true"
          />
          {yieldRate ? (
            <span className="font-bold text-income flex-1 truncate">
              {yieldRate}
            </span>
          ) : null}
          {yieldProjection ? (
            <span className="font-mono font-semibold text-foreground tabular-nums shrink-0">
              {yieldProjection}
            </span>
          ) : null}
        </div>
      ) : null}

      {hasActions ? (
        actions ?? (
          <div className="grid grid-cols-2 gap-2">
            {onReserve ? (
              <button
                type="button"
                onClick={onReserve}
                className="h-[34px] rounded-[12px] text-[12px] font-semibold bg-pill text-foreground border border-border/75 hover:bg-border transition-all duration-180 active:scale-[0.96] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red/50"
              >
                {reserveLabel}
              </button>
            ) : null}
            {onSpend ? (
              <button
                type="button"
                onClick={onSpend}
                className="h-[34px] rounded-[12px] text-[12px] font-semibold bg-brand-red-soft text-brand-red border border-[rgba(168,35,35,0.14)] hover:opacity-88 transition-all duration-180 active:scale-[0.96] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red/50"
              >
                {spendLabel}
              </button>
            ) : null}
          </div>
        )
      ) : null}
    </article>
  );
}
