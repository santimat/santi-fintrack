"use client";

import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Pencil,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { formatCurrency, formatDate, formatUsd } from "@/lib/format";
import {
  getTransactionDisplayTitle,
  getTransactionRouteLabel,
} from "@/lib/transactions";
import type { Currency, Reserve, Transaction, Wallet } from "@/lib/wallets";

interface TransactionRowProps {
  transaction: Transaction;
  walletsById: Map<string, Pick<Wallet, "name">>;
  reservesById: Map<string, Pick<Reserve, "name" | "color">>;
  /** Opcional: para destacar el signo respecto a una billetera o reserva específica */
  perspectiveWalletId?: string;
  perspectiveReserveId?: string;
  onSelect?: (tx: Transaction) => void;
  onEdit?: (tx: Transaction) => void;
  onDelete?: (tx: Transaction) => void;
}

function fmtMoney(amount: number, currency: Currency): string {
  return currency === "USD" ? formatUsd(amount) : formatCurrency(amount);
}

export function TransactionRow({
  transaction: tx,
  walletsById,
  reservesById,
  perspectiveWalletId,
  perspectiveReserveId,
  onSelect,
  onEdit,
  onDelete,
}: TransactionRowProps) {
  const title = getTransactionDisplayTitle(tx, walletsById, reservesById);
  const routeLabel = getTransactionRouteLabel(tx, walletsById, reservesById);

  const badgeReserve =
    (tx.to_reserve_id ? reservesById.get(tx.to_reserve_id) : null) ??
    (tx.from_reserve_id ? reservesById.get(tx.from_reserve_id) : null);

  // Determine icon + color styling (Doop `nZsB3Lyr_z`)
  let iconBg = "bg-pill text-foreground";
  let Icon = ArrowLeftRight;
  let amountColor = "text-foreground";
  let amountPrefix = "";

  if (tx.type === "income") {
    iconBg = "bg-income-soft text-income";
    Icon = ArrowDownLeft;
    amountColor = "text-income";
    amountPrefix = "+";
  } else if (tx.type === "expense") {
    iconBg = "bg-brand-red-soft text-brand-red";
    Icon = ArrowUpRight;
    amountColor = "text-brand-red";
    amountPrefix = "−";
  } else if (tx.type === "exchange") {
    iconBg = "bg-warning-soft text-warning";
    Icon = RefreshCw;
    amountColor = "text-foreground";
  } else if (tx.type === "adjustment") {
    iconBg = "bg-pill text-muted";
    Icon = SlidersHorizontal;
    const isPos = Boolean(tx.to_wallet_id);
    amountColor = isPos ? "text-income" : "text-brand-red";
    amountPrefix = isPos ? "+" : "−";
  } else {
    iconBg = "bg-pill text-foreground";
    Icon = ArrowLeftRight;
    if (perspectiveReserveId) {
      if (
        tx.to_reserve_id === perspectiveReserveId &&
        tx.from_reserve_id !== perspectiveReserveId
      ) {
        amountColor = "text-income";
        amountPrefix = "+";
      } else if (
        tx.from_reserve_id === perspectiveReserveId &&
        tx.to_reserve_id !== perspectiveReserveId
      ) {
        amountColor = "text-brand-red";
        amountPrefix = "−";
      }
    } else if (perspectiveWalletId) {
      if (
        tx.to_wallet_id === perspectiveWalletId &&
        tx.from_wallet_id !== perspectiveWalletId
      ) {
        amountColor = "text-income";
        amountPrefix = "+";
      } else if (
        tx.from_wallet_id === perspectiveWalletId &&
        tx.to_wallet_id !== perspectiveWalletId
      ) {
        amountColor = "text-brand-red";
        amountPrefix = "−";
      }
    }
  }

  return (
    <div
      role={onSelect ? "button" : undefined}
      tabIndex={onSelect ? 0 : undefined}
      onClick={onSelect ? () => onSelect(tx) : undefined}
      onKeyDown={
        onSelect
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect(tx);
              }
            }
          : undefined
      }
      className={`flex items-center justify-between gap-3.5 px-4 py-[13px] hover:bg-glass-subtle transition-colors duration-180 ${
        onSelect
          ? "cursor-pointer focus-visible:outline-none focus-visible:bg-glass-subtle"
          : ""
      }`}
    >
      <div className="flex items-center gap-[13px] min-w-0 flex-1">
        <span
          className={`inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[12px] ${iconBg}`}
        >
          <Icon className="h-[17px] w-[17px]" strokeWidth={2} />
        </span>

        <div className="flex flex-col gap-[3px] min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <p className="text-[14px] font-semibold text-foreground truncate leading-snug">
              {title}
            </p>
            {tx.category && tx.name ? (
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-pill text-[11px] font-medium text-muted shrink-0 leading-tight">
                {tx.category}
              </span>
            ) : null}
            {badgeReserve ? (
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-pill text-[11px] font-medium text-foreground shrink-0 leading-tight">
                <span
                  className="h-1.5 w-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: badgeReserve.color }}
                />
                {badgeReserve.name}
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-1.5 text-[12px] text-muted min-w-0">
            {routeLabel ? (
              <>
                <span className="truncate">{routeLabel}</span>
                <span className="opacity-55 shrink-0" aria-hidden="true">
                  ·
                </span>
              </>
            ) : null}
            <span className="shrink-0">{formatDate(tx.transaction_date)}</span>
            {tx.exchange_rate ? (
              <span className="hidden sm:inline tabular-nums shrink-0">
                <span className="opacity-55 mr-1.5" aria-hidden="true">
                  ·
                </span>
                1 USD = {formatCurrency(tx.exchange_rate)}
              </span>
            ) : null}
          </div>

          {tx.type === "expense" &&
          tx.from_reserve_id &&
          tx.reserve_amount !== null &&
          tx.reserve_amount < tx.amount - 0.005 ? (
            <p className="text-[11px] text-warning truncate">
              {fmtMoney(tx.reserve_amount, tx.currency)} reserva +{" "}
              {fmtMoney(tx.amount - tx.reserve_amount, tx.currency)} libre
            </p>
          ) : tx.note && tx.note !== tx.name ? (
            <p className="text-[11px] text-muted/80 truncate">{tx.note}</p>
          ) : null}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <div className="flex flex-col items-end gap-0.5 text-right font-mono tabular-nums">
          {tx.type === "exchange" && tx.to_currency && tx.to_amount !== null ? (
            <>
              <p className="text-[14px] font-bold text-income leading-tight">
                +{fmtMoney(tx.to_amount, tx.to_currency)}
              </p>
              <p className="text-[11px] text-muted leading-tight">
                −{fmtMoney(tx.amount, tx.currency)}
              </p>
            </>
          ) : (
            <p className={`text-[14px] font-bold leading-tight ${amountColor}`}>
              {amountPrefix}
              {fmtMoney(tx.amount, tx.currency)}
            </p>
          )}
        </div>

        {onEdit || onDelete ? (
          <div className="flex items-center gap-0.5">
            {onEdit && tx.type !== "adjustment" ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit(tx);
                }}
                aria-label="Editar transacción"
                className="inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] text-muted hover:bg-pill hover:text-foreground transition-colors cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            ) : null}
            {onDelete ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(tx);
                }}
                aria-label="Eliminar transacción"
                className="inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] text-muted hover:bg-brand-red-soft hover:text-brand-red transition-colors cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
