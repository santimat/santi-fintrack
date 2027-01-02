"use client";

import { useId, useMemo, useState, useTransition } from "react";
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { confirmWalletYieldDay } from "@/app/billeteras/actions";
import { confirmScheduledIncomeOccurrence } from "@/app/ingresos-programados/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { DatePicker } from "@/components/DatePicker";
import { GlassButton, GlassSelectRow } from "@/components/ui";
import { WalletIcon } from "@/components/WalletIcon";
import {
  formatArsFromNumber,
  formatArsInput,
  formatCurrency,
  formatDate,
  formatUsd,
  parseArsInput,
} from "@/lib/format";
import type { ScheduledIncomeDueItem } from "@/lib/scheduled-incomes";
import type {
  Currency,
  Reserve,
  WalletWithBalances,
} from "@/lib/wallets";
import type { PendingWalletYieldDay } from "@/lib/yields";

export type PendingConfirmTarget =
  | { kind: "yield"; item: PendingWalletYieldDay }
  | { kind: "scheduled_income"; item: ScheduledIncomeDueItem };

interface ConfirmPendingModalProps {
  target: PendingConfirmTarget | null;
  todayIso: string;
  wallets: WalletWithBalances[];
  reserves: Reserve[];
  onClose: () => void;
  onRequestSkip?: (target: PendingConfirmTarget) => void;
}

const AVAILABLE_POCKET_KEY = "__available__";

function getPocketKey(reserveId: string | null): string {
  return reserveId ?? AVAILABLE_POCKET_KEY;
}

function getPreviousIsoDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() - 1);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function formatShortDayMonth(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  return new Intl.DateTimeFormat("es-AR", {
    day: "numeric",
    month: "short",
  })
    .format(new Date(y, m - 1, d))
    .replace(".", "");
}

function fmtMoney(amount: number, currency: Currency): string {
  return currency === "USD" ? formatUsd(amount) : formatCurrency(amount);
}

