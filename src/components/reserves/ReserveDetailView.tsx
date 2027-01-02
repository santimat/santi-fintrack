"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Loader2,
  Pencil,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { deleteReserve } from "@/app/reservas/actions";
import { deleteTransaction } from "@/app/transacciones/actions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import {
  useHeaderAction,
  useHeaderBack,
} from "@/components/HeaderActionContext";
import { WalletIcon } from "@/components/WalletIcon";
import { UsdRateChart } from "@/components/budgets/UsdRateChart";
import {
  ReserveActionModal,
  type ReserveActionMode,
} from "@/components/reserves/ReserveActionModal";
import { ReserveFormModal } from "@/components/reserves/ReserveFormModal";
import { TransactionDetailModal } from "@/components/transactions/TransactionDetailModal";
import {
  TransactionFormModal,
  type TransactionFormPrefill,
} from "@/components/transactions/TransactionFormModal";
import { TransactionRow } from "@/components/transactions/TransactionRow";
import { GlassButton, PaginationBar } from "@/components/ui";
import type { DolarBlueQuote } from "@/lib/dolar";
import { formatCurrency, formatUsd, getTodayIsoDate } from "@/lib/format";
import {
  computeUsdRateStatsFromTransactions,
  groupTransactionsByMonth,
  summarizeTransactionsByCategory,
} from "@/lib/transactions";
import type { TransactionsPageResult } from "@/lib/queries/transactions-page";
import type { TransactionOrigin } from "@/lib/transaction-origins";
import {
  computeLedgerState,
  WALLET_KIND_OPTIONS,
  type Reserve,
  type Transaction,
  type Wallet,
  type WalletKind,
} from "@/lib/wallets";

interface ReserveDetailViewProps {
  reserveId: string;
  wallets: Wallet[];
  reserves: Reserve[];
  transactions: Transaction[];
  initialTransactionsPage: TransactionsPageResult;
  originsByTxId: Record<string, TransactionOrigin>;
  currentMonthKey: string;
  todayIso: string;
  dolarBlue: DolarBlueQuote | null;
}

const WALLET_KIND_LABEL: Record<WalletKind, string> = WALLET_KIND_OPTIONS.reduce(
  (acc, item) => {
    acc[item.value] = item.label;
    return acc;
  },
  {} as Record<WalletKind, string>
);

const HISTORY_PAGE_SIZE = 20;

