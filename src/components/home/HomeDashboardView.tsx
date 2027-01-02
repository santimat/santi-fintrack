"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpDown,
  ArrowUpRight,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Handshake,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  TrendingUp,
  Upload,
  Wallet as WalletLucide,
  X,
} from "lucide-react";
import { skipWalletYieldDay } from "@/app/billeteras/actions";
import { skipScheduledIncomeOccurrence } from "@/app/ingresos-programados/actions";
import { deleteTransaction } from "@/app/transacciones/actions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useHeaderAction } from "@/components/HeaderActionContext";
import { HorizontalCardCarousel } from "@/components/HorizontalCardCarousel";
import {
  ConfirmPendingModal,
  type PendingConfirmTarget,
} from "@/components/transactions/ConfirmPendingModal";
import { TransactionDetailModal } from "@/components/transactions/TransactionDetailModal";
import {
  TransactionFormModal,
  type TransactionFormPrefill,
} from "@/components/transactions/TransactionFormModal";
import { TransactionRow } from "@/components/transactions/TransactionRow";
import {
  TransferModal,
  type TransferPrefill,
} from "@/components/transactions/TransferModal";
import {
  GlassButton,
  PaginationBar,
  PendingActionRow,
  SegmentedControl,
  StatusStripItem,
  WalletCard,
} from "@/components/ui";
import { MobilePopover } from "@/components/ui/MobilePopover";
import { WalletIcon } from "@/components/WalletIcon";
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
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import type {
  TransactionsPageResult,
  TransactionSort,
} from "@/lib/queries/transactions-page";
import type { TransactionOrigin } from "@/lib/transaction-origins";
import {
  getMonthLabel,
  groupTransactionsByMonth,
  sumExternalFlow,
  summarizeTransactionsByCategory,
  type TransactionCategory,
} from "@/lib/transactions";
import {
  computeLedgerState,
  type Reserve,
  type Transaction,
  type Wallet,
  type WalletKind,
  type WalletYieldDay,
} from "@/lib/wallets";
import {
  collectPendingWalletYieldDays,
  computeWalletMonthlyYield,
  type PendingWalletYieldDay,
  type YieldProviderRate,
} from "@/lib/yields";

type TxFilterTab = "all" | "expense" | "income" | "transfer" | "exchange";
type PeriodScope = "month" | "all";

const HISTORY_PAGE_SIZE = 20;

interface HomeDashboardViewProps {
  wallets: Wallet[];
  reserves: Reserve[];
  transactions: Transaction[];
  initialTransactionsPage: TransactionsPageResult;
  categories?: TransactionCategory[];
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

const WALLET_KIND_LABELS: Record<WalletKind, string> = {
  wallet: "Billetera virtual",
  bank: "Cuenta bancaria",
  cash: "Efectivo",
  other: "Cuenta",
};

function formatCompactMoney(amount: number, currency: "ARS" | "USD"): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "−" : "";
  const prefix = currency === "USD" ? "US$ " : "$";
  if (abs >= 1_000_000) {
    const val = (abs / 1_000_000).toLocaleString("es-AR", {
      maximumFractionDigits: 1,
    });
    return `${sign}${prefix}${val}M`;
  }
  if (abs >= 1_000) {
    const val = Math.round(abs / 1_000).toLocaleString("es-AR");
    return `${sign}${prefix}${val}k`;
  }
  return currency === "USD" ? formatUsd(amount) : formatCurrency(amount);
}

