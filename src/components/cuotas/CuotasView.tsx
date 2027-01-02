"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  AlertTriangle,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  Layers,
  Loader2,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import {
  deleteInstallment,
  payInstallmentCuotaWithTransaction,
  toggleInstallmentCuota,
} from "@/app/cuotas/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { DatePicker } from "@/components/DatePicker";
import { useHeaderAction } from "@/components/HeaderActionContext";
import { SelectField } from "@/components/SelectField";
import { WalletIcon } from "@/components/WalletIcon";
import { InstallmentFormModal } from "@/components/cuotas/InstallmentFormModal";
import { InstallmentLimitModal } from "@/components/cuotas/InstallmentLimitModal";
import {
  FilterPill,
  GlassButton,
  PaginationBar,
  SegmentedControl,
} from "@/components/ui";
import {
  formatCurrency,
  formatDate,
  formatUsd,
  getTodayIsoDate,
} from "@/lib/format";
import {
  formatDueStatusLabel,
  formatMonthYearEs,
  formatShortDateEs,
  summarizeInstallments,
  type Installment,
  type InstallmentComputed,
  type InstallmentPayment,
  type InstallmentSettings,
} from "@/lib/installments";
import type { TransactionsPageResult } from "@/lib/queries/transactions-page";
import {
  computeLedgerState,
  computeReserveLimitMetrics,
  type Reserve,
  type Transaction,
  type Wallet,
} from "@/lib/wallets";

type StatusFilter = "active" | "completed" | "all";

const HISTORY_PAGE_SIZE = 20;

interface CuotasViewProps {
  installments: Installment[];
  installmentPayments: InstallmentPayment[];
  settings: InstallmentSettings;
  wallets: Wallet[];
  reserves: Reserve[];
  transactions: Transaction[];
  initialPaymentsPage: TransactionsPageResult;
  currentMonthKey: string;
  todayIso: string;
  usdRate: number | null;
  usdRateLabel: string | null;
}

