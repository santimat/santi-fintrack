"use client";

import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Calendar,
  CalendarClock,
  ChevronRight,
  Clock,
  FileText,
  Layers,
  Pencil,
  RefreshCw,
  Repeat,
  SlidersHorizontal,
  Tag,
  Trash2,
} from "lucide-react";
import { BottomSheet } from "@/components/BottomSheet";
import { GlassButton } from "@/components/ui";
import { WalletIcon } from "@/components/WalletIcon";
import { formatCurrency, formatDate, formatUsd } from "@/lib/format";
import type { TransactionOrigin } from "@/lib/transaction-origins";
import { getTransactionDisplayTitle } from "@/lib/transactions";
import type {
  Currency,
  Reserve,
  Transaction,
  TransactionType,
  Wallet,
} from "@/lib/wallets";

interface TransactionDetailModalProps {
  transaction: Transaction | null;
  walletsById: Map<string, Pick<Wallet, "id" | "name" | "kind" | "color">>;
  reservesById: Map<string, Pick<Reserve, "id" | "name" | "color">>;
  origin?: TransactionOrigin | null;
  perspectiveWalletId?: string;
  perspectiveReserveId?: string;
  onClose: () => void;
  onEdit?: (tx: Transaction) => void;
  onDelete?: (tx: Transaction) => void;
}

const TYPE_LABELS: Record<TransactionType, string> = {
  income: "Ingreso",
  expense: "Gasto",
  transfer: "Transferencia",
  exchange: "Cambio de Moneda",
  adjustment: "Ajuste de Saldo",
};

function fmtMoney(amount: number, currency: Currency): string {
  return currency === "USD" ? formatUsd(amount) : formatCurrency(amount);
}

function formatCreatedAt(isoTimestamp: string): string | null {
  if (!isoTimestamp) return null;
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return null;
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(dt);
}

