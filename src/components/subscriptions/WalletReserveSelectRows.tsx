"use client";

import { useState } from "react";
import { Check, Layers, Wallet as WalletLucide } from "lucide-react";
import { WalletIcon } from "@/components/WalletIcon";
import { GlassSelectRow } from "@/components/ui";
import { formatCurrency, formatUsd } from "@/lib/format";
import type {
  Currency,
  LedgerOverview,
  Reserve,
  WalletWithBalances,
} from "@/lib/wallets";

function formatCompactBalance(amount: number, currency: Currency): string {
  if (currency === "USD") {
    return formatUsd(amount);
  }
  return formatCurrency(amount);
}

interface WalletReserveSelectRowsProps {
  ledger: LedgerOverview;
  wallets: WalletWithBalances[];
  reserves: Reserve[];
  currency: Currency;
  walletId: string;
  onWalletChange: (id: string) => void;
  reserveId: string;
  onReserveChange: (id: string) => void;
  walletLabel: string;
  reserveLabel?: string;
  allowEmptyWallet?: boolean;
  emptyWalletLabel?: string;
  walletIdAttr?: string;
  reserveIdAttr?: string;
}

export function WalletReserveSelectRows({
  ledger,
  wallets,
  reserves,
  currency,
  walletId,
  onWalletChange,
  reserveId,
  onReserveChange,
  walletLabel,
  reserveLabel = "Reserva asociada (opcional)",
  allowEmptyWallet = false,
  emptyWalletLabel = "Ninguna",
  walletIdAttr,
  reserveIdAttr,
}: WalletReserveSelectRowsProps) {
  const [openMenu, setOpenMenu] = useState<"wallet" | "reserve" | null>(null);

  const selectedWallet = walletId
    ? wallets.find((w) => w.id === walletId) ?? null
    : null;
  const selectedReserve = reserveId
    ? reserves.find((r) => r.id === reserveId) ?? null
    : null;

  const selectedWalletMeta = selectedWallet
    ? `Disp: ${formatCompactBalance(
        currency === "USD"
          ? selectedWallet.availableUsd
          : selectedWallet.availableArs,
        currency
      )}`
    : undefined;

  const selectedReserveBalance = selectedReserve
    ? ledger.reservesById.get(selectedReserve.id)
    : null;
  const selectedReserveMeta = selectedReserveBalance
    ? formatCompactBalance(
        currency === "USD"
          ? selectedReserveBalance.totalUsd
          : selectedReserveBalance.totalArs,
        currency
      )
    : "Sin reserva";

  return (
    <div className="space-y-2">
      {/* Wallet selector */}
      {wallets.length > 0 ? (
        <div className="space-y-1.5">
          <GlassSelectRow
            id={walletIdAttr}
            label={walletLabel}
            value={selectedWallet ? selectedWallet.name : emptyWalletLabel}
            meta={selectedWalletMeta}
            accent={selectedWallet ? "blue" : "neutral"}
            accentColor={selectedWallet?.color}
            expanded={openMenu === "wallet"}
            onClick={() =>
              setOpenMenu((prev) => (prev === "wallet" ? null : "wallet"))
            }
            icon={
              selectedWallet ? (
                <WalletIcon
                  kind={selectedWallet.kind}
                  name={selectedWallet.name}
                  className="h-4 w-4"
                />
              ) : (
                <WalletLucide className="h-4 w-4" />
              )
            }
          />

          {openMenu === "wallet" ? (
            <div
              role="listbox"
              aria-label={walletLabel}
              onTouchStart={(e) => e.stopPropagation()}
              className="animate-grow-up rounded-[var(--radius-md)] bg-glass-strong backdrop-blur-xl border border-glass-border p-1.5 shadow-[var(--glass-shadow-md),inset_0_1px_0_var(--glass-inset)] max-h-52 overflow-y-auto overscroll-y-contain space-y-0.5"
            >
              {allowEmptyWallet ? (
                <button
                  type="button"
                  role="option"
                  aria-selected={!walletId}
                  onClick={() => {
                    onWalletChange("");
                    setOpenMenu(null);
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-[var(--radius-sm)] text-left text-xs font-medium transition-colors cursor-pointer ${
                    !walletId
                      ? "bg-foreground text-background"
                      : "text-muted hover:bg-pill hover:text-foreground"
                  }`}
                >
                  <span>{emptyWalletLabel}</span>
                  {!walletId ? <Check className="h-3.5 w-3.5 shrink-0" /> : null}
                </button>
              ) : null}

              {wallets.map((w) => {
                const isSelected = w.id === walletId;
                const avail = currency === "USD" ? w.availableUsd : w.availableArs;
                return (
                  <button
                    key={w.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onWalletChange(w.id);
                      setOpenMenu(null);
                    }}
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-[var(--radius-sm)] text-left text-xs font-medium transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-foreground text-background"
                        : "text-foreground hover:bg-pill"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={`inline-flex h-5 w-5 items-center justify-center rounded-[5px] shrink-0 overflow-hidden ${
                          isSelected ? "ring-1 ring-background/30" : ""
                        }`}
                        style={{ backgroundColor: w.color, color: "#FFFBF7" }}
                      >
                        <WalletIcon kind={w.kind} name={w.name} className="h-3 w-3 shrink-0" />
                      </span>
                      <span className="truncate font-semibold">{w.name}</span>
                    </span>
                    <span className="flex items-center gap-2 shrink-0">
                      <span
                        className={`font-mono text-[11px] tabular-nums ${
                          isSelected ? "text-background/75" : "text-muted"
                        }`}
                      >
                        {formatCompactBalance(avail, currency)}
                      </span>
                      {isSelected ? <Check className="h-3.5 w-3.5 shrink-0" /> : null}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Reserve selector */}
      {reserves.length > 0 ? (
        <div className="space-y-1.5">
          <GlassSelectRow
            id={reserveIdAttr}
            label={reserveLabel}
            value={selectedReserve ? selectedReserve.name : "Saldo libre"}
            meta={selectedReserveMeta}
            accent={selectedReserve ? "blue" : "neutral"}
            accentColor={selectedReserve?.color}
            expanded={openMenu === "reserve"}
            onClick={() =>
              setOpenMenu((prev) => (prev === "reserve" ? null : "reserve"))
            }
            icon={<Layers className="h-4 w-4" />}
          />

          {openMenu === "reserve" ? (
            <div
              role="listbox"
              aria-label={reserveLabel}
              onTouchStart={(e) => e.stopPropagation()}
              className="animate-grow-up rounded-[var(--radius-md)] bg-glass-strong backdrop-blur-xl border border-glass-border p-1.5 shadow-[var(--glass-shadow-md),inset_0_1px_0_var(--glass-inset)] max-h-52 overflow-y-auto overscroll-y-contain space-y-0.5"
            >
              <button
                type="button"
                role="option"
                aria-selected={!reserveId}
                onClick={() => {
                  onReserveChange("");
                  setOpenMenu(null);
                }}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-[var(--radius-sm)] text-left text-xs font-medium transition-colors cursor-pointer ${
                  !reserveId
                    ? "bg-foreground text-background"
                    : "text-foreground hover:bg-pill"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                      !reserveId ? "bg-background/70" : "bg-muted/40"
                    }`}
                  />
                  <span className="truncate font-semibold">Saldo libre</span>
                </span>
                <span className="flex items-center gap-2 shrink-0">
                  <span
                    className={`text-[11px] ${
                      !reserveId ? "text-background/75" : "text-muted"
                    }`}
                  >
                    Sin reserva
                  </span>
                  {!reserveId ? <Check className="h-3.5 w-3.5 shrink-0" /> : null}
                </span>
              </button>

              {reserves.map((r) => {
                const isSelected = r.id === reserveId;
                const bal = ledger.reservesById.get(r.id);
                const amt = bal
                  ? currency === "USD"
                    ? bal.totalUsd
                    : bal.totalArs
                  : 0;
                return (
                  <button
                    key={r.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onReserveChange(r.id);
                      setOpenMenu(null);
                    }}
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-[var(--radius-sm)] text-left text-xs font-medium transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-foreground text-background"
                        : "text-foreground hover:bg-pill"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                          isSelected ? "ring-1 ring-background/40" : ""
                        }`}
                        style={{ backgroundColor: r.color }}
                      />
                      <span className="truncate font-semibold">{r.name}</span>
                    </span>
                    <span className="flex items-center gap-2 shrink-0">
                      <span
                        className={`font-mono text-[11px] tabular-nums ${
                          isSelected ? "text-background/75" : "text-muted"
                        }`}
                      >
                        {formatCompactBalance(amt, currency)}
                      </span>
                      {isSelected ? <Check className="h-3.5 w-3.5 shrink-0" /> : null}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
