"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Handshake,
  Layers,
  Plus,
  RefreshCw,
  SkipForward,
  TrendingUp,
  Upload,
  Wallet as WalletLucide,
} from "lucide-react";
import { skipWalletYieldDay } from "@/app/billeteras/actions";
import { skipScheduledIncomeOccurrence } from "@/app/ingresos-programados/actions";
import { deleteTransaction } from "@/app/transacciones/actions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useHeaderAction } from "@/components/HeaderActionContext";
import { HorizontalCardCarousel } from "@/components/HorizontalCardCarousel";
import { ConfirmScheduledIncomeModal } from "@/components/scheduled-incomes/ConfirmScheduledIncomeModal";
import { WalletIcon } from "@/components/WalletIcon";
import { TransactionDetailModal } from "@/components/transactions/TransactionDetailModal";
import {
  TransactionFormModal,
  type TransactionFormPrefill,
} from "@/components/transactions/TransactionFormModal";
import { TransactionRow } from "@/components/transactions/TransactionRow";
import { ConfirmWalletYieldModal } from "@/components/wallets/ConfirmWalletYieldModal";
import { WalletFormModal } from "@/components/wallets/WalletFormModal";
import {
  formatCurrency,
  formatDate,
  formatUsd,
  getTodayIsoDate,
} from "@/lib/format";
import {
  summarizeInstallments,
  type Installment,
  type InstallmentPayment,
} from "@/lib/installments";
import {
  summarizePersonalDebts,
  type PersonalDebt,
  type PersonalDebtPayment,
} from "@/lib/personal-debts";
import {
  collectPendingScheduledIncomes,
  type ScheduledIncome,
  type ScheduledIncomeDueItem,
  type ScheduledIncomeOccurrence,
} from "@/lib/scheduled-incomes";
import type { TransactionOrigin } from "@/lib/transaction-origins";
import {
  collectPendingWalletYieldDays,
  computeWalletMonthlyYield,
  type PendingWalletYieldDay,
  type YieldProviderRate,
} from "@/lib/yields";
import {
  getMonthLabel,
  groupTransactionsByMonth,
  sumExternalFlow,
  summarizeTransactionsByCategory,
} from "@/lib/transactions";
import {
  computeLedgerState,
  type Reserve,
  type Transaction,
  type Wallet,
  type WalletYieldDay,
} from "@/lib/wallets";

type TxFilterTab = "all" | "expense" | "income" | "transfer" | "exchange";
type PeriodScope = "month" | "all";

interface HomeDashboardViewProps {
  wallets: Wallet[];
  reserves: Reserve[];
  transactions: Transaction[];
  installments: Installment[];
  installmentPayments: InstallmentPayment[];
  scheduledIncomes: ScheduledIncome[];
  scheduledIncomeOccurrences: ScheduledIncomeOccurrence[];
  personalDebts: PersonalDebt[];
  personalDebtPayments: PersonalDebtPayment[];
  originsByTxId: Record<string, TransactionOrigin>;
  yieldRates: Record<string, YieldProviderRate>;
  walletYieldDays: WalletYieldDay[];
  currentMonthKey: string;
  todayIso: string;
  usdRate: number | null;
}

