"use client";

import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Calendar,
  Pencil,
  RefreshCw,
  SlidersHorizontal,
  Tag,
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

  // Determine icon + color styling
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
    // transfer
    iconBg = "bg-pill text-foreground";
    Icon = ArrowLeftRight;
    if (perspectiveReserveId) {
      if (tx.to_reserve_id === perspectiveReserveId && tx.from_reserve_id !== perspectiveReserveId) {
        amountColor = "text-income";
        amountPrefix = "+";
      } else if (tx.from_reserve_id === perspectiveReserveId && tx.to_reserve_id !== perspectiveReserveId) {
        amountColor = "text-brand-red";
        amountPrefix = "−";
      }
    } else if (perspectiveWalletId) {
      if (tx.to_wallet_id === perspectiveWalletId && tx.from_wallet_id !== perspectiveWalletId) {
        amountColor = "text-income";
        amountPrefix = "+";
      } else if (tx.from_wallet_id === perspectiveWalletId && tx.to_wallet_id !== perspectiveWalletId) {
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
      className={`flex items-center justify-between gap-3 px-4 py-3 hover:bg-background/50 transition-colors ${
        onSelect ? "cursor-pointer focus-visible:outline-none focus-visible:bg-background/70" : ""
      }`}
    >
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <span
          className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${iconBg}`}
        >
          <Icon className="h-4 w-4" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="text-sm font-semibold text-foreground truncate">
              {title}
            </p>
            {tx.category && tx.name ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-pill text-[10px] font-medium text-muted">
                <Tag className="h-2.5 w-2.5" />
                {tx.category}
              </span>
            ) : null}
            {badgeReserve ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-pill text-[10px] font-medium text-foreground">
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: badgeReserve.color }}
                />
                {badgeReserve.name}
              </span>
            ) : null}
          </div>

          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted">
            {routeLabel ? <span className="truncate">{routeLabel}</span> : null}
            <span className="inline-flex items-center gap-1 shrink-0">
              <Calendar className="h-3 w-3" />
              {formatDate(tx.transaction_date)}
            </span>
            {tx.type === "expense" &&
            tx.from_reserve_id &&
            tx.reserve_amount !== null &&
            tx.reserve_amount < tx.amount - 0.005 ? (
              <span className="text-warning">
                ({fmtMoney(tx.reserve_amount, tx.currency)} reserva +{" "}
                {fmtMoney(tx.amount - tx.reserve_amount, tx.currency)} libre)
              </span>
            ) : null}
            {tx.exchange_rate ? (
              <span className="tabular-nums">
                · 1 USD = {formatCurrency(tx.exchange_rate)}
              </span>
            ) : null}
          </div>

          {tx.note && tx.note !== tx.name ? (
            <p className="mt-0.5 text-[11px] text-muted/80 truncate">{tx.note}</p>
          ) : null}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <div className="text-right tabular-nums">
          {tx.type === "exchange" && tx.to_currency && tx.to_amount !== null ? (
            <>
              <p className="text-xs font-semibold text-income">
                +{fmtMoney(tx.to_amount, tx.to_currency)}
              </p>
              <p className="text-[11px] text-muted">
                −{fmtMoney(tx.amount, tx.currency)}
              </p>
            </>
          ) : (
            <p className={`text-sm font-bold ${amountColor}`}>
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
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted hover:bg-pill hover:text-foreground transition-colors cursor-pointer"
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
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted hover:bg-brand-red-soft hover:text-brand-red transition-colors cursor-pointer"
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