export function TransactionDetailModal({
  transaction: tx,
  walletsById,
  reservesById,
  origin = null,
  perspectiveWalletId,
  perspectiveReserveId,
  onClose,
  onEdit,
  onDelete,
}: TransactionDetailModalProps) {
  if (!tx) {
    return (
      <BottomSheet open={false} onClose={onClose} title="Detalle de transacción">
        <div />
      </BottomSheet>
    );
  }

  const title = getTransactionDisplayTitle(tx, walletsById, reservesById);
  const fromWallet = tx.from_wallet_id
    ? walletsById.get(tx.from_wallet_id) ?? null
    : null;
  const toWallet = tx.to_wallet_id
    ? walletsById.get(tx.to_wallet_id) ?? null
    : null;
  const fromReserve = tx.from_reserve_id
    ? reservesById.get(tx.from_reserve_id) ?? null
    : null;
  const toReserve = tx.to_reserve_id
    ? reservesById.get(tx.to_reserve_id) ?? null
    : null;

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

  const hasPartialReserveSplit =
    tx.type === "expense" &&
    Boolean(tx.from_reserve_id) &&
    tx.reserve_amount !== null &&
    tx.reserve_amount < tx.amount - 0.005;

  const createdAtLabel = formatCreatedAt(tx.created_at);

  const OriginIcon =
    origin?.kind === "subscription"
      ? Repeat
      : origin?.kind === "installment"
        ? Layers
        : CalendarClock;

  return (
    <BottomSheet
      open={Boolean(tx)}
      onClose={onClose}
      title={TYPE_LABELS[tx.type]}
    >
      <div className="space-y-4">
        {/* Resumen principal Liquid Glass */}
        <div className="rounded-[var(--radius-lg)] bg-glass-subtle border border-glass-border shadow-[inset_0_1px_0_var(--glass-inset)] p-4 space-y-3">
          <div className="flex items-start gap-3">
            <span
              className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] ${iconBg}`}
            >
              <Icon className="h-5 w-5" strokeWidth={2.1} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[16px] font-bold tracking-[-0.015em] text-foreground break-words">
                {title}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-pill text-[11px] font-medium text-muted">
                  <Calendar className="h-3 w-3" />
                  {formatDate(tx.transaction_date)}
                </span>
                {tx.category ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-pill text-[11px] font-medium text-foreground">
                    <Tag className="h-3 w-3 text-muted" />
                    {tx.category}
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="pt-2.5 border-t border-[var(--glass-divider)]">
            {tx.type === "exchange" &&
            tx.to_currency &&
            tx.to_amount !== null ? (
              <div className="space-y-1 font-mono tabular-nums">
                <p className="text-[28px] font-bold text-income tracking-[-0.03em] leading-tight">
                  +{fmtMoney(tx.to_amount, tx.to_currency)}
                </p>
                <p className="text-sm font-medium text-muted">
                  Salida: −{fmtMoney(tx.amount, tx.currency)}
                </p>
                {tx.exchange_rate ? (
                  <p className="font-sans text-xs text-muted">
                    Cotización aplicada: 1 USD ={" "}
                    <span className="font-mono font-semibold text-foreground">
                      {formatCurrency(tx.exchange_rate)}
                    </span>
                  </p>
                ) : null}
              </div>
            ) : (
              <p
                className={`font-mono text-[28px] sm:text-[32px] font-bold tracking-[-0.03em] leading-tight tabular-nums ${amountColor}`}
              >
                {amountPrefix}
                {fmtMoney(tx.amount, tx.currency)}
              </p>
            )}
          </div>

          {hasPartialReserveSplit && tx.reserve_amount !== null ? (
            <div className="rounded-[var(--radius-sm)] bg-warning-soft border border-warning/25 px-3 py-2 text-xs text-warning space-y-0.5">
              <p className="font-semibold">Desglose del gasto</p>
              <p className="tabular-nums">
                {fmtMoney(tx.reserve_amount, tx.currency)} de{" "}
                {fromReserve?.name ?? "la reserva"} +{" "}
                {fmtMoney(tx.amount - tx.reserve_amount, tx.currency)} del Saldo
                Disponible.
              </p>
            </div>
          ) : null}
        </div>

        {/* Billeteras y Reservas involucradas */}
        <div className="space-y-2">
          <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-muted px-0.5">
            Billeteras y reservas
          </p>

          <div className="space-y-1.5">
            {fromWallet ? (
              <Link
                href={`/billeteras/${fromWallet.id}`}
                onClick={onClose}
                className="flex items-center justify-between gap-3 rounded-[14px] bg-glass-strong border border-glass-border shadow-[var(--glass-shadow-sm),inset_0_1px_0_var(--glass-inset)] px-3.5 py-2.5 hover:bg-surface transition-all"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] overflow-hidden text-[#FFFBF7]"
                    style={{ backgroundColor: fromWallet.color }}
                  >
                    <WalletIcon
                      kind={fromWallet.kind}
                      name={fromWallet.name}
                      className="h-4 w-4"
                    />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.04em] text-muted">
                      {tx.type === "expense" || tx.type === "adjustment"
                        ? "Billetera"
                        : "Desde billetera"}
                    </p>
                    <p className="text-[13px] font-semibold text-foreground truncate">
                      {fromWallet.name}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted shrink-0" />
              </Link>
            ) : null}

            {fromReserve ? (
              <Link
                href={`/reservas/${fromReserve.id}`}
                onClick={onClose}
                className="flex items-center justify-between gap-3 rounded-[14px] bg-glass-strong border border-glass-border shadow-[var(--glass-shadow-sm),inset_0_1px_0_var(--glass-inset)] px-3.5 py-2.5 hover:bg-surface transition-all"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="h-3 w-3 rounded-full shrink-0 ml-2.5 mr-2.5"
                    style={{ backgroundColor: fromReserve.color }}
                  />
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.04em] text-muted">
                      Desde reserva
                    </p>
                    <p className="text-[13px] font-semibold text-foreground truncate">
                      {fromReserve.name}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted shrink-0" />
              </Link>
            ) : null}

            {toWallet && toWallet.id !== fromWallet?.id ? (
              <Link
                href={`/billeteras/${toWallet.id}`}
                onClick={onClose}
                className="flex items-center justify-between gap-3 rounded-[14px] bg-glass-strong border border-glass-border shadow-[var(--glass-shadow-sm),inset_0_1px_0_var(--glass-inset)] px-3.5 py-2.5 hover:bg-surface transition-all"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] overflow-hidden text-[#FFFBF7]"
                    style={{ backgroundColor: toWallet.color }}
                  >
                    <WalletIcon
                      kind={toWallet.kind}
                      name={toWallet.name}
                      className="h-4 w-4"
                    />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.04em] text-muted">
                      {tx.type === "income" || tx.type === "adjustment"
                        ? "Billetera"
                        : "Hacia billetera"}
                    </p>
                    <p className="text-[13px] font-semibold text-foreground truncate">
                      {toWallet.name}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted shrink-0" />
              </Link>
            ) : null}

            {toReserve ? (
              <Link
                href={`/reservas/${toReserve.id}`}
                onClick={onClose}
                className="flex items-center justify-between gap-3 rounded-[14px] bg-glass-strong border border-glass-border shadow-[var(--glass-shadow-sm),inset_0_1px_0_var(--glass-inset)] px-3.5 py-2.5 hover:bg-surface transition-all"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="h-3 w-3 rounded-full shrink-0 ml-2.5 mr-2.5"
                    style={{ backgroundColor: toReserve.color }}
                  />
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.04em] text-muted">
                      {tx.type === "income"
                        ? "Destino en reserva"
                        : "Hacia reserva"}
                    </p>
                    <p className="text-[13px] font-semibold text-foreground truncate">
                      {toReserve.name}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted shrink-0" />
              </Link>
            ) : null}
          </div>
        </div>

        {/* Origen vinculado */}
        {origin ? (
          <div className="space-y-2">
            <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-muted px-0.5">
              Origen vinculado
            </p>
            <Link
              href={origin.href}
              onClick={onClose}
              className="flex items-center justify-between gap-3 rounded-[14px] bg-glass-strong border border-glass-border shadow-[var(--glass-shadow-sm),inset_0_1px_0_var(--glass-inset)] px-3.5 py-2.5 hover:bg-surface transition-all"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-pill text-foreground">
                  <OriginIcon className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.04em] text-muted">
                    {origin.label}
                  </p>
                  <p className="text-[13px] font-semibold text-foreground truncate">
                    {origin.title}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-muted shrink-0" />
            </Link>
          </div>
        ) : null}

        {/* Nota completa */}
        {tx.note ? (
          <div className="space-y-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-muted px-0.5 flex items-center gap-1.5">
              <FileText className="h-3 w-3" />
              <span>Nota</span>
            </p>
            <div className="rounded-[14px] bg-glass-subtle border border-glass-border px-3.5 py-2.5 text-sm text-foreground whitespace-pre-wrap break-words">
              {tx.note}
            </div>
          </div>
        ) : null}

        {/* Metadatos */}
        {createdAtLabel ? (
          <p className="text-[11px] text-muted flex items-center gap-1.5 px-0.5">
            <Clock className="h-3 w-3 shrink-0" />
            <span>Registrada el {createdAtLabel}</span>
          </p>
        ) : null}

        {/* Acciones */}
        {onEdit || onDelete ? (
          <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-[var(--glass-divider)]">
            {onEdit && tx.type !== "adjustment" ? (
              <GlassButton
                tone="glass"
                size="md"
                fullWidth
                onClick={() => {
                  onClose();
                  onEdit(tx);
                }}
                icon={<Pencil className="h-4 w-4" />}
                label="Editar"
              />
            ) : null}
            {onDelete ? (
              <GlassButton
                tone="soft-red"
                size="md"
                fullWidth
                className={
                  !(onEdit && tx.type !== "adjustment") ? "col-span-2" : ""
                }
                onClick={() => {
                  onClose();
                  onDelete(tx);
                }}
                icon={<Trash2 className="h-4 w-4" />}
                label="Eliminar"
              />
            ) : null}
          </div>
        ) : null}
      </div>
    </BottomSheet>
  );
}