export function HomeDashboardView({
  wallets,
  reserves,
  transactions,
  initialTransactionsPage,
  categories = [],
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
  const [period, setPeriod] = useState<PeriodScope>("all");
  const [txFilter, setTxFilter] = useState<TxFilterTab>("all");
  const [txSort, setTxSort] = useState<TransactionSort>("date_desc");
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const sortMenuRef = useRef<HTMLDivElement | null>(null);
  const [txSearch, setTxSearch] = useState("");
  const debouncedSearch = useDebouncedValue(txSearch, 300);
  const normalizedSearch = debouncedSearch.trim();
  const [pageState, setPageState] = useState<{ search: string; page: number }>({
    search: "",
    page: 1,
  });
  const txPage = pageState.search === normalizedSearch ? pageState.page : 1;
  const setTxPage = (nextPage: number) =>
    setPageState({ search: normalizedSearch, page: nextPage });
  const [isPending, startTransition] = useTransition();

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txModalKey, setTxModalKey] = useState(0);
  const [fabMenuOpen, setFabMenuOpen] = useState(false);
  const [txDefaultDate, setTxDefaultDate] = useState(todayIso);
  const [txPrefill, setTxPrefill] = useState<TransactionFormPrefill>({});
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [txToDelete, setTxToDelete] = useState<Transaction | null>(null);

  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferModalKey, setTransferModalKey] = useState(0);
  const [transferPrefill, setTransferPrefill] = useState<TransferPrefill>({});

  const [savedCategories, setSavedCategories] =
    useState<TransactionCategory[]>(categories);

  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [walletModalKey, setWalletModalKey] = useState(0);

  const [pendingConfirmTarget, setPendingConfirmTarget] =
    useState<PendingConfirmTarget | null>(null);
  const [pendingConfirmKey, setPendingConfirmKey] = useState(0);

  const [skippingScheduledIncome, setSkippingScheduledIncome] =
    useState<ScheduledIncomeDueItem | null>(null);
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
        todayIso,
        reserves
      ),
    [wallets, transactions, walletYieldDays, yieldRates, todayIso, reserves]
  );

  const totalPendingCount =
    pendingYieldDays.length + pendingScheduledIncomes.length;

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

  const currentMonthShortLabel = useMemo(
    () => currentMonthLabel.split(" ")[0] ?? currentMonthLabel,
    [currentMonthLabel]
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

  const initialHistoryKey = "all|date_desc||1";
  const historyRequestKey = `${txFilter}|${txSort}|${normalizedSearch}|${txPage}`;
  const isInitialHistory = historyRequestKey === initialHistoryKey;

  const [fetchedHistory, setFetchedHistory] = useState<{
    key: string;
    version: TransactionsPageResult;
    data: TransactionsPageResult;
    error: string | null;
  } | null>(null);

  const hasFreshFetchedHistory =
    fetchedHistory !== null &&
    fetchedHistory.key === historyRequestKey &&
    fetchedHistory.version === initialTransactionsPage;

  const isHistoryLoading = !isInitialHistory && !hasFreshFetchedHistory;
  const historyError = isInitialHistory
    ? null
    : hasFreshFetchedHistory
      ? fetchedHistory.error
      : null;

  const displayedPage = isInitialHistory
    ? initialTransactionsPage
    : hasFreshFetchedHistory
      ? fetchedHistory.data
      : (fetchedHistory?.data ?? initialTransactionsPage);

  useEffect(() => {
    if (isInitialHistory) return;

    const controller = new AbortController();
    const params = new URLSearchParams({
      page: String(txPage),
      pageSize: String(HISTORY_PAGE_SIZE),
      type: txFilter,
      sort: txSort,
    });
    if (normalizedSearch) {
      params.set("search", normalizedSearch);
    }

    fetch(`/api/transactions?${params.toString()}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error("No se pudieron cargar las transacciones.");
        }
        return (await res.json()) as TransactionsPageResult;
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        if (data.items.length === 0 && data.totalCount > 0 && txPage > 1) {
          const lastPage = Math.max(
            1,
            Math.ceil(data.totalCount / (data.pageSize || HISTORY_PAGE_SIZE))
          );
          setPageState({ search: normalizedSearch, page: lastPage });
          return;
        }
        setFetchedHistory({
          key: historyRequestKey,
          version: initialTransactionsPage,
          data,
          error: null,
        });
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        const message =
          err instanceof Error
            ? err.message
            : "No se pudieron cargar las transacciones.";
        setFetchedHistory((prev) => ({
          key: historyRequestKey,
          version: initialTransactionsPage,
          data: prev?.data ?? initialTransactionsPage,
          error: message,
        }));
      });

    return () => {
      controller.abort();
    };
  }, [
    isInitialHistory,
    historyRequestKey,
    txFilter,
    txSort,
    normalizedSearch,
    txPage,
    initialTransactionsPage,
  ]);

  const isAmountSort = txSort === "amount_desc" || txSort === "amount_asc";

  useEffect(() => {
    if (!sortMenuOpen) return;
    function handlePointerDown(e: MouseEvent) {
      if (
        sortMenuRef.current &&
        !sortMenuRef.current.contains(e.target as Node)
      ) {
        setSortMenuOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setSortMenuOpen(false);
    }
    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [sortMenuOpen]);

  const monthGroups = useMemo(() => {
    const groups = groupTransactionsByMonth(displayedPage.items);
    if (txSort === "date_asc") {
      return [...groups]
        .reverse()
        .map((group) => ({ ...group, items: [...group.items].reverse() }));
    }
    return groups;
  }, [displayedPage.items, txSort]);

  useEffect(() => {
    if (!fabMenuOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setFabMenuOpen(false);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [fabMenuOpen]);

  function openNewTx(prefill: TransactionFormPrefill = {}) {
    setFabMenuOpen(false);
    setEditingTx(null);
    setTxPrefill(prefill);
    setTxDefaultDate(getTodayIsoDate());
    setTxModalKey((k) => k + 1);
    setTxModalOpen(true);
  }

  function openTransferModal(prefill: TransferPrefill = {}) {
    setFabMenuOpen(false);
    setTransferPrefill(prefill);
    setTxDefaultDate(getTodayIsoDate());
    setTransferModalKey((k) => k + 1);
    setTransferModalOpen(true);
  }

  function openNewWallet() {
    setFabMenuOpen(false);
    setWalletModalKey((k) => k + 1);
    setWalletModalOpen(true);
  }

  function openConfirmPending(target: PendingConfirmTarget) {
    setPendingConfirmTarget(target);
    setPendingConfirmKey((k) => k + 1);
  }

  function handleHeaderPlusClick() {
    if (typeof window !== "undefined" && window.innerWidth < 960) {
      setFabMenuOpen((prev) => !prev);
      return;
    }
    openNewTx({ type: "expense" });
  }

  useHeaderAction({
    label: "Nueva transacción",
    onClick: handleHeaderPlusClick,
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

  // Proporción de la barra Libre vs Reservado en el hero
  const positiveAvailable = Math.max(0, ledger.totalAvailableArs);
  const positiveReserved = Math.max(0, ledger.totalReservedArs);
  const barTotal = positiveAvailable + positiveReserved;
  const availablePct = barTotal > 0 ? (positiveAvailable / barTotal) * 100 : 100;
  const reservedPct = barTotal > 0 ? (positiveReserved / barTotal) * 100 : 0;

  // Porcentaje de gastos respecto a ingresos
  const expenseRatioPct =
    flow.incomesArs > 0
      ? Math.round((flow.expensesArs / flow.incomesArs) * 100)
      : null;

  // Resumen de deudas personales para StatusStripItem
  const personalNetArs =
    personalDebtsSummary.receivableArs - personalDebtsSummary.payableArs;
  const personalDebtSubtitle = (() => {
    if (personalDebtsSummary.activeCount === 0) {
      return "A cobrar y a pagar";
    }
    const parts: string[] = [];
    if (personalDebtsSummary.receivableArs > 0) {
      parts.push(
        `A cobrar ${formatCompactMoney(personalDebtsSummary.receivableArs, "ARS")}`
      );
    } else if (personalDebtsSummary.receivableUsd > 0) {
      parts.push(
        `A cobrar ${formatCompactMoney(personalDebtsSummary.receivableUsd, "USD")}`
      );
    }
    if (personalDebtsSummary.payableArs > 0) {
      parts.push(
        `A pagar ${formatCompactMoney(personalDebtsSummary.payableArs, "ARS")}`
      );
    } else if (personalDebtsSummary.payableUsd > 0) {
      parts.push(
        `A pagar ${formatCompactMoney(personalDebtsSummary.payableUsd, "USD")}`
      );
    }
    return parts.join(" · ") || `${personalDebtsSummary.activeCount} activas`;
  })();

  const personalDebtValue = (() => {
    if (personalDebtsSummary.activeCount === 0) return "Gestionar";
    if (
      personalDebtsSummary.receivableArs > 0 ||
      personalDebtsSummary.payableArs > 0
    ) {
      return `${personalNetArs > 0 ? "+" : ""}${formatCurrency(personalNetArs)}`;
    }
    const netUsd =
      personalDebtsSummary.receivableUsd - personalDebtsSummary.payableUsd;
    return `${netUsd > 0 ? "+" : ""}${formatUsd(netUsd)}`;
  })();

  const personalDebtTone =
    personalDebtsSummary.activeCount === 0
      ? "neutral"
      : personalNetArs > 0
        ? "income"
        : personalNetArs < 0
          ? "expense"
          : "neutral";

  const dueTodayCount = pendingScheduledIncomes.filter(
    (item) => item.daysUntilExpected === 0
  ).length;

  return (
    <div className="space-y-5 animate-glass-reveal">
      {/* Barra superior contextual: mes + control segmentado */}
      <div className="flex items-center justify-between gap-3">
        <span className="text-[13px] font-medium text-muted truncate">
          <span className="hidden sm:inline">Resumen financiero · </span>
          {period === "month" ? currentMonthLabel : "Histórico"}
        </span>

        <SegmentedControl
          ariaLabel="Período del resumen"
          className="shrink-0"
          value={period}
          onChange={setPeriod}
          options={[
            { value: "all", label: "Histórico" },
            { value: "month", label: "Este mes" },
          ]}
        />
      </div>

      {/* Sección 1: Hero Summary Liquid Glass */}
      <section
        aria-label="Resumen financiero"
        className="glass-card rounded-[var(--radius-xl)] p-4 sm:p-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr] gap-2.5 sm:gap-4">
          {/* Hero: Libre para gastar */}
          <div className="sm:col-span-2 lg:col-span-1 flex flex-col justify-between gap-3.5 px-1 py-1 sm:px-2 sm:py-1.5 min-w-0">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
                  Libre para gastar
                </span>
                {ledger.totalBalanceUsd !== 0 ? (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-income-soft text-income font-mono text-[11px] font-bold tabular-nums shrink-0">
                    {ledger.totalBalanceUsd > 0 ? "+ " : ""}
                    {formatUsd(ledger.totalBalanceUsd)}
                  </span>
                ) : null}
              </div>

              <p
                className={`font-mono text-[34px] sm:text-[40px] font-bold tracking-[-0.035em] leading-[1.06] tabular-nums truncate ${
                  ledger.totalAvailableArs < 0
                    ? "text-brand-red"
                    : "text-foreground"
                }`}
              >
                {formatCurrency(ledger.totalAvailableArs)}
              </p>
            </div>

            <div className="space-y-2">
              <div
                className="h-[6px] w-full rounded-full bg-pill overflow-hidden flex gap-0.5"
                aria-hidden="true"
              >
                <div
                  className="h-full bg-foreground rounded-full transition-all duration-500"
                  style={{ width: `${Math.max(availablePct, 0)}%` }}
                />
                {reservedPct > 0 ? (
                  <div
                    className="h-full bg-income rounded-full transition-all duration-500"
                    style={{ width: `${reservedPct}%` }}
                  />
                ) : null}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[12px] tabular-nums">
                <span className="text-muted">
                  Total{" "}
                  <strong className="font-mono font-bold text-foreground">
                    {formatCurrency(ledger.totalBalanceArs)}
                  </strong>
                </span>
                <span className="inline-flex items-center gap-1.5 text-income font-medium">
                  <span
                    className="h-2 w-2 rounded-full bg-income shrink-0"
                    aria-hidden="true"
                  />
                  <span>Reservado</span>
                  <strong className="font-mono font-bold">
                    {formatCurrency(ledger.totalReservedArs)}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          {/* Card Ingresos */}
          <div className="glass-well rounded-[var(--radius-lg)] px-3.5 py-3 sm:p-4 flex flex-row sm:flex-col items-center sm:items-stretch justify-between gap-3 sm:gap-2.5 min-w-0">
            <div className="flex items-center sm:justify-between gap-2.5 min-w-0">
              <span className="inline-flex sm:order-2 h-8 w-8 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-full bg-income-soft text-income">
                <ArrowDownLeft className="h-3.5 w-3.5" strokeWidth={2.2} />
              </span>
              <div className="min-w-0 sm:order-1">
                <span className="block text-[11px] font-semibold uppercase tracking-[0.05em] text-muted">
                  Ingresos
                </span>
                <p className="sm:hidden text-[11px] text-muted leading-tight mt-0.5">
                  {flow.incomesCount}{" "}
                  {flow.incomesCount === 1 ? "ingreso" : "ingresos"}
                </p>
              </div>
            </div>

            <div className="space-y-0.5 min-w-0 text-right sm:text-left shrink-0 sm:shrink">
              <p className="font-mono text-[18px] sm:text-[24px] font-bold tracking-[-0.025em] leading-tight text-income tabular-nums whitespace-nowrap sm:truncate">
                {formatCurrency(flow.incomesArs)}
              </p>
              {flow.incomesUsd > 0 ? (
                <p className="font-mono text-[11px] font-semibold text-income tabular-nums">
                  + {formatUsd(flow.incomesUsd)}
                </p>
              ) : null}
            </div>

            <p className="hidden sm:block text-[12px] text-muted">
              {flow.incomesCount}{" "}
              {flow.incomesCount === 1 ? "ingreso" : "ingresos"}
              <span>{period === "month" ? " este mes" : " en total"}</span>
            </p>
          </div>

          {/* Card Gastos */}
          <div className="glass-well rounded-[var(--radius-lg)] px-3.5 py-3 sm:p-4 flex flex-row sm:flex-col items-center sm:items-stretch justify-between gap-3 sm:gap-2.5 min-w-0">
            <div className="flex items-center sm:justify-between gap-2.5 min-w-0">
              <span className="inline-flex sm:order-2 h-8 w-8 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-full bg-brand-red-soft text-brand-red">
                <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2.2} />
              </span>
              <div className="min-w-0 sm:order-1">
                <span className="block text-[11px] font-semibold uppercase tracking-[0.05em] text-muted">
                  Gastos
                </span>
                <p className="sm:hidden text-[11px] text-muted leading-tight mt-0.5">
                  {flow.expensesCount}{" "}
                  {flow.expensesCount === 1 ? "gasto" : "gastos"}
                </p>
              </div>
            </div>

            <div className="space-y-0.5 min-w-0 text-right sm:text-left shrink-0 sm:shrink">
              <p className="font-mono text-[18px] sm:text-[24px] font-bold tracking-[-0.025em] leading-tight text-brand-red tabular-nums whitespace-nowrap sm:truncate">
                {formatCurrency(flow.expensesArs)}
              </p>
              {flow.expensesUsd > 0 ? (
                <p className="font-mono text-[11px] font-semibold text-brand-red tabular-nums">
                  + {formatUsd(flow.expensesUsd)}
                </p>
              ) : null}
            </div>

            <div className="hidden sm:block space-y-0.5">
              {expenseRatioPct !== null ? (
                <p className="text-[11px] text-muted tabular-nums">
                  {expenseRatioPct}% de tus ingresos
                </p>
              ) : null}
              <p className="text-[12px] text-muted">
                {flow.expensesCount}{" "}
                {flow.expensesCount === 1 ? "gasto" : "gastos"}
                <span>{period === "month" ? " este mes" : " en total"}</span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Sección 2: Status Strip (Cuotas, Deudas Personales, Ingresos Programados) */}
      <section
        aria-label="Resumen de compromisos e ingresos programados"
        className={`grid grid-cols-1 gap-2.5 sm:gap-3 ${
          hasDebt ? "md:grid-cols-3" : "md:grid-cols-2"
        }`}
      >
        {hasDebt ? (
          <StatusStripItem
            href="/cuotas"
            tone="warning"
            icon={<Layers className="h-[17px] w-[17px]" strokeWidth={2} />}
            title="Deuda en cuotas"
            subtitle={`${installmentSummary.activePlansCount} ${installmentSummary.activePlansCount === 1 ? "compra" : "compras"} · ${installmentSummary.totalRemainingInstallments} cuotas rest.`}
            value={
              installmentSummary.remainingArsSum > 0
                ? formatCurrency(installmentSummary.remainingArsSum)
                : formatUsd(installmentSummary.remainingUsdSum)
            }
          />
        ) : null}

        <StatusStripItem
          href="/deudas"
          tone={personalDebtTone}
          icon={<Handshake className="h-[17px] w-[17px]" strokeWidth={2} />}
          title="Deudas personales"
          subtitle={personalDebtSubtitle}
          value={personalDebtValue}
        />

        <StatusStripItem
          href="/ingresos-programados"
          tone={pendingScheduledIncomes.length > 0 ? "warning" : "income"}
          icon={<CalendarClock className="h-[17px] w-[17px]" strokeWidth={2} />}
          title="Ingresos programados"
          subtitle={
            activeScheduledIncomesCount > 0
              ? `${activeScheduledIncomesCount} ${activeScheduledIncomesCount === 1 ? "activo" : "activos"}${dueTodayCount > 0 ? ` · ${dueTodayCount} ${dueTodayCount === 1 ? "cobro hoy" : "cobros hoy"}` : ""}`
              : "Becas, sueldos y cobros"
          }
          value={
            pendingScheduledIncomes.length > 0
              ? `${pendingScheduledIncomes.length} pend.`
              : "Gestionar"
          }
        />
      </section>

      {/* Sección 3: Pendientes de confirmar (Rendimientos + Ingresos programados) */}
      {totalPendingCount > 0 ? (
        <section
          aria-label="Pendientes de confirmar"
          className="space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2 px-0.5">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-[15px] font-bold tracking-[-0.015em] text-foreground truncate">
                Pendientes de confirmar
              </h2>
              <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full bg-warning-soft text-warning font-mono text-[11px] font-bold tabular-nums shrink-0">
                {totalPendingCount}
              </span>
            </div>
            <span className="hidden sm:inline text-[12px] text-muted shrink-0">
              No impactan tu saldo hasta confirmar
            </span>
          </div>

          <div className="space-y-2">
            {visiblePendingYieldDays.map((item) => (
              <PendingActionRow
                key={`home-pending-yield-${item.walletId}-${item.yieldDate}`}
                tone="income"
                icon={
                  <TrendingUp className="h-[17px] w-[17px]" strokeWidth={2.1} />
                }
                title={`Rendimiento ${item.walletName}`}
                badge={
                  item.daysAgo === 0
                    ? "Hoy"
                    : item.daysAgo === 1
                      ? "Ayer"
                      : `Hace ${item.daysAgo}d`
                }
                meta={`${item.tna.toFixed(1)}% TNA · Base ${formatCurrency(item.baseBalanceArs)} · ${formatDate(item.yieldDate)}${item.includedDates.length > 1 ? ` · ${item.includedDates.length} días acumulados` : ""}`}
                amount={`+${formatCurrency(item.estimatedAmountArs)}`}
                loading={isPending}
                onSkip={() => setSkippingYieldDay(item)}
                onConfirm={() =>
                  openConfirmPending({ kind: "yield", item })
                }
              />
            ))}

            {pendingScheduledIncomes.map((item) => {
              const inc = item.scheduledIncome;
              const overdueDays = Math.abs(item.daysUntilExpected);
              const formattedAmt =
                inc.currency === "USD"
                  ? formatUsd(inc.amount)
                  : formatCurrency(inc.amount);

              return (
                <PendingActionRow
                  key={`home-pending-si-${inc.id}-${item.occurrenceIndex}`}
                  tone="warning"
                  icon={<Clock className="h-[17px] w-[17px]" strokeWidth={2.1} />}
                  title={inc.name}
                  badge={
                    overdueDays === 0
                      ? "Estimado hoy"
                      : `Hace ${overdueDays}d`
                  }
                  meta={`Ingreso programado · ${item.periodLabel}`}
                  amount={`+${formattedAmt}`}
                  loading={isPending}
                  onSkip={() => setSkippingScheduledIncome(item)}
                  onConfirm={() =>
                    openConfirmPending({ kind: "scheduled_income", item })
                  }
                />
              );
            })}
          </div>

          {pendingYieldDays.length > 5 ? (
            <GlassButton
              tone="glass"
              size="sm"
              fullWidth
              onClick={() => setShowAllPendingYields((prev) => !prev)}
              icon={
                showAllPendingYields ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )
              }
              label={
                showAllPendingYields
                  ? "Mostrar menos"
                  : `Ver ${pendingYieldDays.length - 5} días pendientes más`
              }
            />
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
                className={`flex items-center justify-between gap-3 rounded-[var(--radius-lg)] border backdrop-blur-[18px] px-4 py-3 text-xs sm:text-[13px] transition-all hover:-translate-y-0.5 ${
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

      {/* Sección 4: Tus billeteras (WalletCard + Carrusel Liquid Glass) */}
      <section aria-label="Tus billeteras" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-[15px] sm:text-[16px] font-bold tracking-[-0.015em] text-foreground">
                Tus billeteras
              </h2>
              <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full bg-pill text-muted font-mono text-[11px] font-bold tabular-nums">
                {ledger.activeWallets.length}
              </span>
              <Link
                href="/billeteras"
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-glass border border-glass-border text-[11px] font-semibold text-foreground hover:bg-glass-strong transition-colors shadow-[var(--glass-shadow-sm),inset_0_1px_0_var(--glass-inset)]"
              >
                <span>Ver todas</span>
                <ArrowRight className="h-3 w-3 text-muted" />
              </Link>
            </div>
            <p className="hidden sm:block text-[12px] text-muted mt-0.5">
              Saldo total = Disponible + Reservado en cada cuenta
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {ledger.activeWallets.length > 0 ? (
              <GlassButton
                tone="glass"
                size="sm"
                className="hidden sm:inline-flex"
                onClick={() => openTransferModal()}
                icon={<ArrowLeftRight className="h-3.5 w-3.5" />}
                label="Transferir / Reservar"
              />
            ) : null}
            <GlassButton
              tone="primary"
              size="sm"
              onClick={openNewWallet}
              icon={<Plus className="h-3.5 w-3.5" strokeWidth={2.5} />}
              label="Billetera"
            />
          </div>
        </div>

        {ledger.activeWallets.length === 0 ? (
          <div className="glass-card rounded-[var(--radius-xl)] p-8 text-center">
            <div className="mx-auto mb-3 inline-flex h-12 w-12 items-center justify-center rounded-[14px] bg-pill text-foreground">
              <WalletLucide className="h-5 w-5" />
            </div>
            <h3 className="text-base font-bold text-foreground">
              Creá tu primera billetera
            </h3>
            <p className="mt-1 mx-auto max-w-sm text-sm text-muted">
              Agregá Mercado Pago, Efectivo o tu Banco con su saldo inicial para
              llevar control real de tu dinero disponible y reservado.
            </p>
            <div className="mt-5 flex justify-center">
              <GlassButton
                tone="primary"
                size="md"
                onClick={openNewWallet}
                icon={<Plus className="h-4 w-4" strokeWidth={2.5} />}
                label="Crear billetera"
              />
            </div>
          </div>
        ) : (
          <HorizontalCardCarousel variant="wide" ariaLabel="Tus billeteras">
            {ledger.activeWallets.map((w) => {
              const y = computeWalletMonthlyYield(
                w,
                transactions,
                yieldRates,
                todayIso,
                walletYieldDays,
                reserves
              );
              const showUsdPrimary = !w.hasArsActivity && w.hasUsdActivity;
              const kindSubtitle =
                w.hasArsActivity && w.hasUsdActivity
                  ? "ARS y USD"
                  : WALLET_KIND_LABELS[w.kind];

              return (
                <WalletCard
                  key={w.id}
                  name={w.name}
                  kind={kindSubtitle}
                  href={`/billeteras/${w.id}`}
                  accentColor={w.color}
                  icon={<WalletIcon kind={w.kind} name={w.name} className="h-[18px] w-[18px]" />}
                  balanceLabel="Libre para gastar"
                  balance={
                    showUsdPrimary
                      ? formatUsd(w.availableUsd)
                      : formatCurrency(w.availableArs)
                  }
                  subbalance={
                    w.hasArsActivity && w.hasUsdActivity
                      ? `+ ${formatUsd(w.availableUsd)}`
                      : undefined
                  }
                  totalLabel="Total"
                  available={
                    showUsdPrimary
                      ? formatUsd(w.totalUsd)
                      : formatCurrency(w.totalArs)
                  }
                  reservedLabel={
                    w.reservesBreakdown.length > 0
                      ? `Reservado (${w.reservesBreakdown.length})`
                      : "Reservado"
                  }
                  reserved={
                    showUsdPrimary
                      ? formatUsd(w.reservedUsd)
                      : formatCurrency(w.reservedArs)
                  }
                  showYield={Boolean(y)}
                  yieldRate={
                    y
                      ? y.tna !== null
                        ? `${y.tna.toFixed(1)}% TNA`
                        : y.providerLabel
                      : undefined
                  }
                  yieldProjection={
                    y
                      ? y.tna !== null
                        ? `~${formatCurrency(y.projectedFullMonthArs)}/mes`
                        : "Sin tasa"
                      : undefined
                  }
                  onReserve={() =>
                    openTransferModal({
                      fromWalletId: w.id,
                      toWalletId: w.id,
                      toReserveId: ledger.reserves[0]?.id ?? "",
                    })
                  }
                  onSpend={() =>
                    openNewTx({
                      type: "expense",
                      fromWalletId: w.id,
                    })
                  }
                />
              );
            })}
          </HorizontalCardCarousel>
        )}
      </section>

      {/* Sección 5: Historial unificado de Transacciones */}
      <section aria-label="Historial de transacciones" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-[15px] sm:text-[16px] font-bold tracking-[-0.015em] text-foreground">
              Transacciones
            </h2>
            {isHistoryLoading ? (
              <Loader2
                className="h-3.5 w-3.5 animate-spin text-muted"
                aria-label="Cargando transacciones"
              />
            ) : null}
          </div>

          <span className="sm:hidden text-[12px] font-medium text-muted">
            {currentMonthShortLabel}
          </span>

          <div className="hidden sm:flex items-center gap-2">
            <Link
              href="/importar"
              className="inline-flex items-center justify-center gap-1.5 h-[34px] px-[13px] rounded-full border border-glass-border bg-glass-strong backdrop-blur-[16px] text-[12px] font-semibold text-foreground shadow-[var(--glass-shadow-sm),0_0_0_1px_var(--glass-ring),inset_0_1px_0_var(--glass-inset)] hover:bg-surface hover:-translate-y-px transition-all"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Importar CSV</span>
            </Link>
            <GlassButton
              tone="glass"
              size="sm"
              onClick={() => openNewTx({ type: "exchange" })}
              icon={<RefreshCw className="h-3.5 w-3.5" />}
              label="Cambio USD"
            />
          </div>
        </div>

        {/* Búsqueda y ordenamiento (Liquid Glass) */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted z-10"
              aria-hidden="true"
            />
            <input
              type="text"
              value={txSearch}
              onChange={(e) => setTxSearch(e.target.value)}
              placeholder="Buscar por nombre, categoría o nota..."
              aria-label="Buscar transacciones"
              className="w-full h-10 pl-10 pr-9 rounded-[14px] bg-glass-subtle border border-glass-border backdrop-blur-[16px] shadow-[var(--glass-shadow-sm),inset_0_1px_0_var(--glass-inset)] text-[13px] text-foreground placeholder:text-muted transition-all focus:outline-none focus:border-brand-red focus:ring-2 focus:ring-brand-red/30"
            />
            {txSearch ? (
              <button
                type="button"
                onClick={() => setTxSearch("")}
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 z-10 inline-flex h-6 w-6 items-center justify-center rounded-full text-muted hover:text-foreground hover:bg-pill transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          <div ref={sortMenuRef} className="relative shrink-0 sm:w-[192px]">
            <button
              type="button"
              onClick={() => setSortMenuOpen((prev) => !prev)}
              aria-haspopup="listbox"
              aria-expanded={sortMenuOpen}
              aria-label="Ordenar transacciones"
              className={`w-full h-10 px-3 rounded-[14px] bg-glass-subtle border backdrop-blur-[16px] shadow-[var(--glass-shadow-sm),inset_0_1px_0_var(--glass-inset)] text-[13px] font-medium text-foreground flex items-center justify-between gap-2 transition-all cursor-pointer hover:bg-glass-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red/30 ${
                sortMenuOpen
                  ? "border-brand-red/60 bg-glass-strong"
                  : "border-glass-border"
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <ArrowUpDown
                  className="h-3.5 w-3.5 text-muted shrink-0"
                  aria-hidden="true"
                />
                <span className="truncate">
                  {txSort === "date_desc"
                    ? "Más recientes"
                    : txSort === "date_asc"
                      ? "Más antiguos"
                      : txSort === "amount_desc"
                        ? "Mayor monto"
                        : "Menor monto"}
                </span>
              </span>
              <ChevronDown
                className={`h-4 w-4 text-muted shrink-0 transition-transform duration-200 ${
                  sortMenuOpen ? "rotate-180 text-foreground" : ""
                }`}
                aria-hidden="true"
              />
            </button>

            {sortMenuOpen ? (
              <div
                role="listbox"
                aria-label="Ordenar transacciones"
                className="animate-grow-up absolute right-0 top-[calc(100%+6px)] z-30 w-full min-w-[192px] glass-popover rounded-[16px] p-1.5 space-y-0.5"
              >
                {(
                  [
                    { value: "date_desc", label: "Más recientes" },
                    { value: "date_asc", label: "Más antiguos" },
                    { value: "amount_desc", label: "Mayor monto" },
                    { value: "amount_asc", label: "Menor monto" },
                  ] as const
                ).map((opt) => {
                  const selected = txSort === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        setTxSort(opt.value);
                        setTxPage(1);
                        setSortMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[11px] text-left text-[12.5px] font-medium transition-colors cursor-pointer ${
                        selected
                          ? "bg-foreground text-background font-semibold"
                          : "text-foreground hover:bg-pill/80"
                      }`}
                    >
                      <span>{opt.label}</span>
                      {selected ? (
                        <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        </div>

        {/* Filtros por tipo (SegmentedControl Liquid Glass) */}
        <div className="max-w-full py-0.5">
          <SegmentedControl
            ariaLabel="Filtrar transacciones por tipo"
            value={txFilter}
            onChange={(next) => {
              setTxFilter(next);
              setTxPage(1);
            }}
            className="max-w-full overflow-x-auto no-scrollbar whitespace-nowrap"
            options={[
              { value: "all", label: "Todas" },
              { value: "expense", label: "Gastos" },
              { value: "income", label: "Ingresos" },
              { value: "transfer", label: "Transferencias" },
              { value: "exchange", label: "Cambios" },
            ]}
          />
        </div>

        {historyError ? (
          <div
            role="alert"
            className="rounded-[14px] bg-brand-red-soft border border-brand-red/20 px-4 py-2.5 text-xs text-brand-red font-medium"
          >
            {historyError}
          </div>
        ) : null}

        {displayedPage.items.length === 0 ? (
          <div
            className={`glass-card rounded-[var(--radius-xl)] p-8 text-center transition-opacity ${
              isHistoryLoading ? "opacity-60 pointer-events-none" : ""
            }`}
          >
            <p className="text-sm font-semibold text-foreground">
              {normalizedSearch
                ? "Sin resultados para tu búsqueda"
                : "Sin transacciones para este filtro"}
            </p>
            <p className="mt-1 text-xs text-muted">
              {normalizedSearch
                ? "Probá con otro nombre, categoría o nota."
                : "Registrá un gasto, un ingreso, una transferencia o un cambio de moneda."}
            </p>
          </div>
        ) : (
          <div
            className={`space-y-4 transition-opacity ${
              isHistoryLoading ? "opacity-60 pointer-events-none" : ""
            }`}
          >
            {isAmountSort ? (
              <div className="glass-card rounded-[var(--radius-xl)] overflow-hidden">
                <div className="px-4 py-2.5 bg-glass-subtle border-b border-[var(--glass-divider)] flex flex-wrap items-center justify-between gap-2 text-[12px]">
                  <span className="font-bold text-foreground">
                    {txSort === "amount_desc"
                      ? "Ordenado por mayor monto"
                      : "Ordenado por menor monto"}
                  </span>
                  <span className="font-mono tabular-nums text-muted">
                    {displayedPage.totalCount}{" "}
                    {displayedPage.totalCount === 1
                      ? "resultado"
                      : "resultados"}
                  </span>
                </div>
                <div className="divide-y divide-[var(--glass-divider)]">
                  {displayedPage.items.map((tx) => (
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
            ) : (
              monthGroups.map((group) => (
                <div
                  key={group.key}
                  className="glass-card rounded-[var(--radius-xl)] overflow-hidden"
                >
                  <div className="px-4 py-2.5 bg-glass-subtle border-b border-[var(--glass-divider)] flex flex-wrap items-center justify-between gap-2 text-[12px]">
                    <span className="font-bold text-foreground">
                      {group.label}
                    </span>
                    <div className="flex items-center gap-3 font-mono tabular-nums">
                      {group.incomesArs > 0 ? (
                        <span className="text-income font-bold">
                          +{formatCurrency(group.incomesArs)}
                        </span>
                      ) : null}
                      {group.expensesArs > 0 ? (
                        <span className="text-brand-red font-bold">
                          −{formatCurrency(group.expensesArs)}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="divide-y divide-[var(--glass-divider)]">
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
              ))
            )}
            <PaginationBar
              page={txPage}
              totalItems={displayedPage.totalCount}
              pageSize={displayedPage.pageSize || HISTORY_PAGE_SIZE}
              onPageChange={setTxPage}
              itemLabel="transacciones"
            />
          </div>
        )}
      </section>

      <MobilePopover
        open={fabMenuOpen}
        onClose={() => setFabMenuOpen(false)}
        ariaLabel="Nueva transacción"
        panelClassName="right-4 bottom-[calc(var(--pwa-nav-bottom-offset)+4.25rem)] w-[248px] rounded-[22px] p-2 flex flex-col gap-1"
      >
        <button
          type="button"
          role="menuitem"
          onClick={() => openNewTx({ type: "expense" })}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-[15px] text-left text-foreground hover:bg-pill/65 active:scale-[0.99] transition-all cursor-pointer"
        >
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-brand-red-soft text-brand-red">
            <ArrowUpRight className="h-4 w-4" strokeWidth={2.2} />
          </span>
          <span className="min-w-0">
            <span className="block text-[13.5px] font-semibold leading-snug">
              Nuevo gasto
            </span>
            <span className="block text-[11px] text-muted leading-tight">
              Registrar un egreso
            </span>
          </span>
        </button>

        <button
          type="button"
          role="menuitem"
          onClick={() => openNewTx({ type: "income" })}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-[15px] text-left text-foreground hover:bg-pill/65 active:scale-[0.99] transition-all cursor-pointer"
        >
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-income-soft text-income">
            <ArrowDownLeft className="h-4 w-4" strokeWidth={2.2} />
          </span>
          <span className="min-w-0">
            <span className="block text-[13.5px] font-semibold leading-snug">
              Nuevo ingreso
            </span>
            <span className="block text-[11px] text-muted leading-tight">
              Sumar dinero a una billetera
            </span>
          </span>
        </button>

        <button
          type="button"
          role="menuitem"
          onClick={() => openTransferModal()}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-[15px] text-left text-foreground hover:bg-pill/65 active:scale-[0.99] transition-all cursor-pointer"
        >
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-pill text-foreground">
            <ArrowLeftRight className="h-4 w-4" strokeWidth={2.1} />
          </span>
          <span className="min-w-0">
            <span className="block text-[13.5px] font-semibold leading-snug">
              Transferir / Reservar
            </span>
            <span className="block text-[11px] text-muted leading-tight">
              Mover entre billeteras o bolsillos
            </span>
          </span>
        </button>

        <button
          type="button"
          role="menuitem"
          onClick={() => openNewTx({ type: "exchange" })}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-[15px] text-left text-foreground hover:bg-pill/65 active:scale-[0.99] transition-all cursor-pointer"
        >
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-warning-soft text-warning">
            <RefreshCw className="h-4 w-4" strokeWidth={2.1} />
          </span>
          <span className="min-w-0">
            <span className="block text-[13.5px] font-semibold leading-snug">
              Cambio USD
            </span>
            <span className="block text-[11px] text-muted leading-tight">
              Convertir ARS ↔ USD
            </span>
          </span>
        </button>
      </MobilePopover>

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
        savedCategories={savedCategories}
        onCategoryCreated={(cat) =>
          setSavedCategories((prev) =>
            prev.some((c) => c.id === cat.id) ? prev : [cat, ...prev]
          )
        }
        prefill={txPrefill}
        editingTransaction={editingTx}
        onClose={() => setTxModalOpen(false)}
      />

      <TransferModal
        key={`transfer-${transferModalKey}`}
        open={transferModalOpen}
        defaultDate={txDefaultDate}
        wallets={ledger.wallets}
        reserves={ledger.reserves}
        positionsByKey={ledger.positionsByKey}
        prefill={transferPrefill}
        onClose={() => setTransferModalOpen(false)}
      />

      <WalletFormModal
        key={`wallet-${walletModalKey}`}
        open={walletModalOpen}
        yieldRates={yieldRates}
        onClose={() => setWalletModalOpen(false)}
      />

      <ConfirmPendingModal
        key={`pending-confirm-${pendingConfirmKey}`}
        target={pendingConfirmTarget}
        todayIso={todayIso}
        wallets={ledger.wallets}
        reserves={reserves}
        onClose={() => setPendingConfirmTarget(null)}
        onRequestSkip={(target) => {
          if (target.kind === "yield") {
            setSkippingYieldDay(target.item);
          } else {
            setSkippingScheduledIncome(target.item);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(skippingYieldDay)}
        title="Omitir rendimiento de este día"
        description={
          skippingYieldDay
            ? `Se omitirá el rendimiento estimado de "${skippingYieldDay.walletName}" del ${formatDate(skippingYieldDay.yieldDate)}${skippingYieldDay.includedDates.length > 1 ? ` (${skippingYieldDay.includedDates.length} días acumulados)` : ""} (${formatCurrency(skippingYieldDay.estimatedAmountArs)}) sin crear ningún ingreso.`
            : ""
        }
        confirmLabel="Omitir día"
        variant="warning"
        loading={isPending}
        onConfirm={() => {
          if (!skippingYieldDay) return;
          startTransition(async () => {
            await skipWalletYieldDay({
              walletId: skippingYieldDay.walletId,
              yieldDate: skippingYieldDay.yieldDate,
              estimatedAmount: skippingYieldDay.estimatedAmountArs,
              tnaApplied: skippingYieldDay.tna,
              includedDates: skippingYieldDay.includedDates,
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
        variant="warning"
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