export function HomeDashboardView({
  wallets,
  reserves,
  transactions,
  installments,
  installmentPayments,
  scheduledIncomes,
  scheduledIncomeOccurrences,
  personalDebts,
  personalDebtPayments,
  originsByTxId,
  yieldRates,
  walletYieldDays,
  currentMonthKey,
  todayIso,
  usdRate,
}: HomeDashboardViewProps) {
  const [period, setPeriod] = useState<PeriodScope>("month");
  const [txFilter, setTxFilter] = useState<TxFilterTab>("all");
  const [isPending, startTransition] = useTransition();

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txModalKey, setTxModalKey] = useState(0);
  const [txDefaultDate, setTxDefaultDate] = useState(todayIso);
  const [txPrefill, setTxPrefill] = useState<TransactionFormPrefill>({});
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [txToDelete, setTxToDelete] = useState<Transaction | null>(null);

  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [walletModalKey, setWalletModalKey] = useState(0);

  const [confirmingScheduledIncome, setConfirmingScheduledIncome] =
    useState<ScheduledIncomeDueItem | null>(null);
  const [confirmSiModalKey, setConfirmSiModalKey] = useState(0);
  const [skippingScheduledIncome, setSkippingScheduledIncome] =
    useState<ScheduledIncomeDueItem | null>(null);

  const [confirmingYieldDay, setConfirmingYieldDay] =
    useState<PendingWalletYieldDay | null>(null);
  const [confirmYieldModalKey, setConfirmYieldModalKey] = useState(0);
  const [skippingYieldDay, setSkippingYieldDay] =
    useState<PendingWalletYieldDay | null>(null);
  const [showAllPendingYields, setShowAllPendingYields] = useState(false);

  const activeScheduledIncomesCount = useMemo(
    () => scheduledIncomes.filter((s) => s.active).length,
    [scheduledIncomes]
  );

  const pendingScheduledIncomes = useMemo(
    () =>
      collectPendingScheduledIncomes(
        scheduledIncomes,
        scheduledIncomeOccurrences,
        todayIso
      ),
    [scheduledIncomes, scheduledIncomeOccurrences, todayIso]
  );

  const pendingYieldDays = useMemo(
    () =>
      collectPendingWalletYieldDays(
        wallets,
        transactions,
        walletYieldDays,
        yieldRates,
        todayIso
      ),
    [wallets, transactions, walletYieldDays, yieldRates, todayIso]
  );

  const visiblePendingYieldDays = showAllPendingYields
    ? pendingYieldDays
    : pendingYieldDays.slice(0, 5);

  const ledger = useMemo(
    () => computeLedgerState(wallets, reserves, transactions, currentMonthKey),
    [wallets, reserves, transactions, currentMonthKey]
  );

  const installmentSummary = useMemo(
    () =>
      summarizeInstallments(
        installments,
        installmentPayments,
        usdRate,
        todayIso,
        currentMonthKey
      ).summary,
    [installments, installmentPayments, usdRate, todayIso, currentMonthKey]
  );

  const personalDebtsSummary = useMemo(
    () => summarizePersonalDebts(personalDebts, personalDebtPayments),
    [personalDebts, personalDebtPayments]
  );

  const flow = useMemo(
    () =>
      sumExternalFlow(
        transactions,
        period === "month" ? currentMonthKey : undefined
      ),
    [transactions, period, currentMonthKey]
  );

  const currentMonthLabel = useMemo(
    () => getMonthLabel(currentMonthKey),
    [currentMonthKey]
  );

  const alertedReserves = useMemo(
    () =>
      ledger.reserves.filter(
        (r) => r.limitStatus === "exceeded" || r.limitStatus === "warning"
      ),
    [ledger.reserves]
  );

  const existingIncomeTags = useMemo(
    () =>
      summarizeTransactionsByCategory(transactions, "income").categories.map(
        (c) => c.category
      ),
    [transactions]
  );
  const existingExpenseCategories = useMemo(
    () =>
      summarizeTransactionsByCategory(transactions, "expense").categories.map(
        (c) => c.category
      ),
    [transactions]
  );

  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      if (txFilter === "all") return true;
      return tx.type === txFilter;
    });
  }, [transactions, txFilter]);

  const monthGroups = useMemo(
    () => groupTransactionsByMonth(filteredTransactions),
    [filteredTransactions]
  );

  function openNewTx(prefill: TransactionFormPrefill = {}) {
    setEditingTx(null);
    setTxPrefill(prefill);
    setTxDefaultDate(getTodayIsoDate());
    setTxModalKey((k) => k + 1);
    setTxModalOpen(true);
  }

  function openNewWallet() {
    setWalletModalKey((k) => k + 1);
    setWalletModalOpen(true);
  }

  useHeaderAction({
    label: "Nueva transacción",
    onClick: () => openNewTx({ type: "expense" }),
  });

  function confirmDeleteTx() {
    if (!txToDelete) return;
    const id = txToDelete.id;
    startTransition(async () => {
      await deleteTransaction(id);
      setTxToDelete(null);
    });
  }

  const hasDebt =
    installmentSummary.remainingArsSum > 0 ||
    installmentSummary.remainingUsdSum > 0;

  return (
    <div className="space-y-5">
      {/* Sección 1: Card Resumen Unificada */}
      <section
        aria-label="Resumen financiero"
        className="rounded-2xl bg-surface border border-border overflow-hidden"
      >
        <div className="px-4 sm:px-5 py-2.5 border-b border-border/80 flex items-center justify-between gap-2 bg-background/40">
          <span className="text-xs font-medium text-muted truncate">
            Flujo externo · {period === "month" ? currentMonthLabel : "Histórico"}
          </span>
          <div className="inline-flex rounded-lg bg-pill p-0.5 text-[11px] font-semibold shrink-0">
            <button
              type="button"
              onClick={() => setPeriod("month")}
              className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                period === "month"
                  ? "bg-foreground text-background shadow-xs"
                  : "text-muted hover:text-foreground"
              }`}
            >
              Este mes
            </button>
            <button
              type="button"
              onClick={() => setPeriod("all")}
              className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                period === "all"
                  ? "bg-foreground text-background shadow-xs"
                  : "text-muted hover:text-foreground"
              }`}
            >
              Histórico
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3">
          {/* Balance Total (Hero full-width en mobile, col 1 en sm+) */}
          <div className="col-span-2 sm:col-span-1 p-4 sm:p-5 border-b sm:border-b-0 sm:border-r border-border/80 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] sm:text-xs font-medium uppercase tracking-wide text-muted">
                Balance
              </span>
              <span className="inline-flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg bg-pill text-foreground">
                <WalletLucide className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </span>
            </div>
            <p
              className={`mt-2 text-2xl md:text-3xl font-bold tracking-tight tabular-nums leading-tight ${
                ledger.totalBalanceArs < 0 ? "text-brand-red" : "text-foreground"
              }`}
            >
              {formatCurrency(ledger.totalBalanceArs)}
            </p>
            {ledger.totalBalanceUsd !== 0 ? (
              <p className="mt-0.5 text-sm font-semibold text-income tabular-nums">
                + {formatUsd(ledger.totalBalanceUsd)}
              </p>
            ) : null}
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted tabular-nums">
              <span>Libre {formatCurrency(ledger.totalAvailableArs)}</span>
              <span aria-hidden="true">·</span>
              <span>Reservado {formatCurrency(ledger.totalReservedArs)}</span>
            </p>
          </div>

          {/* Ingresos externos */}
          <div className="p-3.5 sm:p-5 border-r border-border/80 min-w-0">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[11px] sm:text-xs font-medium uppercase tracking-wide text-muted">
                Ingresos
              </span>
              <span className="inline-flex h-6 w-6 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-md sm:rounded-lg bg-income-soft text-income">
                <ArrowDownLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </span>
            </div>
            <p className="mt-2 text-lg sm:text-2xl md:text-3xl font-bold tracking-tight tabular-nums leading-tight text-income">
              {formatCurrency(flow.incomesArs)}
            </p>
            {flow.incomesUsd > 0 ? (
              <p className="mt-0.5 text-xs font-semibold text-income tabular-nums">
                + {formatUsd(flow.incomesUsd)}
              </p>
            ) : null}
            <p className="mt-1 text-[11px] sm:text-xs text-muted">
              {flow.incomesCount} {flow.incomesCount === 1 ? "ingreso" : "ingresos"}
            </p>
          </div>

          {/* Gastos externos */}
          <div className="p-3.5 sm:p-5 min-w-0">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[11px] sm:text-xs font-medium uppercase tracking-wide text-muted">
                Gastos
              </span>
              <span className="inline-flex h-6 w-6 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-md sm:rounded-lg bg-brand-red-soft text-brand-red">
                <ArrowUpRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </span>
            </div>
            <p className="mt-2 text-lg sm:text-2xl md:text-3xl font-bold tracking-tight tabular-nums leading-tight text-brand-red">
              {formatCurrency(flow.expensesArs)}
            </p>
            {flow.expensesUsd > 0 ? (
              <p className="mt-0.5 text-xs font-semibold text-brand-red tabular-nums">
                + {formatUsd(flow.expensesUsd)}
              </p>
            ) : null}
            <p className="mt-1 text-[11px] sm:text-xs text-muted">
              {flow.expensesCount} {flow.expensesCount === 1 ? "gasto" : "gastos"}
            </p>
          </div>
        </div>

        {/* Barra inferior: Deuda en cuotas (separada del saldo líquido) */}
        {hasDebt ? (
          <Link
            href="/cuotas"
            className="px-4 sm:px-5 py-2.5 border-t border-border/80 bg-background/50 flex items-center justify-between gap-2 text-xs hover:bg-pill/40 transition-colors"
          >
            <span className="flex items-center gap-2 text-muted min-w-0">
              <Layers className="h-3.5 w-3.5 text-warning shrink-0" />
              <span className="truncate">
                Deuda en cuotas ({installmentSummary.activePlansCount}{" "}
                {installmentSummary.activePlansCount === 1 ? "compra" : "compras"} ·{" "}
                {installmentSummary.totalRemainingInstallments} cuotas rest.)
              </span>
            </span>
            <span className="flex items-center gap-1 font-semibold text-foreground tabular-nums shrink-0">
              <span>
                {installmentSummary.remainingArsSum > 0
                  ? formatCurrency(installmentSummary.remainingArsSum)
                  : formatUsd(installmentSummary.remainingUsdSum)}
                {installmentSummary.remainingArsSum > 0 &&
                installmentSummary.remainingUsdSum > 0
                  ? ` + ${formatUsd(installmentSummary.remainingUsdSum)}`
                  : ""}
              </span>
              <ChevronRight className="h-3.5 w-3.5 text-muted" />
            </span>
          </Link>
        ) : null}

        <Link
          href="/deudas"
          className="px-4 sm:px-5 py-2.5 border-t border-border/80 bg-background/50 flex items-center justify-between gap-2 text-xs hover:bg-pill/40 transition-colors"
        >
          <span className="flex items-center gap-2 text-muted min-w-0">
            <Handshake className="h-3.5 w-3.5 text-foreground shrink-0" />
            <span className="truncate">
              Deudas personales
              {personalDebtsSummary.activeCount > 0
                ? ` (${personalDebtsSummary.activeCount} ${personalDebtsSummary.activeCount === 1 ? "activa" : "activas"})`
                : " · A cobrar y a pagar"}
            </span>
          </span>
          <span className="flex items-center gap-2 font-semibold tabular-nums shrink-0">
            {personalDebtsSummary.activeCount > 0 ? (
              <span className="flex flex-wrap items-center justify-end gap-x-2.5 gap-y-0.5 text-[11px]">
                {personalDebtsSummary.receivableArs > 0 ||
                personalDebtsSummary.receivableUsd > 0 ? (
                  <span className="text-income">
                    A cobrar{" "}
                    {personalDebtsSummary.receivableArs > 0
                      ? formatCurrency(personalDebtsSummary.receivableArs)
                      : formatUsd(personalDebtsSummary.receivableUsd)}
                    {personalDebtsSummary.receivableArs > 0 &&
                    personalDebtsSummary.receivableUsd > 0
                      ? ` + ${formatUsd(personalDebtsSummary.receivableUsd)}`
                      : ""}
                  </span>
                ) : null}
                {personalDebtsSummary.payableArs > 0 ||
                personalDebtsSummary.payableUsd > 0 ? (
                  <span className="text-brand-red">
                    A pagar{" "}
                    {personalDebtsSummary.payableArs > 0
                      ? formatCurrency(personalDebtsSummary.payableArs)
                      : formatUsd(personalDebtsSummary.payableUsd)}
                    {personalDebtsSummary.payableArs > 0 &&
                    personalDebtsSummary.payableUsd > 0
                      ? ` + ${formatUsd(personalDebtsSummary.payableUsd)}`
                      : ""}
                  </span>
                ) : null}
              </span>
            ) : (
              <span className="text-muted font-medium">Gestionar</span>
            )}
            <ChevronRight className="h-3.5 w-3.5 text-muted" />
          </span>
        </Link>

        <Link
          href="/ingresos-programados"
          className="px-4 sm:px-5 py-2.5 border-t border-border/80 bg-background/50 flex items-center justify-between gap-2 text-xs hover:bg-pill/40 transition-colors"
        >
          <span className="flex items-center gap-2 text-muted min-w-0">
            <CalendarClock className="h-3.5 w-3.5 text-income shrink-0" />
            <span className="truncate">
              Ingresos programados
              {activeScheduledIncomesCount > 0
                ? ` (${activeScheduledIncomesCount} ${activeScheduledIncomesCount === 1 ? "activo" : "activos"})`
                : " · Becas, sueldos y cobros esperados"}
            </span>
          </span>
          <span className="flex items-center gap-1 font-semibold text-foreground shrink-0">
            {pendingScheduledIncomes.length > 0 ? (
              <span className="px-2 py-0.5 rounded-md bg-warning-soft text-warning text-[11px]">
                {pendingScheduledIncomes.length}{" "}
                {pendingScheduledIncomes.length === 1 ? "pendiente" : "pendientes"}
              </span>
            ) : (
              <span className="text-muted font-medium">Gestionar</span>
            )}
            <ChevronRight className="h-3.5 w-3.5 text-muted" />
          </span>
        </Link>
      </section>

      {/* Cobros pendientes de confirmar (Ingresos Programados) */}
      {pendingScheduledIncomes.length > 0 ? (
        <section
          aria-label="Cobros pendientes de confirmar"
          className="rounded-2xl bg-surface border border-warning/35 p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Clock className="h-4 w-4 text-warning shrink-0" />
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-foreground truncate">
                  Cobros pendientes de confirmar ({pendingScheduledIncomes.length})
                </h2>
                <p className="text-[11px] text-muted">
                  No se suman a tus saldos hasta que confirmes que ingresó el dinero.
                </p>
              </div>
            </div>
            <Link
              href="/ingresos-programados"
              className="text-xs font-semibold text-muted hover:text-foreground shrink-0 inline-flex items-center gap-0.5"
            >
              <span>Ver todos</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="space-y-2">
            {pendingScheduledIncomes.map((item) => {
              const inc = item.scheduledIncome;
              const overdueDays = Math.abs(item.daysUntilExpected);
              const formattedAmt =
                inc.currency === "USD"
                  ? formatUsd(inc.amount)
                  : formatCurrency(inc.amount);

              return (
                <div
                  key={`home-pending-si-${inc.id}-${item.occurrenceIndex}`}
                  className="rounded-xl bg-background border border-border/80 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-sm font-semibold text-foreground truncate">
                        {inc.name}
                      </p>
                      <span className="px-1.5 py-0.5 rounded bg-warning-soft text-warning text-[10px] font-semibold">
                        {overdueDays === 0
                          ? "Estimado hoy"
                          : `Hace ${overdueDays}d`}
                      </span>
                    </div>
                    <p className="text-xs text-muted truncate">
                      {item.periodLabel} · Estimado {formatDate(item.expectedDate)}
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                    <span className="text-sm font-bold text-income tabular-nums">
                      +{formattedAmt}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSkippingScheduledIncome(item)}
                        disabled={isPending}
                        title="Omitir este cobro"
                        className="h-8 px-2 rounded-lg border border-border bg-surface text-xs font-medium text-muted hover:text-foreground hover:bg-pill inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <SkipForward className="h-3.5 w-3.5" />
                        <span className="sr-only sm:not-sr-only">Omitir</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmingScheduledIncome(item);
                          setConfirmSiModalKey((k) => k + 1);
                        }}
                        disabled={isPending}
                        className="h-8 px-2.5 rounded-lg bg-income text-white text-xs font-semibold inline-flex items-center gap-1 hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Confirmar</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Rendimientos diarios pendientes de confirmar */}
      {pendingYieldDays.length > 0 ? (
        <section
          aria-label="Rendimientos diarios pendientes de confirmar"
          className="rounded-2xl bg-surface border border-income/35 p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <TrendingUp className="h-4 w-4 text-income shrink-0" />
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-foreground truncate">
                  Rendimientos diarios pendientes de confirmar (
                  {pendingYieldDays.length})
                </h2>
                <p className="text-[11px] text-muted">
                  Confirmá o ajustá el monto acreditado cada día para asentarlo
                  en tu saldo.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {visiblePendingYieldDays.map((item) => (
              <div
                key={`home-pending-yield-${item.walletId}-${item.yieldDate}`}
                className="rounded-xl bg-background border border-border/80 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.walletColor }}
                    />
                    <Link
                      href={`/billeteras/${item.walletId}`}
                      className="text-sm font-semibold text-foreground truncate hover:underline"
                    >
                      {item.walletName}
                    </Link>
                    <span className="px-1.5 py-0.5 rounded bg-income-soft text-income text-[10px] font-semibold">
                      {item.daysAgo === 0
                        ? "Hoy"
                        : item.daysAgo === 1
                          ? "Ayer"
                          : `Hace ${item.daysAgo}d`}
                    </span>
                  </div>
                  <p className="text-xs text-muted truncate">
                    {formatDate(item.yieldDate)} · Base{" "}
                    {formatCurrency(item.baseBalanceArs)} ·{" "}
                    {item.tna.toFixed(1)}% TNA
                  </p>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                  <span className="text-sm font-bold text-income tabular-nums">
                    +{formatCurrency(item.estimatedAmountArs)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSkippingYieldDay(item)}
                      disabled={isPending}
                      title="Omitir este día"
                      className="h-8 px-2 rounded-lg border border-border bg-surface text-xs font-medium text-muted hover:text-foreground hover:bg-pill inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <SkipForward className="h-3.5 w-3.5" />
                      <span className="sr-only sm:not-sr-only">Omitir</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmingYieldDay(item);
                        setConfirmYieldModalKey((k) => k + 1);
                      }}
                      disabled={isPending}
                      className="h-8 px-2.5 rounded-lg bg-income text-white text-xs font-semibold inline-flex items-center gap-1 hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Confirmar</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {pendingYieldDays.length > 5 ? (
            <button
              type="button"
              onClick={() => setShowAllPendingYields((prev) => !prev)}
              className="w-full h-9 rounded-xl border border-border bg-background text-xs font-semibold text-muted hover:text-foreground hover:bg-pill inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
            >
              {showAllPendingYields ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  <span>Mostrar menos</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  <span>
                    Ver {pendingYieldDays.length - 5} días pendientes más
                  </span>
                </>
              )}
            </button>
          ) : null}
        </section>
      ) : null}

      {/* Alertas de límite de gasto en reservas */}
      {alertedReserves.length > 0 ? (
        <section aria-label="Alertas de reservas" className="space-y-2">
          {alertedReserves.map((r) => {
            const isExceeded = r.limitStatus === "exceeded";
            const pct = Math.round(r.limitProgress ?? 0);
            return (
              <Link
                key={`home-alert-${r.id}`}
                href={`/reservas/${r.id}`}
                className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs sm:text-sm ${
                  isExceeded
                    ? "bg-brand-red-soft border-brand-red/25 text-brand-red"
                    : "bg-warning-soft border-warning/25 text-warning"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    <span className="font-semibold">{r.name}</span>: límite{" "}
                    {r.spending_limit_period === "monthly" ? "mensual" : "total"}{" "}
                    al {pct}% ({formatCurrency(r.limitSpentArs)} /{" "}
                    {formatCurrency(r.spending_limit ?? 0)})
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0" />
              </Link>
            );
          })}
        </section>
      ) : null}

      {/* Sección 2: Billeteras reales (Disponible + Reservado = Total) */}
      <section aria-label="Tus billeteras" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-foreground">
              Tus billeteras
            </h2>
            <p className="text-xs text-muted">
              Saldo Total = Disponible + Reservado en cada billetera
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {ledger.activeWallets.length > 0 ? (
              <button
                type="button"
                onClick={() => openNewTx({ type: "transfer" })}
                className="h-9 px-3 rounded-xl bg-pill text-foreground text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-border transition-colors cursor-pointer"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                <span>Transferir / Reservar</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={openNewWallet}
              className="h-9 px-3 rounded-xl bg-foreground text-background text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-ink-soft transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
              <span>Billetera</span>
            </button>
          </div>
        </div>

        {ledger.activeWallets.length === 0 ? (
          <div className="rounded-2xl bg-surface border border-border p-8 text-center">
            <div className="mx-auto mb-3 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-pill text-foreground">
              <WalletLucide className="h-5 w-5" />
            </div>
            <h3 className="text-base font-semibold text-foreground">
              Creá tu primera billetera
            </h3>
            <p className="mt-1 mx-auto max-w-sm text-sm text-muted">
              Agregá Mercado Pago, Efectivo o tu Banco con su saldo inicial para
              llevar control real de tu dinero disponible y reservado.
            </p>
            <button
              type="button"
              onClick={openNewWallet}
              className="mt-5 h-10 px-4 rounded-xl bg-foreground text-background text-sm font-medium inline-flex items-center gap-1.5 hover:bg-ink-soft transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" strokeWidth={2.5} />
              <span>Crear billetera</span>
            </button>
          </div>
        ) : (
          <HorizontalCardCarousel variant="wide" ariaLabel="Tus billeteras">
            {ledger.activeWallets.map((w) => (
              <div
                key={w.id}
                className="rounded-2xl bg-surface border border-border p-4 flex flex-col justify-between gap-3 hover:border-foreground/25 transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`/billeteras/${w.id}`}
                      className="group flex items-center gap-2 min-w-0 hover:opacity-80 transition-opacity"
                    >
                      <span
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white"
                        style={{ backgroundColor: w.color }}
                      >
                        <WalletIcon kind={w.kind} className="h-4 w-4" />
                      </span>
                      <span className="text-sm font-semibold text-foreground truncate">
                        {w.name}
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 text-muted shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                    </Link>
                  </div>

                  {/* Saldo Total */}
                  <div>
                    <p className="text-[10px] font-medium uppercase tracking-wide text-muted">
                      Saldo total
                    </p>
                    <p
                      className={`text-xl font-bold tracking-tight tabular-nums truncate ${
                        w.totalArs < 0 ? "text-brand-red" : "text-foreground"
                      }`}
                    >
                      {w.hasArsActivity || !w.hasUsdActivity
                        ? formatCurrency(w.totalArs)
                        : formatUsd(w.totalUsd)}
                    </p>
                    {w.hasArsActivity && w.hasUsdActivity ? (
                      <p className="text-xs font-semibold text-income tabular-nums">
                        + {formatUsd(w.totalUsd)}
                      </p>
                    ) : null}
                  </div>

                  {/* Desglose Disponible vs Reservado */}
                  <div className="rounded-xl bg-background/70 border border-border/70 px-3 py-2 space-y-1 text-xs tabular-nums">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted">Disponible</span>
                      <span className="font-semibold text-foreground">
                        {w.hasArsActivity || !w.hasUsdActivity
                          ? formatCurrency(w.availableArs)
                          : formatUsd(w.availableUsd)}
                        {w.hasArsActivity && w.hasUsdActivity
                          ? ` · ${formatUsd(w.availableUsd)}`
                          : ""}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted">
                        Reservado
                        {w.reservesBreakdown.length > 0
                          ? ` (${w.reservesBreakdown.length})`
                          : ""}
                      </span>
                      <span className="font-semibold text-income">
                        {w.hasArsActivity || !w.hasUsdActivity
                          ? formatCurrency(w.reservedArs)
                          : formatUsd(w.reservedUsd)}
                        {w.hasArsActivity && w.hasUsdActivity && w.reservedUsd > 0
                          ? ` · ${formatUsd(w.reservedUsd)}`
                          : ""}
                      </span>
                    </div>
                  </div>

                  {(() => {
                    const y = computeWalletMonthlyYield(
                      w,
                      transactions,
                      yieldRates,
                      todayIso,
                      walletYieldDays
                    );
                    if (!y) return null;
                    return (
                      <Link
                        href={`/billeteras/${w.id}`}
                        className="flex items-center justify-between gap-2 rounded-xl bg-income-soft/70 border border-income/20 px-2.5 py-1.5 text-[11px] hover:bg-income-soft transition-colors"
                      >
                        <span className="inline-flex items-center gap-1 font-semibold text-income truncate">
                          <TrendingUp className="h-3 w-3 shrink-0" />
                          <span>
                            {y.tna !== null
                              ? `${y.tna.toFixed(1)}% TNA`
                              : y.providerLabel}
                          </span>
                        </span>
                        {y.tna !== null ? (
                          <span className="font-semibold text-foreground tabular-nums shrink-0">
                            ~{formatCurrency(y.projectedFullMonthArs)}/mes
                          </span>
                        ) : (
                          <span className="text-muted shrink-0">Sin tasa</span>
                        )}
                      </Link>
                    );
                  })()}
                </div>

                {/* Acciones rápidas en la card */}
                <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      openNewTx({
                        type: "transfer",
                        fromWalletId: w.id,
                        toWalletId: w.id,
                        toReserveId: ledger.reserves[0]?.id ?? "",
                      })
                    }
                    className="h-8 px-2.5 rounded-lg bg-pill text-[11px] font-semibold text-foreground hover:bg-border transition-colors cursor-pointer"
                  >
                    Reservar
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      openNewTx({
                        type: "expense",
                        fromWalletId: w.id,
                      })
                    }
                    className="h-8 px-2.5 rounded-lg bg-brand-red-soft text-[11px] font-semibold text-brand-red hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    Gastar
                  </button>
                </div>
              </div>
            ))}
          </HorizontalCardCarousel>
        )}
      </section>

      {/* Sección 3: Historial unificado de Transacciones */}
      <section aria-label="Historial de transacciones" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-foreground">
            Transacciones
          </h2>
          <div className="flex items-center gap-2">
            <Link
              href="/importar"
              className="h-8 px-2.5 rounded-lg bg-pill text-xs font-medium text-foreground inline-flex items-center gap-1.5 hover:bg-border transition-colors"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Importar CSV</span>
            </Link>
            <button
              type="button"
              onClick={() => openNewTx({ type: "exchange" })}
              className="h-8 px-2.5 rounded-lg bg-pill text-xs font-medium text-foreground inline-flex items-center gap-1.5 hover:bg-border transition-colors cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Cambio USD</span>
            </button>
          </div>
        </div>

        {/* Filtros por tipo */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(
            [
              { id: "all", label: "Todas" },
              { id: "expense", label: "Gastos" },
              { id: "income", label: "Ingresos" },
              { id: "transfer", label: "Transferencias" },
              { id: "exchange", label: "Cambios" },
            ] as const
          ).map((tab) => {
            const active = txFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTxFilter(tab.id)}
                className={`h-8 px-3 rounded-full text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
                  active
                    ? "bg-foreground text-background"
                    : "bg-pill text-muted hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {monthGroups.length === 0 ? (
          <div className="rounded-2xl bg-surface border border-border p-8 text-center">
            <p className="text-sm font-medium text-foreground">
              Sin transacciones para este filtro
            </p>
            <p className="mt-1 text-xs text-muted">
              Registrá un gasto, un ingreso, una transferencia o un cambio de moneda.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {monthGroups.map((group) => (
              <div
                key={group.key}
                className="rounded-2xl bg-surface border border-border overflow-hidden"
              >
                <div className="px-4 py-2.5 bg-background/50 border-b border-border/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-foreground">
                    {group.label}
                  </span>
                  <div className="flex items-center gap-3 tabular-nums text-muted">
                    {group.incomesArs > 0 ? (
                      <span className="text-income font-medium">
                        +{formatCurrency(group.incomesArs)}
                      </span>
                    ) : null}
                    {group.expensesArs > 0 ? (
                      <span className="text-brand-red font-medium">
                        −{formatCurrency(group.expensesArs)}
                      </span>
                    ) : null}
                  </div>
                </div>
                <div className="divide-y divide-border/70">
                  {group.items.map((tx) => (
                    <TransactionRow
                      key={tx.id}
                      transaction={tx}
                      walletsById={ledger.walletsById}
                      reservesById={ledger.reservesById}
                      onSelect={setSelectedTx}
                      onEdit={(item) => {
                        setEditingTx(item);
                        setTxPrefill({});
                        setTxModalKey((k) => k + 1);
                        setTxModalOpen(true);
                      }}
                      onDelete={setTxToDelete}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <TransactionDetailModal
        transaction={selectedTx}
        walletsById={ledger.walletsById}
        reservesById={ledger.reservesById}
        origin={selectedTx ? originsByTxId[selectedTx.id] ?? null : null}
        onClose={() => setSelectedTx(null)}
        onEdit={(item) => {
          setEditingTx(item);
          setTxPrefill({});
          setTxModalKey((k) => k + 1);
          setTxModalOpen(true);
        }}
        onDelete={setTxToDelete}
      />

      <TransactionFormModal
        key={`tx-${txModalKey}`}
        open={txModalOpen}
        defaultDate={txDefaultDate}
        wallets={ledger.wallets}
        reserves={ledger.reserves}
        positionsByKey={ledger.positionsByKey}
        existingIncomeTags={existingIncomeTags}
        existingExpenseCategories={existingExpenseCategories}
        prefill={txPrefill}
        editingTransaction={editingTx}
        onClose={() => setTxModalOpen(false)}
      />

      <WalletFormModal
        key={`wallet-${walletModalKey}`}
        open={walletModalOpen}
        yieldRates={yieldRates}
        onClose={() => setWalletModalOpen(false)}
      />

      <ConfirmScheduledIncomeModal
        key={`confirm-si-${confirmSiModalKey}`}
        item={confirmingScheduledIncome}
        todayIso={todayIso}
        wallets={wallets}
        reserves={reserves}
        onClose={() => setConfirmingScheduledIncome(null)}
      />

      <ConfirmWalletYieldModal
        key={`confirm-yield-${confirmYieldModalKey}`}
        item={confirmingYieldDay}
        onClose={() => setConfirmingYieldDay(null)}
      />

      <ConfirmDialog
        open={Boolean(skippingYieldDay)}
        title="Omitir rendimiento de este día"
        description={
          skippingYieldDay
            ? `Se omitirá el rendimiento estimado de "${skippingYieldDay.walletName}" del ${formatDate(skippingYieldDay.yieldDate)} (${formatCurrency(skippingYieldDay.estimatedAmountArs)}) sin crear ningún ingreso.`
            : ""
        }
        confirmLabel="Omitir día"
        variant="default"
        loading={isPending}
        onConfirm={() => {
          if (!skippingYieldDay) return;
          startTransition(async () => {
            await skipWalletYieldDay({
              walletId: skippingYieldDay.walletId,
              yieldDate: skippingYieldDay.yieldDate,
              estimatedAmount: skippingYieldDay.estimatedAmountArs,
              tnaApplied: skippingYieldDay.tna,
            });
            setSkippingYieldDay(null);
          });
        }}
        onCancel={() => setSkippingYieldDay(null)}
      />

      <ConfirmDialog
        open={Boolean(skippingScheduledIncome)}
        title="Omitir este cobro"
        description={
          skippingScheduledIncome
            ? `Se descartará el cobro de "${skippingScheduledIncome.scheduledIncome.name}" (${skippingScheduledIncome.periodLabel}) sin crear ningún ingreso. Los cobros futuros no se verán afectados.`
            : ""
        }
        confirmLabel="Omitir cobro"
        variant="default"
        loading={isPending}
        onConfirm={() => {
          if (!skippingScheduledIncome) return;
          startTransition(async () => {
            await skipScheduledIncomeOccurrence({
              scheduledIncomeId: skippingScheduledIncome.scheduledIncome.id,
              occurrenceIndex: skippingScheduledIncome.occurrenceIndex,
              expectedDate: skippingScheduledIncome.expectedDate,
            });
            setSkippingScheduledIncome(null);
          });
        }}
        onCancel={() => setSkippingScheduledIncome(null)}
      />

      <ConfirmDialog
        open={Boolean(txToDelete)}
        title="Eliminar transacción"
        description="Se eliminará esta transacción y se recalcularán automáticamente los saldos de tus billeteras y reservas."
        confirmLabel="Eliminar"
        loading={isPending}
        onCancel={() => setTxToDelete(null)}
        onConfirm={confirmDeleteTx}
      />
    </div>
  );
}
