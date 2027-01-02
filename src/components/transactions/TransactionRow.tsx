"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Eye,
  MoreVertical,
  Pencil,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { formatCurrency, formatUsd } from "@/lib/format";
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

const SHORT_MONTHS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
] as const;

function formatCompactDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return iso;
  const day = Number(match[3]);
  const monthIdx = Number(match[2]) - 1;
  const monthLabel = SHORT_MONTHS[monthIdx] ?? match[2];
  return `${day} ${monthLabel}`;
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
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{
    top: number;
    left: number;
    openUp: boolean;
  } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const canEdit = Boolean(onEdit && tx.type !== "adjustment");
  const hasActions = Boolean(canEdit || onDelete || onSelect);

  useLayoutEffect(() => {
    if (!menuOpen || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const menuWidth = 156;
    const estimatedHeight = 128;
    const openUp =
      window.innerHeight - rect.bottom < estimatedHeight &&
      rect.top > estimatedHeight;
    const left = Math.max(
      12,
      Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12)
    );
    const top = openUp ? rect.top - 6 : rect.bottom + 6;
    setMenuPos({ top, left, openUp });
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;

    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (
        menuRef.current?.contains(target) ||
        triggerRef.current?.contains(target)
      ) {
        return;
      }
      setMenuOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }

    function handleViewportChange() {
      setMenuOpen(false);
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleViewportChange, true);
    window.addEventListener("resize", handleViewportChange);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleViewportChange, true);
      window.removeEventListener("resize", handleViewportChange);
    };
  }, [menuOpen]);

  const title = getTransactionDisplayTitle(tx, walletsById, reservesById);
  const routeLabel = getTransactionRouteLabel(tx, walletsById, reservesById);
  const compactDate = formatCompactDate(tx.transaction_date);

  const badgeReserve =
    (tx.to_reserve_id ? reservesById.get(tx.to_reserve_id) : null) ??
    (tx.from_reserve_id ? reservesById.get(tx.from_reserve_id) : null);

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
      className={`flex items-center justify-between gap-2.5 sm:gap-3.5 px-3.5 sm:px-4 py-3 hover:bg-glass-subtle transition-colors duration-180 ${
        onSelect
          ? "cursor-pointer focus-visible:outline-none focus-visible:bg-glass-subtle"
          : ""
      }`}
    >
      <div className="flex items-center gap-2.5 sm:gap-[13px] min-w-0 flex-1">
        <span
          className={`inline-flex h-9 w-9 sm:h-[38px] sm:w-[38px] shrink-0 items-center justify-center rounded-[11px] sm:rounded-[12px] ${iconBg}`}
        >
          <Icon className="h-4 w-4 sm:h-[17px] sm:w-[17px]" strokeWidth={2} />
        </span>

        <div className="flex flex-col gap-0.5 min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <p className="text-[13.5px] sm:text-[14px] font-semibold text-foreground truncate leading-snug">
              {title}
            </p>
            {tx.category && tx.name ? (
              <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded-full bg-pill text-[11px] font-medium text-muted shrink-0 leading-tight">
                {tx.category}
              </span>
            ) : null}
            {badgeReserve ? (
              <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-pill text-[11px] font-medium text-foreground shrink-0 leading-tight">
                <span
                  className="h-1.5 w-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: badgeReserve.color }}
                />
                {badgeReserve.name}
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-1.5 text-[11.5px] sm:text-[12px] text-muted min-w-0">
            <span className="shrink-0 tabular-nums">
              {compactDate}
              {tx.transaction_time ? (
                <span className="hidden sm:inline opacity-75">
                  {" "}
                  · {tx.transaction_time}
                </span>
              ) : null}
            </span>
            {routeLabel ? (
              <>
                <span className="opacity-50 shrink-0" aria-hidden="true">
                  ·
                </span>
                <span className="truncate">{routeLabel}</span>
              </>
            ) : null}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        <div className="flex flex-col items-end gap-0.5 text-right font-mono tabular-nums">
          {tx.type === "exchange" && tx.to_currency && tx.to_amount !== null ? (
            <>
              <p className="text-[13.5px] sm:text-[14px] font-bold text-income leading-tight whitespace-nowrap">
                +{fmtMoney(tx.to_amount, tx.to_currency)}
              </p>
              <p className="text-[10.5px] sm:text-[11px] text-muted leading-tight whitespace-nowrap">
                −{fmtMoney(tx.amount, tx.currency)}
              </p>
            </>
          ) : (
            <p
              className={`text-[13.5px] sm:text-[14px] font-bold leading-tight whitespace-nowrap ${amountColor}`}
            >
              {amountPrefix}
              {fmtMoney(tx.amount, tx.currency)}
            </p>
          )}
        </div>

        {hasActions ? (
          <button
            ref={triggerRef}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((prev) => !prev);
            }}
            aria-label="Más acciones"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-full transition-colors cursor-pointer ${
              menuOpen
                ? "bg-pill text-foreground"
                : "text-muted hover:bg-pill hover:text-foreground"
            }`}
          >
            <MoreVertical className="h-4 w-4" strokeWidth={2} />
          </button>
        ) : null}
      </div>

      {menuOpen && menuPos && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={menuRef}
              role="menu"
              aria-label="Acciones de la transacción"
              onClick={(e) => e.stopPropagation()}
              style={{
                position: "fixed",
                top: menuPos.top,
                left: menuPos.left,
                transform: menuPos.openUp ? "translateY(-100%)" : undefined,
              }}
              className="z-[75] w-[156px] glass-popover rounded-[14px] p-1 space-y-0.5 animate-grow-up"
            >
              {onSelect ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onSelect(tx);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[10px] text-left text-[12.5px] font-medium text-foreground hover:bg-pill/70 transition-colors cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5 text-muted shrink-0" />
                  <span>Ver detalle</span>
                </button>
              ) : null}
              {canEdit && onEdit ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onEdit(tx);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[10px] text-left text-[12.5px] font-medium text-foreground hover:bg-pill/70 transition-colors cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5 text-muted shrink-0" />
                  <span>Editar</span>
                </button>
              ) : null}
              {onDelete ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onDelete(tx);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[10px] text-left text-[12.5px] font-medium text-brand-red hover:bg-brand-red-soft transition-colors cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5 shrink-0" />
                  <span>Eliminar</span>
                </button>
              ) : null}
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