export function ReserveDetailView({
  reserveId,
  wallets,
  reserves,
  transactions,
  initialTransactionsPage,
  originsByTxId,
  currentMonthKey,
  todayIso,
  dolarBlue,
}: ReserveDetailViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // Dedicated Liquid Glass action modal (Reservar / Liberar / Cambiar USD / Gastar)
  const [actionMode, setActionMode] = useState<ReserveActionMode | null>(null);
  const [actionModalKey, setActionModalKey] = useState(0);
  const [actionDate, setActionDate] = useState(todayIso);

  // Transaction detail & edit modal (for editing existing ledger entries)
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txModalKey, setTxModalKey] = useState(0);
  const [defaultDate, setDefaultDate] = useState(todayIso);
  const [txPrefill, setTxPrefill] = useState<TransactionFormPrefill>({});
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [txToDelete, setTxToDelete] = useState<Transaction | null>(null);

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editModalKey, setEditModalKey] = useState(0);
  const [deleteReserveOpen, setDeleteReserveOpen] = useState(false);
  const [historyPage, setHistoryPage] = useState(1);

  const ledger = useMemo(
    () => computeLedgerState(wallets, reserves, transactions, currentMonthKey),
    [wallets, reserves, transactions, currentMonthKey]
  );

  const reserve = ledger.reservesById.get(reserveId);

  const reserveTransactions = useMemo(
    () =>
      transactions.filter(
        (tx) =>
          tx.from_reserve_id === reserveId || tx.to_reserve_id === reserveId
      ),
    [transactions, reserveId]
  );

  const initialHistoryKey = `${reserveId}|1`;
  const historyRequestKey = `${reserveId}|${historyPage}`;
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
      page: String(historyPage),
      pageSize: String(HISTORY_PAGE_SIZE),
      reserveId,
    });

    fetch(`/api/transactions?${params.toString()}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error("No se pudieron cargar los movimientos.");
        }
        return (await res.json()) as TransactionsPageResult;
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        if (data.items.length === 0 && data.totalCount > 0 && historyPage > 1) {
          const lastPage = Math.max(
            1,
            Math.ceil(data.totalCount / (data.pageSize || HISTORY_PAGE_SIZE))
          );
          setHistoryPage(lastPage);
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
            : "No se pudieron cargar los movimientos.";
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
    reserveId,
    historyPage,
    initialTransactionsPage,
  ]);

  const monthGroups = useMemo(
    () => groupTransactionsByMonth(displayedPage.items),
    [displayedPage.items]
  );

  const usdRateStats = useMemo(
    () => computeUsdRateStatsFromTransactions(reserveTransactions, reserveId),
    [reserveTransactions, reserveId]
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

  function openAction(mode: ReserveActionMode) {
    setActionDate(getTodayIsoDate());
    setActionModalKey((k) => k + 1);
    setActionMode(mode);
  }

  useHeaderBack({ href: "/reservas", label: "Reservas" });
  useHeaderAction({
    label: "Apartar dinero",
    onClick: () => openAction("reserve"),
  });

  if (!reserve) return null;

  const equivArs =
    dolarBlue && dolarBlue.compra > 0 && reserve.totalUsd > 0
      ? Math.round(reserve.totalArs + reserve.totalUsd * dolarBlue.compra)
      : null;

  const arsWalletHint = reserve.positions.find((p) => p.ars > 0)?.walletName;

  function handleConfirmDeleteTx() {
    if (!txToDelete) return;
    const id = txToDelete.id;
    startTransition(async () => {
      await deleteTransaction(id);
      setTxToDelete(null);
    });
  }

  function handleConfirmDeleteReserve() {
    startTransition(async () => {
      const res = await deleteReserve(reserveId);
      if (!res.error) {
        setDeleteReserveOpen(false);
        router.push("/reservas");
      }
    });
  }

  const hasBalances = reserve.totalArs > 0 || reserve.totalUsd > 0;
  const monthDone =
    Boolean(reserve.monthly_amount) &&
    reserve.monthlyProgress !== null &&
    reserve.monthlyProgress >= 100;

  return (
    <div className="space-y-[18px]">
      {/* Detail Header */}
      <header className="flex items-start sm:items-end justify-between gap-3 px-0.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <span
              className="h-3 w-3 sm:h-3.5 sm:w-3.5 rounded-full shrink-0"
              style={{
                backgroundColor: reserve.color,
                boxShadow: `0 0 0 4px ${reserve.color}24`,
              }}
            />
            <h1 className="text-[21px] sm:text-[26px] font-bold tracking-[-0.025em] leading-[1.15] text-foreground truncate">
              {reserve.name}
            </h1>
          </div>
          {reserve.note ? (
            <p className="mt-1 text-[12px] sm:text-[13px] text-muted">
              {reserve.note}
            </p>
          ) : null}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <GlassButton
            tone="glass"
            size="sm"
            onClick={() => {
              setEditModalKey((k) => k + 1);
              setEditModalOpen(true);
            }}
            icon={<Pencil className="h-3.5 w-3.5" />}
            label="Editar"
          />
          <button
            type="button"
            onClick={() => setDeleteReserveOpen(true)}
            aria-label="Eliminar reserva"
            className="h-[34px] w-[34px] rounded-full border border-[rgba(138,27,27,0.28)] bg-brand-red text-on-accent hover:bg-brand-red-hover inline-flex items-center justify-center transition-all active:scale-95 cursor-pointer shadow-[0_6px_14px_rgba(168,35,35,0.26),inset_0_1px_0_rgba(255,255,255,0.22)]"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Balance + Progress Glass Card */}
      <section className="glass-panel rounded-[var(--radius-xl)] overflow-hidden">
        <div
          className="h-1 sm:h-[5px] w-full"
          style={{ backgroundColor: reserve.color }}
          aria-hidden="true"
        />

        <div className="p-4 sm:px-[22px] sm:py-5 space-y-4 sm:space-y-[18px]">
          {/* Balances */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-5">
            <div className="glass-well rounded-[var(--radius-md)] p-3 sm:px-4 sm:py-3.5 min-w-0">
              <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
                Total en ARS
              </p>
              <p className="mt-1 sm:mt-1.5 font-mono text-[21px] sm:text-[30px] font-bold tracking-[-0.03em] sm:tracking-[-0.04em] leading-[1.05] tabular-nums text-foreground truncate">
                {formatCurrency(reserve.totalArs)}
              </p>
              <p className="mt-1 text-[10px] sm:text-[11.5px] text-muted truncate">
                {arsWalletHint
                  ? `Alojado en ${arsWalletHint}`
                  : "Sin fondos en ARS"}
              </p>
            </div>

            <div className="glass-well rounded-[var(--radius-md)] p-3 sm:px-4 sm:py-3.5 min-w-0">
              <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
                Total en USD
              </p>
              <p className="mt-1 sm:mt-1.5 font-mono text-[21px] sm:text-[30px] font-bold tracking-[-0.03em] sm:tracking-[-0.04em] leading-[1.05] tabular-nums text-income truncate">
                {formatUsd(reserve.totalUsd)}
              </p>
              {equivArs !== null ? (
                <p className="mt-1 text-[10px] sm:text-[11.5px] text-muted tabular-nums truncate">
                  Total ≈{" "}
                  <strong className="font-mono text-foreground">
                    {formatCurrency(equivArs)}
                  </strong>
                  {dolarBlue ? (
                    <span className="hidden sm:inline">
                      {" "}
                      al Blue ({formatCurrency(dolarBlue.compra)} compra)
                    </span>
                  ) : null}
                </p>
              ) : (
                <p className="mt-1 text-[10px] sm:text-[11.5px] text-muted truncate">
                  {reserve.totalUsd > 0
                    ? "En moneda extranjera"
                    : "Sin fondos en USD"}
                </p>
              )}
            </div>
          </div>

          {/* Goal & Monthly Plan Progress Bars */}
          {reserve.goal_amount || reserve.monthly_amount ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-5 pt-3.5 border-t border-[var(--glass-divider)]">
              {reserve.goal_amount ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] sm:text-[12px]">
                    <span className="text-muted font-medium">
                      Meta en {reserve.goal_currency}
                    </span>
                    <span className="font-mono font-bold text-foreground tabular-nums">
                      {reserve.goal_currency === "USD"
                        ? `${formatUsd(reserve.totalUsd)} / ${formatUsd(reserve.goal_amount)}`
                        : `${formatCurrency(reserve.totalArs)} / ${formatCurrency(reserve.goal_amount)}`}{" "}
                      <span style={{ color: reserve.color }}>
                        ({Math.round(reserve.goalProgress ?? 0)}%)
                      </span>
                    </span>
                  </div>
                  <div className="h-[6px] sm:h-2 rounded-full bg-pill overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, reserve.goalProgress ?? 0)}%`,
                        backgroundColor: reserve.color,
                      }}
                    />
                  </div>
                </div>
              ) : null}

              {reserve.monthly_amount ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] sm:text-[12px]">
                    <span className="text-muted font-medium">
                      Aporte mensual
                    </span>
                    <span
                      className={`font-mono font-bold tabular-nums ${
                        monthDone ? "text-income" : "text-foreground"
                      }`}
                    >
                      {reserve.monthly_currency === "USD"
                        ? `${formatUsd(reserve.contributedThisMonthUsd)} / ${formatUsd(reserve.monthly_amount)}`
                        : `${formatCurrency(reserve.contributedThisMonthArs)} / ${formatCurrency(reserve.monthly_amount)}`}{" "}
                      ({Math.round(reserve.monthlyProgress ?? 0)}%)
                    </span>
                  </div>
                  <div className="h-[6px] sm:h-2 rounded-full bg-pill overflow-hidden">
                    <div
                      className="h-full rounded-full bg-income transition-all duration-300"
                      style={{
                        width: `${Math.min(100, reserve.monthlyProgress ?? 0)}%`,
                      }}
                    />
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Spending Limit Banner */}
          {reserve.spending_limit ? (
            <div
              className={`rounded-[14px] border px-3.5 py-2.5 text-[12px] flex items-center justify-between gap-2 ${
                reserve.limitStatus === "exceeded"
                  ? "bg-brand-red-soft border-brand-red/25 text-brand-red"
                  : reserve.limitStatus === "warning"
                    ? "bg-warning-soft border-warning/28 text-warning"
                    : "bg-glass-subtle border-glass-border text-muted"
              }`}
            >
              <span className="flex items-center gap-2 font-medium">
                {reserve.limitStatus === "exceeded" ||
                reserve.limitStatus === "warning" ? (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                ) : null}
                <span>
                  Límite{" "}
                  {reserve.spending_limit_period === "monthly"
                    ? "mensual"
                    : "total"}{" "}
                  de gasto
                </span>
              </span>
              <span className="font-mono font-bold tabular-nums">
                {formatCurrency(reserve.limitSpentArs)} /{" "}
                {formatCurrency(reserve.spending_limit)} (
                {Math.round(reserve.limitProgress ?? 0)}%)
              </span>
            </div>
          ) : null}

          {/* Quick Actions (4-col desktop, 2x2 mobile) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5 pt-0.5">
            <button
              type="button"
              onClick={() => openAction("reserve")}
              className="h-10 px-3.5 rounded-full sm:rounded-[14px] bg-foreground text-background text-[12px] sm:text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 shadow-[0_3px_10px_rgba(74,62,54,0.12),inset_0_1px_0_rgba(255,255,255,0.22)] hover:bg-ink-soft hover:-translate-y-px active:scale-[0.97] transition-all cursor-pointer"
            >
              <ArrowDownLeft className="h-3.5 w-3.5 text-income" />
              <span>Reservar</span>
            </button>

            <button
              type="button"
              onClick={() => openAction("release")}
              disabled={reserve.positions.length === 0}
              className="h-10 px-3.5 rounded-full sm:rounded-[14px] bg-glass-strong text-foreground border border-glass-border text-[12px] sm:text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 shadow-[var(--glass-shadow-sm),inset_0_1px_0_var(--glass-inset)] hover:bg-surface hover:-translate-y-px active:scale-[0.97] transition-all disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span>Liberar</span>
            </button>

            <button
              type="button"
              onClick={() => openAction("exchange")}
              className="h-10 px-3.5 rounded-full sm:rounded-[14px] bg-glass-strong text-foreground border border-glass-border text-[12px] sm:text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 shadow-[var(--glass-shadow-sm),inset_0_1px_0_var(--glass-inset)] hover:bg-surface hover:-translate-y-px active:scale-[0.97] transition-all cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5 text-warning" />
              <span>Cambiar USD</span>
            </button>

            <button
              type="button"
              onClick={() => openAction("spend")}
              className="h-10 px-3.5 rounded-full sm:rounded-[14px] bg-brand-red-soft text-brand-red border border-[rgba(168,35,35,0.18)] text-[12px] sm:text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 shadow-[0_4px_12px_rgba(168,35,35,0.08)] hover:opacity-90 hover:-translate-y-px active:scale-[0.97] transition-all cursor-pointer"
            >
              <ArrowUpRight className="h-3.5 w-3.5" />
              <span>Gastar</span>
            </button>
          </div>
        </div>
      </section>

      {/* Where it is stored + USD Rate Chart */}
      <div
        className={`grid grid-cols-1 gap-4 items-stretch ${
          usdRateStats ? "lg:grid-cols-[1fr_1.15fr]" : ""
        }`}
      >
        <section className="glass-panel rounded-[var(--radius-lg)] p-4 sm:px-[18px] sm:py-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[14px] font-bold text-foreground">
              Dónde está guardada
            </h2>
            <span className="text-[11px] sm:text-[11.5px] text-muted">
              {reserve.positions.length}{" "}
              {reserve.positions.length === 1 ? "billetera" : "billeteras"}
            </span>
          </div>

          {reserve.positions.length === 0 ? (
            <p className="text-[12px] text-muted leading-relaxed">
              Todavía no apartaste plata en esta reserva. Tocá{" "}
              <strong className="text-foreground">Reservar</strong> para mover
              fondos desde una billetera como transacción.
            </p>
          ) : (
            <div className="flex flex-col gap-2.5 flex-1">
              {reserve.positions.map((pos) => {
                const walletColor =
                  ledger.walletsById.get(pos.walletId)?.color ?? "#5C534E";
                const currencies = [
                  pos.ars > 0 ? "ARS" : null,
                  pos.usd > 0 ? "USD" : null,
                ]
                  .filter(Boolean)
                  .join(" · ");

                return (
                  <Link
                    key={pos.walletId}
                    href={`/billeteras/${pos.walletId}`}
                    className="glass-well rounded-[14px] px-3 py-2.5 sm:px-3.5 sm:py-3 flex items-center justify-between gap-2.5 no-underline hover:-translate-y-px"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="inline-flex h-8 w-8 sm:h-[34px] sm:w-[34px] shrink-0 items-center justify-center rounded-[10px] text-[#FFFBF7] shadow-[0_2px_6px_rgba(54,44,38,0.12)] overflow-hidden"
                        style={{ backgroundColor: walletColor }}
                      >
                        <WalletIcon
                          kind={pos.walletKind}
                          name={pos.walletName}
                          className="h-4 w-4"
                        />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold text-foreground truncate">
                          {pos.walletName}
                        </p>
                        <p className="text-[11px] text-muted truncate">
                          {WALLET_KIND_LABEL[pos.walletKind]}
                          {currencies ? ` · ${currencies}` : ""}
                        </p>
                      </div>
                    </div>

                    <div className="text-right font-mono tabular-nums shrink-0">
                      {pos.ars > 0 ? (
                        <p className="text-[13px] sm:text-[14px] font-bold text-foreground">
                          {formatCurrency(pos.ars)}
                        </p>
                      ) : null}
                      {pos.usd > 0 ? (
                        <p className="text-[12px] sm:text-[13px] font-bold text-income">
                          {formatUsd(pos.usd)}
                        </p>
                      ) : null}
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {usdRateStats ? (
          <section className="glass-panel rounded-[var(--radius-lg)] p-4 sm:px-[18px] sm:py-4 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[14px] font-bold text-foreground">
                Evolución de cotización USD
              </h2>
              <span className="text-[11px] sm:text-[11.5px] text-muted tabular-nums">
                Prom. ponderado:{" "}
                <strong className="font-mono text-foreground">
                  {formatCurrency(Math.round(usdRateStats.weightedAverage))}
                </strong>
              </span>
            </div>
            <UsdRateChart points={usdRateStats.points} color={reserve.color} />
          </section>
        ) : null}
      </div>

      {/* Historial de la reserva */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-2">
            <h2 className="text-[15px] font-bold text-foreground">
              Historial de la reserva ({reserveTransactions.length})
            </h2>
            {isHistoryLoading ? (
              <Loader2
                className="h-3.5 w-3.5 animate-spin text-muted"
                aria-label="Cargando movimientos"
              />
            ) : null}
          </div>
          <span className="text-[11px] sm:text-[12px] text-muted">
            Últimos movimientos en el ledger unificado
          </span>
        </div>

        {historyError ? (
          <div
            role="alert"
            className="rounded-[14px] bg-brand-red-soft border border-brand-red/20 px-4 py-2.5 text-xs text-brand-red font-medium"
          >
            {historyError}
          </div>
        ) : null}

        {monthGroups.length === 0 ? (
          <div
            className={`glass-panel rounded-[var(--radius-lg)] p-6 text-center text-[12px] text-muted transition-opacity ${
              isHistoryLoading ? "opacity-60 pointer-events-none" : ""
            }`}
          >
            Sin transacciones registradas todavía.
          </div>
        ) : (
          <div
            className={`glass-panel rounded-[var(--radius-lg)] overflow-hidden transition-opacity ${
              isHistoryLoading ? "opacity-60 pointer-events-none" : ""
            }`}
          >
            {monthGroups.map((group, idx) => (
              <div key={group.key}>
                <div
                  className={`px-4 sm:px-[18px] py-2.5 bg-background/45 flex items-center justify-between text-[11.5px] sm:text-[12px] font-semibold text-muted ${
                    idx > 0
                      ? "border-t border-b border-[var(--glass-divider)]"
                      : "border-b border-[var(--glass-divider)]"
                  }`}
                >
                  <span>{group.label}</span>
                  <span className="font-mono">{group.items.length} mov.</span>
                </div>
                <div className="divide-y divide-[var(--glass-divider)]">
                  {group.items.map((tx) => (
                    <TransactionRow
                      key={tx.id}
                      transaction={tx}
                      walletsById={ledger.walletsById}
                      reservesById={ledger.reservesById}
                      perspectiveReserveId={reserveId}
                      onSelect={setSelectedTx}
                      onEdit={(item) => {
                        setEditingTx(item);
                        setTxPrefill({});
                        setDefaultDate(item.transaction_date);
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
        <PaginationBar
          page={historyPage}
          totalItems={displayedPage.totalCount}
          pageSize={displayedPage.pageSize || HISTORY_PAGE_SIZE}
          onPageChange={setHistoryPage}
          itemLabel="movimientos"
        />
      </section>

      {/* Dedicated Liquid Glass Action Modal (Reservar / Liberar / Cambiar USD / Gastar) */}
      {actionMode ? (
        <ReserveActionModal
          key={`action-${actionMode}-${actionModalKey}`}
          open={Boolean(actionMode)}
          mode={actionMode}
          reserve={reserve}
          wallets={ledger.wallets}
          positionsByKey={ledger.positionsByKey}
          existingExpenseCategories={existingExpenseCategories}
          defaultDate={actionDate}
          dolarBlue={dolarBlue}
          onClose={() => setActionMode(null)}
        />
      ) : null}

      <TransactionDetailModal
        transaction={selectedTx}
        walletsById={ledger.walletsById}
        reservesById={ledger.reservesById}
        origin={selectedTx ? originsByTxId[selectedTx.id] ?? null : null}
        perspectiveReserveId={reserveId}
        onClose={() => setSelectedTx(null)}
        onEdit={(item) => {
          setEditingTx(item);
          setTxPrefill({});
          setDefaultDate(item.transaction_date);
          setTxModalKey((k) => k + 1);
          setTxModalOpen(true);
        }}
        onDelete={setTxToDelete}
      />

      <TransactionFormModal
        key={`tx-${txModalKey}`}
        open={txModalOpen}
        defaultDate={defaultDate}
        wallets={ledger.wallets}
        reserves={ledger.reserves}
        positionsByKey={ledger.positionsByKey}
        existingIncomeTags={existingIncomeTags}
        existingExpenseCategories={existingExpenseCategories}
        prefill={txPrefill}
        editingTransaction={editingTx}
        onClose={() => setTxModalOpen(false)}
      />

      <ReserveFormModal
        key={`edit-${editModalKey}`}
        open={editModalOpen}
        wallets={ledger.wallets}
        editingReserve={reserve}
        onClose={() => setEditModalOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(txToDelete)}
        title="Eliminar transacción"
        description="Se eliminará esta transacción y se recalcularán los saldos de tus billeteras y reservas."
        confirmLabel="Eliminar"
        loading={isPending}
        onCancel={() => setTxToDelete(null)}
        onConfirm={handleConfirmDeleteTx}
      />

      <ConfirmDialog
        open={deleteReserveOpen}
        title={`Eliminar reserva "${reserve.name}"`}
        description={
          hasBalances
            ? "Los fondos apartados en esta reserva volverán automáticamente al Saldo Disponible de las billeteras donde están guardados. No se perderá dinero."
            : "Esta acción eliminará la reserva permanentemente."
        }
        notice={
          hasBalances
            ? "Al eliminar, los fondos vuelven al saldo libre de cada billetera."
            : undefined
        }
        confirmLabel="Eliminar reserva"
        loading={isPending}
        onCancel={() => setDeleteReserveOpen(false)}
        onConfirm={handleConfirmDeleteReserve}
      />
    </div>
  );
}