export function CuotasView({
  installments,
  installmentPayments,
  settings,
  wallets,
  reserves,
  transactions,
  initialPaymentsPage,
  currentMonthKey,
  todayIso,
  usdRate,
  usdRateLabel,
}: CuotasViewProps) {
  const [isPending, startTransition] = useTransition();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("active");
  const [providerFilter, setProviderFilter] = useState<string | null>(null);
  const [paymentsPage, setPaymentsPage] =
    useState<TransactionsPageResult>(initialPaymentsPage);
  const [prevInitialPaymentsPage, setPrevInitialPaymentsPage] =
    useState(initialPaymentsPage);
  const [isLoadingPage, setIsLoadingPage] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  if (prevInitialPaymentsPage !== initialPaymentsPage) {
    setPrevInitialPaymentsPage(initialPaymentsPage);
    setPaymentsPage(initialPaymentsPage);
    setIsLoadingPage(false);
    setPageError(null);
  }

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const [formOpen, setFormOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [editingPlan, setEditingPlan] = useState<Installment | null>(null);
  const [limitOpen, setLimitOpen] = useState(false);
  const [limitKey, setLimitKey] = useState(0);
  const [planToDelete, setPlanToDelete] = useState<Installment | null>(null);

  const [payingTarget, setPayingTarget] = useState<{
    computed: InstallmentComputed;
    cuotaNumber: number;
  } | null>(null);
  const [payMode, setPayMode] = useState<"wallet" | "historical">("wallet");
  const [payWalletId, setPayWalletId] = useState("");
  const [payReserveId, setPayReserveId] = useState("");
  const [payDate, setPayDate] = useState("");
  const [payError, setPayError] = useState<string | null>(null);

  const ledger = useMemo(
    () => computeLedgerState(wallets, reserves, transactions, currentMonthKey),
    [wallets, reserves, transactions, currentMonthKey]
  );

  const { computedPlans, summary } = useMemo(
    () =>
      summarizeInstallments(
        installments,
        installmentPayments,
        usdRate,
        todayIso,
        currentMonthKey
      ),
    [installments, installmentPayments, usdRate, todayIso, currentMonthKey]
  );

  const { limitProgress, limitStatus } = useMemo(
    () =>
      computeReserveLimitMetrics(
        settings.monthly_limit,
        settings.alert_pct,
        summary.totalMonthlyEstimatedArs
      ),
    [settings, summary.totalMonthlyEstimatedArs]
  );

  const currentMonthLabel = useMemo(
    () => formatMonthYearEs(currentMonthKey),
    [currentMonthKey]
  );

  const providers = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const item of computedPlans) {
      const p = item.plan.provider?.trim();
      if (p && !seen.has(p)) {
        seen.add(p);
        list.push(p);
      }
    }
    return list;
  }, [computedPlans]);

  const activePlans = useMemo(
    () => computedPlans.filter((c) => !c.isCompleted),
    [computedPlans]
  );
  const completedPlans = useMemo(
    () => computedPlans.filter((c) => c.isCompleted),
    [computedPlans]
  );

  const matchesProvider = (item: InstallmentComputed) =>
    !providerFilter || item.plan.provider?.trim() === providerFilter;

  const visibleActivePlans = useMemo(
    () => activePlans.filter(matchesProvider),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activePlans, providerFilter]
  );
  const visibleCompletedPlans = useMemo(
    () => completedPlans.filter(matchesProvider),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [completedPlans, providerFilter]
  );

  const showActiveSection =
    (statusFilter === "active" || statusFilter === "all") &&
    visibleActivePlans.length > 0;
  const showCompletedSection =
    (statusFilter === "completed" || statusFilter === "all") &&
    visibleCompletedPlans.length > 0;

  // For mobile convenience, when on "Activas" and there are completed plans and no provider filter,
  // also show a compact preview of completed plans matching Doop `JkY3VI9mNo`.
  const upcomingPlans = useMemo(
    () =>
      activePlans
        .filter((item) => item.nextDueDate && item.nextInstallmentNumber !== null)
        .sort((a, b) => (a.nextDueDate ?? "").localeCompare(b.nextDueDate ?? ""))
        .slice(0, 4),
    [activePlans]
  );

  const nextUpcomingDate = upcomingPlans[0]?.nextDueDate ?? null;

  const upcomingTotalArs = useMemo(() => {
    const rate = usdRate && usdRate > 0 ? usdRate : 0;
    return upcomingPlans.reduce((sum, item) => {
      const amount = Number(item.plan.installment_amount) || 0;
      return sum + (item.plan.currency === "USD" ? amount * rate : amount);
    }, 0);
  }, [upcomingPlans, usdRate]);

  const recentPayments = useMemo(() => {
    const plansById = new Map(computedPlans.map((c) => [c.plan.id, c]));
    const paymentByTxId = new Map<string, InstallmentPayment>();
    for (const p of installmentPayments) {
      if (p.transaction_id) {
        paymentByTxId.set(p.transaction_id, p);
      }
    }

    return paymentsPage.items.map((tx) => {
      const payment = paymentByTxId.get(tx.id) ?? null;
      const computed = payment
        ? plansById.get(payment.installment_id) ?? null
        : null;
      const wallet = tx.from_wallet_id
        ? ledger.walletsById.get(tx.from_wallet_id) ?? null
        : computed?.plan.wallet_id
          ? ledger.walletsById.get(computed.plan.wallet_id) ?? null
          : null;
      return { tx, payment, computed, wallet };
    });
  }, [computedPlans, installmentPayments, paymentsPage.items, ledger.walletsById]);

  async function handlePaymentsPageChange(nextPage: number) {
    if (nextPage === paymentsPage.page) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsLoadingPage(true);
    setPageError(null);

    try {
      const res = await fetch(
        `/api/transactions?installmentOnly=true&page=${nextPage}&pageSize=${HISTORY_PAGE_SIZE}`,
        { signal: controller.signal }
      );
      if (!res.ok) {
        throw new Error("No se pudo cargar esa página de cuotas pagas.");
      }
      const data = (await res.json()) as TransactionsPageResult;
      if (abortRef.current === controller) {
        setPaymentsPage(data);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      if (abortRef.current === controller) {
        setPageError(
          error instanceof Error
            ? error.message
            : "Error al cargar el historial de cuotas."
        );
      }
    } finally {
      if (abortRef.current === controller) {
        setIsLoadingPage(false);
      }
    }
  }

  const roundedLimitPct = Math.round(limitProgress ?? 0);
  const remainingLimit =
    settings.monthly_limit !== null
      ? Math.round(settings.monthly_limit - summary.totalMonthlyEstimatedArs)
      : null;

  function openNewPlan() {
    setEditingPlan(null);
    setFormKey((k) => k + 1);
    setFormOpen(true);
  }

  function openLimitModal() {
    setLimitKey((k) => k + 1);
    setLimitOpen(true);
  }

  function openPayCuotaSheet(computed: InstallmentComputed, cuotaNumber: number) {
    setPayingTarget({ computed, cuotaNumber });
    setPayMode(ledger.activeWallets.length > 0 ? "wallet" : "historical");
    setPayWalletId(computed.plan.wallet_id ?? ledger.activeWallets[0]?.id ?? "");
    setPayReserveId(computed.plan.reserve_id ?? "");
    setPayDate(getTodayIsoDate());
    setPayError(null);
  }

  function handleUnmarkCuota(installmentId: string, cuotaNumber: number) {
    startTransition(async () => {
      await toggleInstallmentCuota({
        installmentId,
        installmentNumber: cuotaNumber,
        paid: false,
      });
    });
  }

  function handleConfirmPayCuota(e: React.FormEvent) {
    e.preventDefault();
    if (!payingTarget) return;
    const { computed, cuotaNumber } = payingTarget;
    setPayError(null);

    startTransition(async () => {
      if (payMode === "historical") {
        const res = await toggleInstallmentCuota({
          installmentId: computed.plan.id,
          installmentNumber: cuotaNumber,
          paid: true,
          paidAt: payDate,
        });
        if (res.error) setPayError(res.error);
        else setPayingTarget(null);
      } else {
        if (!payWalletId) {
          setPayError("Elegí la billetera desde donde salió la plata.");
          return;
        }
        const res = await payInstallmentCuotaWithTransaction({
          installmentId: computed.plan.id,
          installmentNumber: cuotaNumber,
          installmentsCount: computed.plan.installments_count,
          purchaseName: computed.plan.name,
          amount: computed.plan.installment_amount,
          currency: computed.plan.currency,
          walletId: payWalletId,
          reserveId: payReserveId || null,
          note: computed.plan.note,
          paidAt: payDate,
        });
        if (res.error) setPayError(res.error);
        else setPayingTarget(null);
      }
    });
  }

  useHeaderAction({
    label: "Nueva compra",
    onClick: openNewPlan,
  });

  function renderPlanCard(item: InstallmentComputed) {
    const { plan } = item;
    const fmt = (n: number) =>
      plan.currency === "USD" ? formatUsd(n) : formatCurrency(n);
    const wallet = plan.wallet_id ? ledger.walletsById.get(plan.wallet_id) : null;

    const cardHighlightClass = item.isOverdue
      ? "border-brand-red/40 shadow-[0_4px_12px_rgba(168,35,35,0.08),0_1px_3px_rgba(74,62,54,0.04),0_0_0_1px_rgba(168,35,35,0.20),inset_0_1.5px_0_var(--glass-inset)]"
      : item.isDueSoon
        ? "border-warning/40 shadow-[0_4px_12px_rgba(184,110,20,0.07),0_1px_3px_rgba(74,62,54,0.04),0_0_0_1px_rgba(184,110,20,0.20),inset_0_1.5px_0_var(--glass-inset)]"
        : "";

    return (
      <article
        key={plan.id}
        className={`glass-panel rounded-[var(--radius-lg)] p-3.5 sm:p-[18px] flex flex-col gap-3 sm:gap-3.5 ${
          item.isCompleted ? "opacity-92" : ""
        } ${cardHighlightClass}`}
      >
        {/* Top info row */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-[14px] sm:text-[15px] font-bold tracking-[-0.015em] text-foreground truncate">
                {plan.name}
              </h3>
              {plan.provider ? (
                <span className="inline-flex items-center px-2 py-[3px] rounded-full bg-pill text-muted text-[10px] font-semibold">
                  {plan.provider}
                </span>
              ) : null}
              {item.isCompleted ? (
                <span className="inline-flex items-center gap-1 px-2 py-[3px] rounded-full bg-income-soft text-income text-[10px] font-bold">
                  <CheckCircle2 className="h-[11px] w-[11px]" strokeWidth={2.4} />
                  Finalizada
                </span>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] sm:text-[12px] text-muted">
              <span className="font-mono font-semibold text-foreground tabular-nums">
                {item.paidCount}/{plan.installments_count} pagas ·{" "}
                {fmt(plan.installment_amount)}/mes
              </span>
              {item.nextDueDate && item.daysUntilDue !== null ? (
                <span
                  className={`inline-flex items-center gap-1 font-semibold ${
                    item.isOverdue
                      ? "text-brand-red"
                      : item.isDueSoon
                        ? "text-warning"
                        : "text-muted"
                  }`}
                >
                  <Calendar className="h-3 w-3 shrink-0" />
                  {formatDueStatusLabel(item.daysUntilDue)} (
                  {formatShortDateEs(item.nextDueDate)})
                </span>
              ) : null}
            </div>

            {wallet || plan.reminder_enabled || plan.note ? (
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] sm:text-[12px] text-muted">
                {wallet ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] overflow-hidden text-[#FFFBF7]"
                      style={{ backgroundColor: wallet.color }}
                    >
                      <WalletIcon
                        kind={wallet.kind}
                        name={wallet.name}
                        className="h-2.5 w-2.5 shrink-0"
                      />
                    </span>
                    {wallet.name}
                  </span>
                ) : null}
                {plan.reminder_enabled && !item.isCompleted ? (
                  <span className="inline-flex items-center gap-1 text-warning font-medium">
                    <Bell className="h-3 w-3 shrink-0" />
                    Aviso {plan.reminder_days_before}d antes
                  </span>
                ) : null}
                {plan.note ? (
                  <span className="truncate max-w-[200px]">{plan.note}</span>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="text-right shrink-0">
            <div className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-[0.05em] text-muted">
              Deuda rest.
            </div>
            <div
              className={`mt-0.5 font-mono text-[16px] sm:text-[20px] font-bold tracking-[-0.03em] tabular-nums ${
                item.isCompleted ? "text-income" : "text-foreground"
              }`}
            >
              {fmt(item.remainingAmount)}
            </div>
          </div>
        </div>

        {/* Barra de progreso */}
        <div className="h-[5px] sm:h-[6px] rounded-full bg-pill overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              item.isCompleted ? "bg-income" : "bg-foreground"
            }`}
            style={{ width: `${Math.min(100, item.progressPct)}%` }}
          />
        </div>

        {/* Chips de cuotas */}
        <div className="flex flex-wrap gap-[5px] sm:gap-1.5">
          {Array.from({ length: plan.installments_count }, (_, idx) => {
            const num = idx + 1;
            const payment = item.paymentsByNumber[num];
            const isPaid = Boolean(payment);
            const isNext = num === item.nextInstallmentNumber;
            return (
              <button
                key={num}
                type="button"
                disabled={isPending}
                onClick={() => {
                  if (isPaid) {
                    handleUnmarkCuota(plan.id, num);
                  } else {
                    openPayCuotaSheet(item, num);
                  }
                }}
                title={
                  isPaid
                    ? `Cuota ${num} paga el ${formatDate(payment.paid_at)} (tocar para desmarcar)`
                    : `Pagar cuota ${num}`
                }
                className={`h-[27px] sm:h-[30px] min-w-[28px] sm:min-w-[34px] px-1.5 sm:px-[9px] rounded-[8px] sm:rounded-[var(--radius-sm)] font-mono text-[10px] sm:text-[11px] font-bold tabular-nums inline-flex items-center justify-center gap-0.5 sm:gap-1 border transition-all cursor-pointer disabled:opacity-60 ${
                  isPaid
                    ? "bg-income-soft text-income border-income/25 hover:opacity-85"
                    : isNext
                      ? "bg-foreground text-background border-transparent shadow-[0_2px_6px_rgba(74,62,54,0.10)] hover:bg-ink-soft"
                      : "bg-pill text-muted border-transparent hover:text-foreground hover:bg-border/75"
                }`}
              >
                {isPaid ? (
                  <Check className="h-[10px] w-[10px] sm:h-[11px] sm:w-[11px]" strokeWidth={3} />
                ) : null}
                <span>{num}</span>
              </button>
            );
          })}
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-between gap-2.5 pt-2.5 sm:pt-3 border-t border-[var(--glass-divider)] mt-auto">
          {!item.isCompleted && item.nextInstallmentNumber !== null ? (
            <GlassButton
              tone="primary"
              size="sm"
              onClick={() =>
                openPayCuotaSheet(item, item.nextInstallmentNumber!)
              }
              icon={<Check className="h-[13px] w-[13px]" strokeWidth={2.5} />}
              label={`Pagar cuota ${item.nextInstallmentNumber}/${plan.installments_count}`}
            />
          ) : (
            <span className="text-[12px] font-semibold text-income">
              Todas las cuotas pagas
            </span>
          )}

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setEditingPlan(plan);
                setFormKey((k) => k + 1);
                setFormOpen(true);
              }}
              aria-label="Editar compra"
              className="h-[30px] w-[30px] sm:h-[34px] sm:w-[34px] rounded-[9px] sm:rounded-[var(--radius-sm)] border border-border bg-glass-subtle text-muted hover:text-foreground hover:bg-glass-strong inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <Pencil className="h-[13px] w-[13px] sm:h-[14px] sm:w-[14px]" />
            </button>
            <button
              type="button"
              onClick={() => setPlanToDelete(plan)}
              aria-label="Eliminar compra"
              className="h-[30px] w-[30px] sm:h-[34px] sm:w-[34px] rounded-[9px] sm:rounded-[var(--radius-sm)] border border-border bg-glass-subtle text-muted hover:bg-brand-red hover:text-on-accent hover:border-brand-red-hover sm:bg-brand-red sm:text-on-accent sm:border-[rgba(138,27,27,0.28)] sm:shadow-[0_5px_12px_rgba(168,35,35,0.24),inset_0_1px_0_rgba(255,255,255,0.20)] sm:hover:bg-brand-red-hover inline-flex items-center justify-center transition-all cursor-pointer"
            >
              <Trash2 className="h-[13px] w-[13px] sm:h-[14px] sm:w-[14px]" />
            </button>
          </div>
        </div>
      </article>
    );
  }

  const limitValueColor =
    limitStatus === "exceeded"
      ? "text-brand-red"
      : limitStatus === "warning"
        ? "text-warning"
        : "text-foreground";

  const limitBarColor =
    limitStatus === "exceeded"
      ? "bg-brand-red"
      : limitStatus === "warning"
        ? "bg-warning"
        : "bg-foreground";

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Page Header */}
      <header className="flex items-center justify-between gap-3 px-0.5 animate-glass-reveal">
        <div className="min-w-0">
          <h1 className="text-[21px] sm:text-[24px] font-bold tracking-[-0.025em] leading-[1.15] sm:leading-[1.2] text-foreground">
            Cuotas
          </h1>
          <p className="mt-0.5 text-[12px] sm:text-[13px] text-muted truncate">
            <span className="hidden sm:inline">
              Compras financiadas y vencimientos ·{" "}
            </span>
            {currentMonthLabel}
          </p>
        </div>

        <GlassButton
          tone="glass"
          size="md"
          onClick={openLimitModal}
          icon={<SlidersHorizontal className="h-[14px] w-[14px]" strokeWidth={2} />}
          className="h-[34px] px-3 text-[12px] sm:h-10 sm:px-4 sm:text-[13px]"
        >
          <span className="sm:hidden">Límite</span>
          <span className="hidden sm:inline">Límite mensual</span>
        </GlassButton>
      </header>

      {/* Hero Summary Glass Panel */}
      <section
        aria-label="Resumen de cuotas"
        className="glass-panel rounded-[var(--radius-xl)] p-3 sm:p-3 grid grid-cols-1 md:grid-cols-[1.28fr_1fr_1.12fr] gap-2.5 sm:gap-3 items-stretch animate-glass-reveal"
      >
        {/* Deuda pendiente */}
        <div className="flex flex-col justify-between p-1 sm:px-3.5 sm:py-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
              Deuda pendiente
            </span>
            <span className="inline-flex items-center px-2 sm:px-2.5 py-[3px] rounded-full bg-warning-soft text-warning font-mono text-[10px] sm:text-[11px] font-bold tabular-nums shrink-0">
              {summary.totalRemainingInstallments}{" "}
              {summary.totalRemainingInstallments === 1
                ? "cuota rest."
                : "cuotas rest."}
            </span>
          </div>

          <div className="my-1.5 sm:my-2.5">
            <div className="font-mono text-[30px] sm:text-[36px] font-bold tracking-[-0.04em] leading-[1.05] text-brand-red tabular-nums truncate">
              {formatCurrency(summary.remainingArsSum)}
            </div>
            {summary.remainingUsdSum > 0 ? (
              <div className="mt-0.5 font-mono text-[13px] sm:text-sm font-semibold text-brand-red tabular-nums">
                + {formatUsd(summary.remainingUsdSum)}
              </div>
            ) : null}
          </div>

          <div className="hidden sm:flex items-center justify-between gap-2 text-[12px] text-muted">
            <span>
              {summary.activePlansCount}{" "}
              {summary.activePlansCount === 1
                ? "compra activa"
                : "compras activas"}
            </span>
            <span className="font-mono font-semibold text-foreground tabular-nums">
              {summary.totalPaidInstallments}/{summary.totalInstallmentsCount}{" "}
              pagas
            </span>
          </div>
        </div>

        {/* Por mes & Límite mensual (1 col row on mobile, 2 cols on sm, inline on md+) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:contents gap-2">
          {/* Por mes */}
          <div className="glass-well rounded-[14px] sm:rounded-[var(--radius-md)] px-3.5 py-3 sm:p-4 flex flex-row sm:flex-col items-center sm:items-stretch justify-between gap-3 sm:gap-0 min-w-0">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="min-w-0">
                <span className="block text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.05em] text-muted">
                  Por mes
                </span>
                <span className="sm:hidden block text-[11px] text-muted leading-tight mt-0.5 truncate">
                  {summary.activePlansCount}{" "}
                  {summary.activePlansCount === 1 ? "activa" : "activas"}
                </span>
              </div>
              <span className="hidden sm:inline-flex h-[30px] w-[30px] rounded-full bg-warning-soft text-warning items-center justify-center shrink-0">
                <Layers className="h-[15px] w-[15px]" strokeWidth={2} />
              </span>
            </div>

            <div className="sm:my-2.5 text-right sm:text-left shrink-0 sm:shrink min-w-0">
              <div className="font-mono text-[18px] sm:text-[26px] font-bold tracking-[-0.03em] text-foreground tabular-nums whitespace-nowrap sm:truncate">
                {formatCurrency(summary.totalMonthlyEstimatedArs)}
              </div>
            </div>

            <div className="hidden sm:block text-[12px] text-muted truncate">
              {nextUpcomingDate ? (
                <>
                  Próximo vto.:{" "}
                  <strong className="text-warning font-semibold">
                    {formatShortDateEs(nextUpcomingDate)}
                  </strong>
                </>
              ) : (
                <>
                  {summary.activePlansCount}{" "}
                  {summary.activePlansCount === 1
                    ? "compra activa"
                    : "compras activas"}
                </>
              )}
            </div>
          </div>

          {/* Límite mensual */}
          <div className="glass-well rounded-[14px] sm:rounded-[var(--radius-md)] px-3.5 py-3 sm:p-4 flex flex-row sm:flex-col items-center sm:items-stretch justify-between gap-3 sm:gap-0 min-w-0">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="min-w-0">
                <span className="block text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.05em] text-muted truncate">
                  Límite mensual
                </span>
                {settings.monthly_limit ? (
                  <span
                    className={`sm:hidden block font-mono text-[11px] font-bold leading-tight mt-0.5 tabular-nums ${limitValueColor}`}
                  >
                    {roundedLimitPct}% usado
                  </span>
                ) : (
                  <span className="sm:hidden block text-[11px] text-muted leading-tight mt-0.5">
                    Opcional
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={openLimitModal}
                className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-foreground hover:underline cursor-pointer shrink-0"
              >
                <SlidersHorizontal className="h-3 w-3" strokeWidth={2.1} />
                <span>{settings.monthly_limit ? "Editar" : "Definir"}</span>
              </button>
            </div>

            <div className="sm:my-2 flex items-baseline justify-end sm:justify-between gap-2 min-w-0 shrink-0 sm:shrink text-right sm:text-left">
              <div
                className={`sm:hidden font-mono text-[18px] font-bold tracking-[-0.025em] tabular-nums whitespace-nowrap ${
                  settings.monthly_limit ? "text-foreground" : "text-muted"
                }`}
              >
                {settings.monthly_limit
                  ? formatCurrency(settings.monthly_limit)
                  : "Sin límite"}
              </div>
              <div
                className={`hidden sm:block font-mono text-[26px] font-bold tracking-[-0.03em] tabular-nums ${
                  settings.monthly_limit ? limitValueColor : "text-foreground"
                }`}
              >
                {settings.monthly_limit ? `${roundedLimitPct}%` : "Sin límite"}
              </div>
              {settings.monthly_limit ? (
                <span className="hidden sm:inline font-mono text-[11px] text-muted tabular-nums shrink-0">
                  Tope {formatCurrency(settings.monthly_limit)}
                </span>
              ) : null}
            </div>

            <div className="hidden sm:block">
              <div className="h-[5px] sm:h-[6px] rounded-full bg-pill overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${limitBarColor}`}
                  style={{
                    width: `${
                      settings.monthly_limit
                        ? Math.min(100, Math.max(0, roundedLimitPct))
                        : 0
                    }%`,
                  }}
                />
              </div>
              <div className="hidden sm:flex mt-1.5 items-center justify-between gap-2 text-[11px] text-muted tabular-nums">
                {settings.monthly_limit ? (
                  <>
                    <span>Alerta al {settings.alert_pct}%</span>
                    <span className="font-semibold text-foreground">
                      {remainingLimit !== null && remainingLimit >= 0
                        ? `${formatCurrency(remainingLimit)} disp.`
                        : `${formatCurrency(Math.abs(remainingLimit ?? 0))} exc.`}
                    </span>
                  </>
                ) : (
                  <span>Opcional para evitar pasarte</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Warning / Exceeded Banner */}
      {limitStatus === "exceeded" || limitStatus === "warning" ? (
        <div
          className={`flex items-start sm:items-center gap-2 sm:gap-2.5 rounded-[var(--radius-md)] sm:rounded-[var(--radius-lg)] border px-3 py-2.5 sm:px-4 sm:py-3 text-[11.5px] sm:text-[13px] leading-snug ${
            limitStatus === "exceeded"
              ? "bg-brand-red-soft border-brand-red/25 text-brand-red"
              : "bg-warning-soft border-warning/28 text-warning shadow-[0_4px_14px_rgba(184,110,20,0.06)]"
          }`}
        >
          <AlertTriangle className="h-[15px] w-[15px] sm:h-[17px] sm:w-[17px] shrink-0 mt-0.5 sm:mt-0" strokeWidth={2.1} />
          <span>
            <span className="sm:hidden">
              Estás al <strong className="font-mono font-bold">{roundedLimitPct}%</strong> de tu límite mensual en cuotas
              {remainingLimit !== null && remainingLimit >= 0
                ? ` (${formatCurrency(remainingLimit)} disp.).`
                : "."}
            </span>
            <span className="hidden sm:inline">
              Tus cuotas mensuales (
              <strong className="font-mono font-bold">
                {formatCurrency(summary.totalMonthlyEstimatedArs)}
              </strong>
              ) están al{" "}
              <strong className="font-mono font-bold">
                {roundedLimitPct}%
              </strong>{" "}
              de tu límite (
              <strong className="font-mono font-bold">
                {formatCurrency(settings.monthly_limit ?? 0)}
              </strong>
              ).
            </span>
          </span>
        </div>
      ) : null}

      {/* Próximos vencimientos (prioridad alta, justo debajo del resumen) */}
      {upcomingPlans.length > 0 && !providerFilter ? (
        <section
          aria-label="Próximos vencimientos"
          className="glass-well rounded-[var(--radius-lg)] p-4 sm:p-[18px] flex flex-col gap-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
              Próximos vencimientos
            </span>
            <span className="text-[11px] text-muted">
              Total comprometido próximo:{" "}
              <strong className="font-mono text-foreground tabular-nums">
                {formatCurrency(upcomingTotalArs)}
              </strong>
            </span>
          </div>

          <div className="flex flex-col">
            {upcomingPlans.map((item, idx) => (
              <div key={item.plan.id}>
                {idx > 0 ? (
                  <div className="h-px bg-[var(--glass-divider)] my-2" />
                ) : null}
                <div className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="text-foreground font-semibold truncate">
                    {item.plan.name} · Cuota {item.nextInstallmentNumber}/
                    {item.plan.installments_count}
                  </span>
                  <span
                    className={`font-mono font-bold tabular-nums shrink-0 ${
                      item.isOverdue
                        ? "text-brand-red"
                        : item.isDueSoon
                          ? "text-warning"
                          : "text-foreground"
                    }`}
                  >
                    {item.nextDueDate
                      ? `${formatShortDateEs(item.nextDueDate)} · `
                      : ""}
                    {item.plan.currency === "USD"
                      ? formatUsd(item.plan.installment_amount)
                      : formatCurrency(item.plan.installment_amount)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {computedPlans.length === 0 ? (
        <div className="glass-panel rounded-[var(--radius-xl)] p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-pill text-foreground">
            <Layers className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-bold text-foreground">
            No tenés compras en cuotas activas
          </h2>
          <p className="mt-1 mx-auto max-w-sm text-sm text-muted">
            Cargá compras con Mercado Crédito u otras financiaciones para ver tu
            deuda pendiente y descontar cada cuota de tu billetera al pagarla.
          </p>
          <div className="mt-5 flex justify-center">
            <GlassButton
              tone="primary"
              size="md"
              onClick={openNewPlan}
              icon={<Plus className="h-4 w-4 text-brand-red" strokeWidth={2.5} />}
              label="Nueva compra en cuotas"
            />
          </div>
        </div>
      ) : (
        <>
          {/* Status Filter & Provider Chips */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 sm:gap-3 flex-wrap max-w-full">
              <div className="max-w-full py-0.5">
                <SegmentedControl
                  ariaLabel="Filtrar compras en cuotas por estado"
                  value={statusFilter}
                  onChange={setStatusFilter}
                  className="whitespace-nowrap"
                  options={[
                    {
                      value: "active",
                      label: (
                        <span className="inline-flex items-center gap-1.5">
                          <span>Activas</span>
                          <span className="font-mono text-[11px] opacity-70 tabular-nums">
                            {activePlans.length}
                          </span>
                        </span>
                      ),
                    },
                    {
                      value: "completed",
                      label: (
                        <span className="inline-flex items-center gap-1.5">
                          <span>Finalizadas</span>
                          <span className="font-mono text-[11px] opacity-70 tabular-nums">
                            {completedPlans.length}
                          </span>
                        </span>
                      ),
                    },
                    {
                      value: "all",
                      label: (
                        <span className="inline-flex items-center gap-1.5">
                          <span>Todas</span>
                          <span className="font-mono text-[11px] opacity-70 tabular-nums">
                            {computedPlans.length}
                          </span>
                        </span>
                      ),
                    },
                  ]}
                />
              </div>
              {providers.length > 0 ? (
                <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar sm:flex-wrap max-w-full -my-2 py-2 -mx-2 px-2 sm:mx-0 sm:px-0">
                  {providers.map((provider) => (
                    <FilterPill
                      key={provider}
                      active={providerFilter === provider}
                      onClick={() =>
                        setProviderFilter((prev) =>
                          prev === provider ? null : provider
                        )
                      }
                      label={provider}
                    />
                  ))}
                </div>
              ) : null}
            </div>
            <span className="hidden sm:inline text-[12px] text-muted">
              Tocá una cuota para pagar o desmarcar
            </span>
          </div>

          {/* Active Plans Section */}
          {showActiveSection ? (
            <section aria-label="Compras activas" className="space-y-3">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-2">
                  <h2 className="text-[14px] sm:text-[15px] font-bold tracking-[-0.015em] text-foreground">
                    Activas
                  </h2>
                  <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-full bg-pill text-foreground tabular-nums">
                    {visibleActivePlans.length}
                  </span>
                </div>
                <span className="font-mono text-[11px] sm:text-[12px] text-muted tabular-nums">
                  {formatCurrency(summary.totalMonthlyEstimatedArs)}/mes
                  <span className="hidden sm:inline">
                    {" "}
                    · {formatCurrency(summary.remainingArsSum)} rest.
                  </span>
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-3.5 items-stretch">
                {visibleActivePlans.map(renderPlanCard)}
              </div>
            </section>
          ) : null}

          {/* Completed Plans */}
          {showCompletedSection ? (
            <section aria-label="Compras finalizadas" className="space-y-3">
              <div className="flex items-center gap-2 px-0.5">
                <h2 className="text-[14px] sm:text-[15px] font-bold tracking-[-0.015em] text-muted">
                  Finalizadas
                </h2>
                <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-full bg-income-soft text-income tabular-nums">
                  {visibleCompletedPlans.length}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-3.5 items-stretch">
                {visibleCompletedPlans.map(renderPlanCard)}
              </div>
            </section>
          ) : null}

          {/* Empty filtered state */}
          {!showActiveSection && !showCompletedSection ? (
            <div className="glass-well rounded-[var(--radius-lg)] p-6 text-center text-sm text-muted">
              No hay compras que coincidan con los filtros seleccionados.
            </div>
          ) : null}

          {/* Últimos pagos de cuotas */}
          {paymentsPage.totalCount > 0 ? (
            <section aria-label="Historial de cuotas pagas" className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <h2 className="inline-flex items-center gap-2 text-[14px] sm:text-[15px] font-bold tracking-[-0.015em] text-foreground">
                  <span>Últimos pagos de cuotas ({paymentsPage.totalCount})</span>
                  {isLoadingPage ? (
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin text-muted"
                      aria-label="Cargando cuotas pagas"
                    />
                  ) : null}
                </h2>
                <span className="text-[12px] text-muted">
                  {currentMonthLabel}
                </span>
              </div>

              {pageError ? (
                <div
                  role="alert"
                  className="rounded-[var(--radius-md)] bg-brand-red-soft border border-brand-red/20 px-3 py-2 text-xs font-medium text-brand-red"
                >
                  {pageError}
                </div>
              ) : null}

              <div
                className={`glass-panel rounded-[var(--radius-xl)] overflow-hidden transition-opacity ${
                  isLoadingPage ? "opacity-60 pointer-events-none" : ""
                }`}
              >
                {recentPayments.map(({ tx, payment, computed, wallet }, idx) => {
                  const fmtAmt =
                    tx.currency === "USD"
                      ? `−${formatUsd(tx.amount)}`
                      : `−${formatCurrency(tx.amount)}`;
                  const routeParts = [
                    wallet?.name,
                    computed?.plan.provider ??
                      (computed?.isCompleted ? "Finalizada" : null),
                  ].filter(Boolean);

                  return (
                    <div key={tx.id}>
                      {idx > 0 ? (
                        <div className="h-px bg-[var(--glass-divider)] mx-4" />
                      ) : null}
                      <div className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-glass-subtle transition-colors">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <span className="inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[12px] bg-brand-red-soft text-brand-red">
                            {computed?.isCompleted ? (
                              <CheckCircle2 className="h-[17px] w-[17px]" strokeWidth={2} />
                            ) : (
                              <Layers className="h-[17px] w-[17px]" strokeWidth={2} />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-[13px] sm:text-[14px] font-semibold text-foreground truncate">
                                {computed ? computed.plan.name : (tx.name ?? "Cuota")}
                              </span>
                              {payment && computed ? (
                                <span className="shrink-0 text-[10.5px] sm:text-[11px] font-medium text-muted bg-pill px-2 py-0.5 rounded-full">
                                  Cuota {payment.installment_number}/
                                  {computed.plan.installments_count}
                                </span>
                              ) : null}
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] sm:text-[12px] text-muted truncate">
                              {routeParts.length > 0 ? (
                                <>
                                  <span className="truncate">
                                    {routeParts.join(" · ")}
                                  </span>
                                  <span className="opacity-55">·</span>
                                </>
                              ) : null}
                              <span className="shrink-0">
                                {formatShortDateEs(tx.transaction_date)}
                              </span>
                            </div>
                          </div>
                        </div>

                        <span className="font-mono text-[13px] sm:text-[14px] font-bold text-brand-red tabular-nums shrink-0">
                          {fmtAmt}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <PaginationBar
                page={paymentsPage.page}
                totalItems={paymentsPage.totalCount}
                pageSize={paymentsPage.pageSize}
                onPageChange={handlePaymentsPageChange}
                itemLabel="cuotas pagas"
              />
            </section>
          ) : null}
        </>
      )}

      <InstallmentFormModal
        key={`form-${formKey}`}
        open={formOpen}
        wallets={wallets}
        reserves={reserves}
        usdRate={usdRate}
        usdRateLabel={usdRateLabel}
        settings={settings}
        currentMonthlyArs={summary.totalMonthlyEstimatedArs}
        editingInstallment={editingPlan}
        onClose={() => setFormOpen(false)}
      />

      <InstallmentLimitModal
        key={`limit-${limitKey}`}
        open={limitOpen}
        settings={settings}
        currentMonthlyArs={summary.totalMonthlyEstimatedArs}
        onClose={() => setLimitOpen(false)}
      />

      {/* Sheet de pago de cuota */}
      <BottomSheet
        open={Boolean(payingTarget)}
        onClose={() => setPayingTarget(null)}
        disabled={isPending}
        title={
          payingTarget
            ? `Pagar cuota ${payingTarget.cuotaNumber}/${payingTarget.computed.plan.installments_count}`
            : "Pagar cuota"
        }
        description={
          payingTarget
            ? `${payingTarget.computed.plan.name} · ${
                payingTarget.computed.plan.currency === "USD"
                  ? formatUsd(payingTarget.computed.plan.installment_amount)
                  : formatCurrency(payingTarget.computed.plan.installment_amount)
              }`
            : ""
        }
      >
        <form onSubmit={handleConfirmPayCuota} className="space-y-4">
          {payError ? (
            <div className="rounded-[12px] bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red">
              {payError}
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-1 rounded-full bg-pill p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setPayMode("wallet")}
              className={`h-9 rounded-full transition-all cursor-pointer ${
                payMode === "wallet"
                  ? "bg-foreground text-background shadow-[0_2px_6px_rgba(74,62,54,0.10)]"
                  : "text-muted hover:text-foreground"
              }`}
            >
              Descontar de billetera
            </button>
            <button
              type="button"
              onClick={() => setPayMode("historical")}
              className={`h-9 rounded-full transition-all cursor-pointer ${
                payMode === "historical"
                  ? "bg-foreground text-background shadow-[0_2px_6px_rgba(74,62,54,0.10)]"
                  : "text-muted hover:text-foreground"
              }`}
            >
              Solo marcar paga
            </button>
          </div>

          {payMode === "wallet" ? (
            <>
              <div className="space-y-1.5">
                <label
                  htmlFor="cuota-pay-wallet"
                  className="block text-xs font-semibold text-foreground"
                >
                  ¿De qué billetera sale la plata?
                </label>
                <SelectField
                  id="cuota-pay-wallet"
                  surface="surface"
                  value={payWalletId}
                  onChange={setPayWalletId}
                  ariaLabel="Billetera de pago"
                  options={ledger.activeWallets.map((w) => ({
                    value: w.id,
                    label: w.name,
                    color: w.color,
                    walletKind: w.kind,
                  }))}
                />
              </div>

              {reserves.length > 0 ? (
                <div className="space-y-1.5">
                  <label
                    htmlFor="cuota-pay-reserve"
                    className="block text-xs font-semibold text-foreground"
                  >
                    ¿Sale de alguna reserva?{" "}
                    <span className="text-muted font-normal">(opcional)</span>
                  </label>
                  <SelectField
                    id="cuota-pay-reserve"
                    surface="surface"
                    value={payReserveId}
                    onChange={setPayReserveId}
                    ariaLabel="Reserva de pago"
                    options={[
                      { value: "", label: "Disponible" },
                      ...reserves.map((r) => ({
                        value: r.id,
                        label: r.name,
                        color: r.color,
                      })),
                    ]}
                  />
                </div>
              ) : null}
            </>
          ) : (
            <p className="glass-well rounded-[14px] p-3 text-xs text-muted">
              Útil si esta cuota ya la habías pagado antes de cargar tu saldo
              inicial y no querés descontarla de tu billetera actual.
            </p>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="cuota-pay-date"
              className="block text-xs font-semibold text-foreground"
            >
              Fecha de pago
            </label>
            <DatePicker
              id="cuota-pay-date"
              name="paid_at"
              required
              value={payDate}
              onChange={setPayDate}
            />
          </div>

          <div className="pt-3 border-t border-[var(--glass-divider)] flex items-center justify-end gap-2">
            <GlassButton
              tone="glass"
              size="md"
              onClick={() => setPayingTarget(null)}
              disabled={isPending}
              label="Cancelar"
            />
            <GlassButton
              type="submit"
              tone="primary"
              size="md"
              loading={isPending}
              icon={<Check className="h-[15px] w-[15px]" strokeWidth={2.4} />}
              label={isPending ? "Guardando..." : "Confirmar pago"}
            />
          </div>
        </form>
      </BottomSheet>

      <ConfirmDialog
        open={Boolean(planToDelete)}
        title={`Eliminar "${planToDelete?.name ?? ""}"`}
        description="Se eliminará el plan de cuotas. Los gastos ya registrados al pagar cuotas se conservarán en tu historial."
        confirmLabel="Eliminar"
        loading={isPending}
        onCancel={() => setPlanToDelete(null)}
        onConfirm={() => {
          if (!planToDelete) return;
          const id = planToDelete.id;
          startTransition(async () => {
            await deleteInstallment(id);
            setPlanToDelete(null);
          });
        }}
      />
    </div>
  );
}