export function ConfirmPendingModal({
  target,
  todayIso,
  wallets,
  reserves,
  onClose,
  onRequestSkip,
}: ConfirmPendingModalProps) {
  const formId = useId();
  const isYield = target?.kind === "yield";
  const yieldItem = target?.kind === "yield" ? target.item : null;
  const siItem = target?.kind === "scheduled_income" ? target.item : null;

  const hasPocketBreakdown = Boolean(
    yieldItem && yieldItem.creditReserves && yieldItem.pocketBreakdown.length > 0
  );

  const sortedIncludedDates = useMemo(() => {
    if (!yieldItem) return [];
    const base =
      yieldItem.includedDates && yieldItem.includedDates.length > 0
        ? yieldItem.includedDates
        : [yieldItem.yieldDate];
    return [...new Set(base)].sort();
  }, [yieldItem]);

  const isMultiDateYield = sortedIncludedDates.length > 1;
  const yieldRangeLabel = isMultiDateYield
    ? `${formatDate(sortedIncludedDates[0])} al ${formatDate(sortedIncludedDates[sortedIncludedDates.length - 1])}`
    : yieldItem
      ? formatDate(yieldItem.yieldDate)
      : "";

  const estimatedAmount = yieldItem
    ? yieldItem.estimatedAmountArs
    : siItem
      ? siItem.scheduledIncome.amount
      : 0;

  const initialCurrency: Currency = siItem
    ? siItem.scheduledIncome.currency
    : "ARS";

  const activeWallets = useMemo(
    () =>
      wallets.filter(
        (w) =>
          !w.archived ||
          w.id === yieldItem?.walletId ||
          w.id === siItem?.scheduledIncome.wallet_id
      ),
    [wallets, yieldItem, siItem]
  );

  const [amount, setAmount] = useState(
    estimatedAmount > 0 ? formatArsFromNumber(estimatedAmount) : ""
  );
  const [pocketAmounts, setPocketAmounts] = useState<Record<string, string>>(
    () => {
      if (
        !yieldItem ||
        !yieldItem.creditReserves ||
        yieldItem.pocketBreakdown.length === 0
      ) {
        return {};
      }
      const initial: Record<string, string> = {};
      for (const pocket of yieldItem.pocketBreakdown) {
        initial[getPocketKey(pocket.reserveId)] = formatArsFromNumber(
          pocket.estimatedAmountArs
        );
      }
      return initial;
    }
  );
  const [currency, setCurrency] = useState<Currency>(initialCurrency);
  const [walletId, setWalletId] = useState(
    yieldItem?.walletId ??
      siItem?.scheduledIncome.wallet_id ??
      activeWallets[0]?.id ??
      ""
  );
  const [reserveId, setReserveId] = useState(
    siItem?.scheduledIncome.reserve_id ?? ""
  );
  const [confirmedDate, setConfirmedDate] = useState(
    yieldItem ? yieldItem.yieldDate : todayIso
  );
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [walletPickerOpen, setWalletPickerOpen] = useState(false);
  const [reservePickerOpen, setReservePickerOpen] = useState(false);
  const [note, setNote] = useState(siItem?.scheduledIncome.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const yesterdayIso = useMemo(() => getPreviousIsoDate(todayIso), [todayIso]);

  const parsedPocketAllocations = useMemo(() => {
    if (!yieldItem || !hasPocketBreakdown) return [];
    return yieldItem.pocketBreakdown.map((pocket) => {
      const raw = pocketAmounts[getPocketKey(pocket.reserveId)] ?? "";
      const parsed = Number(parseArsInput(raw));
      return {
        reserveId: pocket.reserveId,
        amount:
          Number.isFinite(parsed) && parsed > 0
            ? Math.round(parsed * 100) / 100
            : 0,
      };
    });
  }, [yieldItem, hasPocketBreakdown, pocketAmounts]);

  const totalPocketAmount = useMemo(
    () =>
      Math.round(
        parsedPocketAllocations.reduce((sum, entry) => sum + entry.amount, 0) *
          100
      ) / 100,
    [parsedPocketAllocations]
  );

  const parsedAmount = hasPocketBreakdown
    ? totalPocketAmount
    : Number(parseArsInput(amount)) || 0;
  const diff = Math.round((parsedAmount - estimatedAmount) * 100) / 100;
  const showDiffBadge =
    target !== null && parsedAmount > 0 && Math.abs(diff) >= 0.01 && currency === initialCurrency;

  function resetEstimatedAmounts() {
    setCurrency(initialCurrency);
    if (hasPocketBreakdown && yieldItem) {
      const next: Record<string, string> = {};
      for (const pocket of yieldItem.pocketBreakdown) {
        next[getPocketKey(pocket.reserveId)] = formatArsFromNumber(
          pocket.estimatedAmountArs
        );
      }
      setPocketAmounts(next);
    } else {
      setAmount(formatArsFromNumber(estimatedAmount));
    }
  }

  const selectedWallet =
    wallets.find((w) => w.id === walletId) ?? activeWallets[0] ?? null;

  const selectedReserve =
    reserveId ? reserves.find((r) => r.id === reserveId) ?? null : null;

  const beforeBalance = selectedWallet
    ? currency === "USD"
      ? selectedWallet.availableUsd
      : selectedWallet.availableArs
    : 0;
  const afterBalance = Math.round((beforeBalance + parsedAmount) * 100) / 100;

  const effectiveDate = yieldItem ? yieldItem.yieldDate : confirmedDate;
  const dateLabel =
    effectiveDate === todayIso
      ? `${formatDate(effectiveDate)} (Hoy)`
      : effectiveDate === yesterdayIso
        ? `${formatDate(effectiveDate)} (Ayer)`
        : formatDate(effectiveDate);

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!target) return;

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Ingresá un monto válido mayor a 0.");
      return;
    }

    if (target.kind === "scheduled_income" && !walletId) {
      setError("Elegí en qué billetera ingresó el dinero.");
      return;
    }

    setError(null);
    startTransition(async () => {
      if (target.kind === "yield") {
        const includedDates =
          target.item.includedDates && target.item.includedDates.length > 0
            ? target.item.includedDates
            : [target.item.yieldDate];
        const validAllocations = hasPocketBreakdown
          ? parsedPocketAllocations.filter((entry) => entry.amount > 0)
          : undefined;
        const res = await confirmWalletYieldDay({
          walletId: target.item.walletId,
          yieldDate: target.item.yieldDate,
          amount: parsedAmount,
          estimatedAmount: target.item.estimatedAmountArs,
          tnaApplied: target.item.tna,
          note: note.trim() || null,
          includedDates,
          ...(validAllocations ? { pocketAllocations: validAllocations } : {}),
        });
        if (res.error) {
          setError(res.error);
          return;
        }
      } else {
        const res = await confirmScheduledIncomeOccurrence({
          scheduledIncomeId: target.item.scheduledIncome.id,
          occurrenceIndex: target.item.occurrenceIndex,
          expectedDate: target.item.expectedDate,
          name: target.item.scheduledIncome.name,
          category: target.item.scheduledIncome.category,
          amount: parsedAmount,
          currency,
          walletId,
          reserveId: reserveId || null,
          confirmedDate,
          note: note.trim() || null,
        });
        if (res.error) {
          setError(res.error);
          return;
        }
      }

      onClose();
    });
  }

  return (
    <BottomSheet
      open={Boolean(target)}
      onClose={onClose}
      disabled={isPending}
      title="Confirmar pendiente"
      description={
        yieldItem
          ? `Rendimiento ${yieldItem.walletName} · ${yieldItem.tna.toFixed(1)}% TNA sobre base ${formatCurrency(yieldItem.baseBalanceArs)}${isMultiDateYield ? ` · ${yieldRangeLabel}` : ""}`
          : siItem
            ? `${siItem.scheduledIncome.name} · ${siItem.periodLabel} · Estimado ${formatDate(siItem.expectedDate)}`
            : undefined
      }
      footer={
        <>
          {/* Footer Desktop */}
          <div className="hidden sm:flex items-center justify-between gap-2">
            {target && onRequestSkip ? (
              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  const current = target;
                  onClose();
                  onRequestSkip(current);
                }}
                className="text-xs font-semibold text-muted hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
              >
                Omitir pendiente
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2.5">
              <GlassButton
                tone="glass"
                size="md"
                onClick={onClose}
                disabled={isPending}
                label="Cancelar"
              />
              <button
                type="submit"
                form={formId}
                disabled={isPending || (!isYield && activeWallets.length === 0)}
                className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-full bg-income text-on-accent border border-[rgba(20,76,48,0.28)] text-[13px] font-semibold shadow-[0_3px_10px_rgba(30,107,69,0.18),inset_0_1px_0_rgba(255,255,255,0.22)] hover:opacity-92 hover:-translate-y-px active:scale-[0.97] transition-all cursor-pointer disabled:opacity-55 disabled:pointer-events-none"
              >
                {isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" strokeWidth={2.2} />
                )}
                <span>{isPending ? "Asentando..." : "Confirmar y asentar"}</span>
              </button>
            </div>
          </div>

          {/* Footer Mobile */}
          <div className="sm:hidden flex flex-col gap-2">
            <button
              type="submit"
              form={formId}
              disabled={isPending || (!isYield && activeWallets.length === 0)}
              className="w-full inline-flex items-center justify-center gap-2 h-12 px-4 rounded-full bg-income text-on-accent border border-[rgba(20,76,48,0.28)] text-[14px] font-semibold shadow-[0_3px_10px_rgba(30,107,69,0.18),inset_0_1px_0_rgba(255,255,255,0.22)] hover:opacity-92 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-55 disabled:pointer-events-none"
            >
              {isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" strokeWidth={2.2} />
              )}
              <span>{isPending ? "Asentando..." : "Confirmar y asentar"}</span>
            </button>

            <div className="flex items-center justify-center gap-3 text-xs font-semibold text-muted">
              <button
                type="button"
                disabled={isPending}
                onClick={onClose}
                className="py-1.5 px-2 hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              {target && onRequestSkip ? (
                <>
                  <span aria-hidden="true" className="opacity-50">
                    ·
                  </span>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => {
                      const current = target;
                      onClose();
                      onRequestSkip(current);
                    }}
                    className="py-1.5 px-2 hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Omitir pendiente
                  </button>
                </>
              ) : null}
            </div>
          </div>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        {/* Badge de tipo */}
        {target ? (
          <div className="flex flex-wrap items-center gap-2 -mt-2">
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                isYield
                  ? "bg-income-soft text-income"
                  : "bg-warning-soft text-warning"
              }`}
            >
              {isYield
                ? isMultiDateYield
                  ? "Rendimiento acumulado"
                  : "Rendimiento diario"
                : "Ingreso programado"}
            </span>
            {isYield && isMultiDateYield ? (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-pill text-foreground text-[11px] font-semibold tabular-nums">
                {sortedIncludedDates.length} días acumulados
              </span>
            ) : null}
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[var(--radius-md)] bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        ) : null}

        {/* Card principal de monto ajustable */}
        <div className="rounded-[var(--radius-lg)] bg-glass-subtle border border-income/30 shadow-[inset_0_1px_0_var(--glass-inset)] p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="pending-confirm-amount"
                className="text-[10px] font-semibold uppercase tracking-[0.06em] text-muted"
              >
                Monto a confirmar
              </label>
              {showDiffBadge ? (
                <span
                  className={`hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                    diff > 0
                      ? "bg-income-soft text-income"
                      : "bg-warning-soft text-warning"
                  }`}
                >
                  {diff > 0 ? "+" : "−"}
                  {fmtMoney(Math.abs(diff), currency)} vs estimado
                </span>
              ) : null}
            </div>

            {isYield ? (
              <span className="px-2.5 py-0.5 rounded-full bg-foreground text-background text-[11px] font-bold">
                ARS
              </span>
            ) : (
              <div className="inline-flex rounded-full bg-pill p-0.5 text-[11px] font-bold">
                {(["ARS", "USD"] as const).map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => setCurrency(cur)}
                    className={`px-2.5 py-0.5 rounded-full transition-colors cursor-pointer ${
                      currency === cur
                        ? "bg-foreground text-background shadow-xs"
                        : "text-muted hover:text-foreground"
                    }`}
                  >
                    {cur}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-end justify-between gap-3">
            {hasPocketBreakdown ? (
              <div className="flex items-baseline gap-1.5 min-w-0 flex-1">
                <span className="font-mono text-[24px] font-bold text-income select-none">
                  $
                </span>
                <span className="font-mono text-[32px] sm:text-[34px] font-bold tracking-[-0.03em] leading-[1.08] tabular-nums text-foreground truncate">
                  {formatArsFromNumber(totalPocketAmount) || "0"}
                </span>
              </div>
            ) : (
              <div className="flex items-baseline gap-1.5 min-w-0 flex-1">
                <span className="font-mono text-[24px] font-bold text-income select-none">
                  {currency === "USD" ? "US$" : "$"}
                </span>
                <input
                  id="pending-confirm-amount"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  required
                  value={amount}
                  onChange={(e) => setAmount(formatArsInput(e.target.value))}
                  placeholder="0"
                  className="w-full min-w-0 bg-transparent font-mono text-[32px] sm:text-[34px] font-bold tracking-[-0.03em] leading-[1.08] tabular-nums text-foreground placeholder:text-muted/40 focus:outline-none"
                />
              </div>
            )}

            <div className="hidden sm:flex items-center gap-2 shrink-0 text-[11px] pb-1">
              <span className="text-muted font-mono tabular-nums">
                Est. {fmtMoney(estimatedAmount, initialCurrency)}
              </span>
              {showDiffBadge ? (
                <button
                  type="button"
                  onClick={resetEstimatedAmounts}
                  className="font-semibold text-foreground underline underline-offset-2 hover:opacity-75 cursor-pointer"
                >
                  Restablecer
                </button>
              ) : null}
            </div>
          </div>

          {/* Mobile diff + reset row */}
          <div className="sm:hidden flex items-center justify-between gap-2 text-[11px]">
            <span className="text-muted font-mono tabular-nums">
              Estimado original: {fmtMoney(estimatedAmount, initialCurrency)}
            </span>
            {showDiffBadge ? (
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                    diff > 0
                      ? "bg-income-soft text-income"
                      : "bg-warning-soft text-warning"
                  }`}
                >
                  {diff > 0 ? "+" : "−"}
                  {fmtMoney(Math.abs(diff), currency)}
                </span>
                <button
                  type="button"
                  onClick={resetEstimatedAmounts}
                  className="font-semibold text-foreground underline underline-offset-2 cursor-pointer"
                >
                  Restablecer
                </button>
              </div>
            ) : null}
          </div>

          {hasPocketBreakdown && yieldItem ? (
            <div className="space-y-1.5 pt-1 border-t border-income/15">
              {yieldItem.pocketBreakdown.map((pocket) => {
                const key = getPocketKey(pocket.reserveId);
                const inputId = `pending-confirm-pocket-${key}`;
                return (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-2.5 rounded-[12px] bg-glass-strong/80 border border-border/70 px-2.5 py-2"
                  >
                    <label
                      htmlFor={inputId}
                      className="min-w-0 flex-1 flex items-center gap-2 cursor-pointer"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0 border border-black/10"
                        style={{
                          backgroundColor: pocket.color ?? "#2E2A28",
                        }}
                        aria-hidden="true"
                      />
                      <span className="min-w-0">
                        <span className="block text-[12px] font-semibold text-foreground truncate">
                          {pocket.label}
                        </span>
                        <span className="block font-mono text-[10px] text-muted tabular-nums truncate">
                          Base {formatCurrency(pocket.baseBalanceArs)}
                        </span>
                      </span>
                    </label>
                    <div className="flex items-center gap-1 rounded-[10px] bg-surface border border-border/80 px-2.5 h-8 w-[122px] sm:w-[132px] shrink-0 focus-within:ring-2 focus-within:ring-income/35 focus-within:border-income">
                      <span className="font-mono text-xs font-semibold text-muted select-none">
                        $
                      </span>
                      <input
                        id={inputId}
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        value={pocketAmounts[key] ?? ""}
                        onChange={(e) =>
                          setPocketAmounts((prev) => ({
                            ...prev,
                            [key]: formatArsInput(e.target.value),
                          }))
                        }
                        placeholder="0"
                        className="w-full min-w-0 bg-transparent font-mono text-[12.5px] font-semibold tabular-nums text-foreground placeholder:text-muted/45 focus:outline-none text-right"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}

          <p className="text-[11px] text-muted">
            {hasPocketBreakdown
              ? "Podés ajustar cada bolsillo antes de asentarlo en tu historial y saldos."
              : "Podés ajustar el monto real antes de asentarlo en tu historial y saldo."}
          </p>
        </div>

        {/* Fecha de acreditación */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-foreground">
              {isYield ? "Fecha del rendimiento" : "Fecha de acreditación"}
            </span>

            {!isYield ? (
              <div className="hidden sm:flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmedDate(todayIso);
                    setShowDatePicker(false);
                  }}
                  className={`h-7 px-3 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                    confirmedDate === todayIso
                      ? "bg-foreground text-background border-transparent"
                      : "bg-glass-strong border-glass-border text-muted hover:text-foreground"
                  }`}
                >
                  Hoy
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmedDate(yesterdayIso);
                    setShowDatePicker(false);
                  }}
                  className={`h-7 px-3 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                    confirmedDate === yesterdayIso
                      ? "bg-foreground text-background border-transparent"
                      : "bg-glass-strong border-glass-border text-muted hover:text-foreground"
                  }`}
                >
                  Ayer
                </button>
              </div>
            ) : null}
          </div>

          {!isYield && showDatePicker ? (
            <DatePicker
              id="pending-confirm-date"
              name="pending_confirm_date"
              required
              value={confirmedDate}
              onChange={(iso) => {
                setConfirmedDate(iso);
                setShowDatePicker(false);
              }}
            />
          ) : (
            <button
              type="button"
              disabled={isYield}
              onClick={() => {
                if (!isYield) setShowDatePicker(true);
              }}
              className={`w-full h-11 px-3.5 rounded-[14px] bg-glass-strong border border-glass-border shadow-[0_4px_12px_rgba(54,44,38,0.06),inset_0_1px_0_var(--glass-inset)] flex items-center justify-between gap-2 text-sm font-medium text-foreground ${
                isYield
                  ? "cursor-default opacity-90"
                  : "cursor-pointer hover:border-border"
              }`}
            >
              <span className="inline-flex items-center gap-2.5 min-w-0">
                <Calendar className="h-4 w-4 text-muted shrink-0" />
                <span className="truncate">{dateLabel}</span>
              </span>
              {!isYield ? (
                <span className="text-[11px] font-semibold text-muted">
                  Cambiar
                </span>
              ) : null}
            </button>
          )}

          {!isYield ? (
            <div className="sm:hidden flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setConfirmedDate(todayIso);
                  setShowDatePicker(false);
                }}
                className={`h-8 px-3 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                  confirmedDate === todayIso
                    ? "bg-foreground text-background border-transparent"
                    : "bg-glass-strong border-glass-border text-muted"
                }`}
              >
                Hoy, {formatShortDayMonth(todayIso)}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmedDate(yesterdayIso);
                  setShowDatePicker(false);
                }}
                className={`h-8 px-3 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                  confirmedDate === yesterdayIso
                    ? "bg-foreground text-background border-transparent"
                    : "bg-glass-strong border-glass-border text-muted"
                }`}
              >
                Ayer, {formatShortDayMonth(yesterdayIso)}
              </button>
              <button
                type="button"
                onClick={() => setShowDatePicker((prev) => !prev)}
                className="h-8 px-3 rounded-full text-[11px] font-semibold border bg-glass-strong border-glass-border text-muted cursor-pointer"
              >
                Elegir fecha
              </button>
            </div>
          ) : null}
        </div>

        {/* Billetera destino (+ preview saldo antes -> después) */}
        <div className="space-y-2">
          <GlassSelectRow
            id="pending-confirm-wallet"
            label="Billetera destino"
            value={selectedWallet?.name ?? "Seleccionar"}
            meta={
              selectedWallet
                ? `${fmtMoney(beforeBalance, currency)} → ${fmtMoney(afterBalance, currency)}`
                : undefined
            }
            accentColor={selectedWallet?.color}
            icon={
              selectedWallet ? (
                <WalletIcon
                  kind={selectedWallet.kind}
                  name={selectedWallet.name}
                  className="h-4 w-4"
                />
              ) : undefined
            }
            disabled={isYield}
            expanded={walletPickerOpen}
            onClick={() => {
              if (!isYield) setWalletPickerOpen((prev) => !prev);
            }}
          />

          {!isYield && walletPickerOpen ? (
            <div
              role="listbox"
              aria-label="Elegir billetera destino"
              onTouchStart={(e) => e.stopPropagation()}
              className="animate-grow-up rounded-[var(--radius-md)] bg-glass-popover border border-glass-border backdrop-blur-xl p-1.5 shadow-[var(--glass-shadow-md),inset_0_1px_0_var(--glass-inset)] max-h-44 overflow-y-auto space-y-0.5"
            >
              {activeWallets.map((w) => {
                const active = w.id === walletId;
                const bal = currency === "USD" ? w.availableUsd : w.availableArs;
                return (
                  <button
                    key={w.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => {
                      setWalletId(w.id);
                      setWalletPickerOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] text-left text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? "bg-foreground text-background"
                        : "text-foreground hover:bg-pill"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={`inline-flex h-5 w-5 items-center justify-center rounded-[5px] shrink-0 overflow-hidden ${
                          active ? "ring-1 ring-background/30" : ""
                        }`}
                        style={{ backgroundColor: w.color, color: "#FFFBF7" }}
                      >
                        <WalletIcon
                          kind={w.kind}
                          name={w.name}
                          className="h-3 w-3 shrink-0"
                        />
                      </span>
                      <span className="truncate">{w.name}</span>
                    </span>
                    <span
                      className={`font-mono text-[11px] font-semibold tabular-nums shrink-0 ${
                        active ? "text-background/80" : "text-muted"
                      }`}
                    >
                      {fmtMoney(bal, currency)}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}

          {!isYield && reserves.length > 0 ? (
            <div className="space-y-1.5">
              <GlassSelectRow
                id="pending-confirm-reserve"
                label="Bolsillo dentro de la billetera"
                value={selectedReserve?.name ?? "Libre para gastar"}
                accent={selectedReserve ? undefined : "neutral"}
                accentColor={selectedReserve?.color}
                expanded={reservePickerOpen}
                onClick={() => setReservePickerOpen((prev) => !prev)}
              />
              {reservePickerOpen ? (
                <div
                  role="listbox"
                  aria-label="Elegir bolsillo destino"
                  onTouchStart={(e) => e.stopPropagation()}
                  className="animate-grow-up rounded-[var(--radius-md)] bg-glass-popover border border-glass-border backdrop-blur-xl p-1.5 shadow-[var(--glass-shadow-md),inset_0_1px_0_var(--glass-inset)] max-h-40 overflow-y-auto space-y-0.5"
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected={reserveId === ""}
                    onClick={() => {
                      setReserveId("");
                      setReservePickerOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] text-left text-xs font-medium transition-colors cursor-pointer ${
                      reserveId === ""
                        ? "bg-foreground text-background"
                        : "text-foreground hover:bg-pill"
                    }`}
                  >
                    <span>Libre para gastar</span>
                    {reserveId === "" ? <Check className="h-3.5 w-3.5" /> : null}
                  </button>
                  {reserves.map((r) => {
                    const active = r.id === reserveId;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => {
                          setReserveId(r.id);
                          setReservePickerOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] text-left text-xs font-medium transition-colors cursor-pointer ${
                          active
                            ? "bg-foreground text-background"
                            : "text-foreground hover:bg-pill"
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: r.color }}
                          />
                          <span className="truncate">{r.name}</span>
                        </span>
                        {active ? <Check className="h-3.5 w-3.5" /> : null}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Nota opcional */}
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Nota opcional..."
          aria-label="Nota opcional"
          className="w-full h-10 px-3.5 rounded-[14px] bg-glass-subtle border border-glass-border text-xs font-medium text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-income/40 focus:border-income"
        />

        {/* Banner resumen de impacto */}
        <div className="rounded-[var(--radius-md)] bg-income-soft border border-income/20 px-3.5 py-2.5 flex items-center gap-2.5 text-[12px] text-foreground">
          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface text-income shadow-xs">
            <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
          </span>
          <p className="leading-snug">
            Se asentará un ingreso de{" "}
            <strong className="font-mono text-income tabular-nums">
              +{fmtMoney(parsedAmount, currency)}
            </strong>{" "}
            en <strong>{selectedWallet?.name ?? "tu billetera"}</strong>
            {hasPocketBreakdown && yieldItem
              ? ` (repartido en ${parsedPocketAllocations.filter((p) => p.amount > 0).length} ${parsedPocketAllocations.filter((p) => p.amount > 0).length === 1 ? "bolsillo" : "bolsillos"})`
              : ""}{" "}
            con fecha <strong>{formatDate(effectiveDate)}</strong>.
          </p>
        </div>
      </form>
    </BottomSheet>
  );
}
