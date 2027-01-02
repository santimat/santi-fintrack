"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  ArrowDownLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  SkipForward,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
} from "lucide-react";
import {
  deleteWallet,
  skipWalletYieldDay,
  toggleArchiveWallet,
} from "@/app/billeteras/actions";
import { deleteTransaction } from "@/app/transacciones/actions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import {
  useHeaderAction,
  useHeaderBack,
} from "@/components/HeaderActionContext";
import { WalletIcon } from "@/components/WalletIcon";
import { TransactionDetailModal } from "@/components/transactions/TransactionDetailModal";
import {
  TransactionFormModal,
  type TransactionFormPrefill,
} from "@/components/transactions/TransactionFormModal";
import { TransactionRow } from "@/components/transactions/TransactionRow";
import { FilterPill, GlassButton, PaginationBar } from "@/components/ui";
import { AdjustBalanceModal } from "@/components/wallets/AdjustBalanceModal";
import { ConfirmWalletYieldModal } from "@/components/wallets/ConfirmWalletYieldModal";
import { WalletFormModal } from "@/components/wallets/WalletFormModal";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import {
  formatCurrency,
  formatDate,
  formatUsd,
  getTodayIsoDate,
} from "@/lib/format";
import {
  getMonthLabel,
  groupTransactionsByMonth,
  summarizeTransactionsByCategory,
} from "@/lib/transactions";
import type { TransactionsPageResult } from "@/lib/queries/transactions-page";
import type { TransactionOrigin } from "@/lib/transaction-origins";
import {
  WALLET_KIND_OPTIONS,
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

type HistoryFilter = "all" | "income" | "expense" | "reserve" | "exchange";

const HISTORY_PAGE_SIZE = 20;

const KIND_LABELS = new Map<WalletKind, string>(
  WALLET_KIND_OPTIONS.map((opt) => [opt.value, opt.label])
);

interface WalletDetailViewProps {
  walletId: string;
  wallets: Wallet[];
  reserves: Reserve[];
  transactions: Transaction[];
  initialTransactionsPage: TransactionsPageResult;
  originsByTxId: Record<string, TransactionOrigin>;
  yieldRates: Record<string, YieldProviderRate>;
  walletYieldDays: WalletYieldDay[];
  currentMonthKey: string;
  todayIso: string;
}

export function WalletDetailView({
  walletId,
  wallets,
  reserves,
  transactions,
  initialTransactionsPage,
  originsByTxId,
  yieldRates,
  walletYieldDays,
  currentMonthKey,
  todayIso,
}: WalletDetailViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [actionError, setActionError] = useState<string | null>(null);

  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>("all");
  const [txSearch, setTxSearch] = useState("");
  const debouncedTxSearch = useDebouncedValue(txSearch, 300);
  const normalizedSearch = debouncedTxSearch.trim();
  const [pageKey, setPageKey] = useState<{
    filter: HistoryFilter;
    search: string;
    page: number;
  }>({ filter: "all", search: "", page: 1 });

  const historyPage =
    pageKey.filter === historyFilter && pageKey.search === normalizedSearch
      ? pageKey.page
      : 1;

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txModalKey, setTxModalKey] = useState(0);
  const [defaultDate, setDefaultDate] = useState(todayIso);
  const [txPrefill, setTxPrefill] = useState<TransactionFormPrefill>({});
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [txToDelete, setTxToDelete] = useState<Transaction | null>(null);

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editModalKey, setEditModalKey] = useState(0);
  const [adjustModalOpen, setAdjustModalOpen] = useState(false);
  const [adjustModalKey, setAdjustModalKey] = useState(0);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const [confirmingYieldDay, setConfirmingYieldDay] =
    useState<PendingWalletYieldDay | null>(null);
  const [confirmYieldModalKey, setConfirmYieldModalKey] = useState(0);
  const [skippingYieldDay, setSkippingYieldDay] =
    useState<PendingWalletYieldDay | null>(null);
  const [showAllPendingYields, setShowAllPendingYields] = useState(false);

  const ledger = useMemo(
    () => computeLedgerState(wallets, reserves, transactions, currentMonthKey),
    [wallets, reserves, transactions, currentMonthKey]
  );

  const wallet = ledger.walletsById.get(walletId);

  const yieldSummary = useMemo(
    () =>
      wallet
        ? computeWalletMonthlyYield(
            wallet,
            transactions,
            yieldRates,
            todayIso,
            walletYieldDays,
            reserves
          )
        : null,
    [wallet, transactions, yieldRates, todayIso, walletYieldDays, reserves]
  );

  const pendingYieldDays = useMemo(
    () =>
      wallet
        ? collectPendingWalletYieldDays(
            [wallet],
            transactions,
            walletYieldDays,
            yieldRates,
            todayIso,
            reserves
          )
        : [],
    [wallet, transactions, walletYieldDays, yieldRates, todayIso, reserves]
  );

  const visiblePendingYieldDays = showAllPendingYields
    ? pendingYieldDays
    : pendingYieldDays.slice(0, 5);

  const walletTransactions = useMemo(
    () =>
      transactions.filter(
        (tx) => tx.from_wallet_id === walletId || tx.to_wallet_id === walletId
      ),
    [transactions, walletId]
  );

  const initialHistoryKey = `${walletId}|all||1`;
  const historyRequestKey = `${walletId}|${historyFilter}|${normalizedSearch}|${historyPage}`;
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
      walletId,
      walletFilter: historyFilter,
    });
    if (normalizedSearch) {
      params.set("search", normalizedSearch);
    }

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
          setPageKey({
            filter: historyFilter,
            search: normalizedSearch,
            page: lastPage,
          });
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
    walletId,
    historyFilter,
    normalizedSearch,
    historyPage,
    initialTransactionsPage,
  ]);

  const monthGroups = useMemo(
    () => groupTransactionsByMonth(displayedPage.items),
    [displayedPage.items]
  );

  const monthNetArs = useMemo(() => {
    let net = 0;
    for (const tx of walletTransactions) {
      if (!tx.transaction_date.startsWith(currentMonthKey)) continue;
      if (tx.currency !== "ARS") continue;
      if (tx.type === "income" && tx.to_wallet_id === walletId) {
        net += tx.amount;
      } else if (tx.type === "expense" && tx.from_wallet_id === walletId) {
        net -= tx.amount;
      } else if (tx.type === "adjustment") {
        if (tx.to_wallet_id === walletId) net += tx.amount;
        if (tx.from_wallet_id === walletId) net -= tx.amount;
      } else if (tx.type === "transfer") {
        if (tx.to_wallet_id === walletId && tx.from_wallet_id !== walletId) {
          net += tx.amount;
        } else if (
          tx.from_wallet_id === walletId &&
          tx.to_wallet_id !== walletId
        ) {
          net -= tx.amount;
        }
      }
    }
    return Math.round(net * 100) / 100;
  }, [walletTransactions, currentMonthKey, walletId]);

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

  function openQuickTx(prefill: TransactionFormPrefill) {
    setEditingTx(null);
    setTxPrefill(prefill);
    setDefaultDate(getTodayIsoDate());
    setTxModalKey((k) => k + 1);
    setTxModalOpen(true);
  }

  function openAdjustModal() {
    setDefaultDate(getTodayIsoDate());
    setAdjustModalKey((k) => k + 1);
    setAdjustModalOpen(true);
  }

  useHeaderBack({ href: "/billeteras", label: "Billeteras" });
  useHeaderAction({
    label: "Nuevo movimiento",
    onClick: () => openQuickTx({ type: "expense", fromWalletId: walletId }),
  });

  if (!wallet) return null;

  const isUsdOnly = !wallet.hasArsActivity && wallet.hasUsdActivity;
  const displayTotal = isUsdOnly ? wallet.totalUsd : wallet.totalArs;
  const displayFree = isUsdOnly ? wallet.availableUsd : wallet.availableArs;
  const displayReserved = isUsdOnly ? wallet.reservedUsd : wallet.reservedArs;
  const fmtPrimary = (n: number) =>
    isUsdOnly ? formatUsd(n) : formatCurrency(n);

  const ratioDenom = Math.max(0, displayFree) + Math.max(0, displayReserved);
  const freePct =
    ratioDenom > 0
      ? Math.round((Math.max(0, displayFree) / ratioDenom) * 100)
      : 100;
  const reservedPct = ratioDenom > 0 ? Math.max(0, 100 - freePct) : 0;

  const kindLabel = KIND_LABELS.get(wallet.kind) ?? "Billetera";
  const monthLabel = getMonthLabel(currentMonthKey);
  const referenceTna30d =
    wallet.yield_mode === "synced" && wallet.yield_provider
      ? yieldRates[wallet.yield_provider]?.referenceTna30d ?? null
      : null;

  function handleArchiveToggle() {
    if (!wallet) return;
    setActionError(null);
    startTransition(async () => {
      const res = await toggleArchiveWallet(wallet.id, !wallet.archived);
      if (res.error) setActionError(res.error);
    });
  }

  function handleConfirmDeleteWallet() {
    if (!wallet) return;
    setActionError(null);
    startTransition(async () => {
      const res = await deleteWallet(wallet.id);
      if (res.error) {
        setActionError(res.error);
        setDeleteOpen(false);
      } else {
        setDeleteOpen(false);
        router.push("/billeteras");
      }
    });
  }

  function handleConfirmDeleteTx() {
    if (!txToDelete) return;
    const id = txToDelete.id;
    startTransition(async () => {
      await deleteTransaction(id);
      setTxToDelete(null);
    });
  }

  return (
    <div className="space-y-4 sm:space-y-[18px]">
      {/* Identidad + Acciones */}
      <header className="animate-glass-reveal flex flex-wrap items-center justify-between gap-3 px-0.5">
        <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
          <span
            className="inline-flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-[14px] sm:rounded-[15px] text-[#FFFBF7] shadow-[0_2px_8px_rgba(74,62,54,0.10),inset_0_1px_0_rgba(255,255,255,0.28)]"
            style={{ backgroundColor: wallet.color }}
          >
            <WalletIcon kind={wallet.kind} name={wallet.name} className="h-5 w-5" />
          </span>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-[18px] sm:text-[22px] font-bold tracking-[-0.025em] leading-[1.15] text-foreground truncate">
                {wallet.name}
              </h1>
              <span className="hidden sm:inline-flex items-center px-2.5 py-[3px] rounded-full bg-pill text-foreground text-[11px] font-bold">
                {kindLabel}
              </span>
              {yieldSummary && yieldSummary.tna !== null ? (
                <span className="inline-flex items-center gap-1 px-2 py-[2px] sm:px-2.5 sm:py-[3px] rounded-full bg-income-soft text-income font-mono text-[10px] sm:text-[11px] font-bold tabular-nums">
                  <span className="h-1.5 w-1.5 rounded-full bg-income" />
                  {yieldSummary.tna.toFixed(1).replace(".", ",")}% TNA
                </span>
              ) : null}
              {wallet.archived ? (
                <span className="inline-flex items-center px-2.5 py-[3px] rounded-full bg-warning-soft text-warning text-[10px] sm:text-[11px] font-bold">
                  Archivada
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 text-[11px] sm:text-[13px] text-muted truncate">
              <span className="sm:hidden">{kindLabel} · </span>
              {wallet.note
                ? wallet.note
                : `${wallet.reservesBreakdown.length} ${
                    wallet.reservesBreakdown.length === 1
                      ? "reserva alojada"
                      : "reservas alojadas"
                  } · ${monthLabel}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <GlassButton
            tone="glass"
            size="sm"
            onClick={openAdjustModal}
            icon={<SlidersHorizontal className="h-[13px] w-[13px]" strokeWidth={2} />}
            label="Ajustar saldo"
            className="hidden sm:inline-flex"
          />
          <GlassButton
            tone="glass"
            size="sm"
            onClick={() => {
              setEditModalKey((k) => k + 1);
              setEditModalOpen(true);
            }}
            icon={<Pencil className="h-[13px] w-[13px]" strokeWidth={2} />}
            label="Editar"
          />
          <button
            type="button"
            onClick={handleArchiveToggle}
            disabled={isPending}
            aria-label={
              wallet.archived ? "Restaurar billetera" : "Archivar billetera"
            }
            title={
              wallet.archived ? "Restaurar billetera" : "Archivar billetera"
            }
            className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-full border border-glass-border bg-glass-strong text-muted hover:text-foreground hover:bg-surface shadow-[var(--glass-shadow-sm),0_0_0_1px_var(--glass-ring),inset_0_1px_0_var(--glass-inset)] transition-all cursor-pointer disabled:opacity-50"
          >
            {wallet.archived ? (
              <ArchiveRestore className="h-[14px] w-[14px]" />
            ) : (
              <Archive className="h-[14px] w-[14px]" />
            )}
          </button>
          {wallet.transactionsCount === 0 ? (
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              aria-label="Eliminar billetera"
              title="Eliminar billetera"
              className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-full border border-[rgba(138,27,27,0.28)] bg-brand-red text-on-accent shadow-[0_3px_10px_rgba(168,35,35,0.18),inset_0_1px_0_rgba(255,255,255,0.22)] hover:bg-brand-red-hover transition-all cursor-pointer"
            >
              <Trash2 className="h-[14px] w-[14px]" strokeWidth={2.1} />
            </button>
          ) : null}
        </div>
      </header>

      {actionError ? (
        <div
          role="alert"
          className="rounded-[14px] bg-brand-red-soft border border-brand-red/20 px-4 py-2.5 text-xs text-brand-red font-medium"
        >
          {actionError}
        </div>
      ) : null}

      {/* Balance & Distribution KPI Strip (Desktop 4-col + Mobile compact) */}
      <section className="animate-glass-reveal glass-panel rounded-[var(--radius-xl)] p-4 sm:px-5 sm:py-[18px] space-y-3 sm:space-y-3.5">
        {/* Desktop */}
        <div className="hidden sm:grid sm:grid-cols-2 lg:grid-cols-[1.25fr_1fr_1fr_1fr] gap-3">
          <div className="glass-well rounded-[var(--radius-md)] px-4 py-3.5">
            <div className="text-[10px] font-bold uppercase tracking-[0.06em] text-muted">
              Libre para gastar
            </div>
            <div
              className={`mt-1.5 font-mono text-[26px] font-extrabold tracking-[-0.03em] tabular-nums leading-tight ${
                displayFree < 0 ? "text-brand-red" : "text-foreground"
              }`}
            >
              {fmtPrimary(displayFree)}
            </div>
            {!isUsdOnly && wallet.hasUsdActivity ? (
              <div className="mt-0.5 font-mono text-[12px] font-semibold text-income tabular-nums">
                + {formatUsd(wallet.availableUsd)}
              </div>
            ) : null}
            <div className="mt-1 text-[12px] text-muted tabular-nums">
              {freePct}% del saldo total
            </div>
          </div>

          <div className="glass-well rounded-[var(--radius-md)] px-4 py-3.5">
            <div className="text-[10px] font-bold uppercase tracking-[0.06em] text-muted">
              Saldo total
            </div>
            <div
              className={`mt-1.5 font-mono text-[22px] font-bold tracking-[-0.02em] tabular-nums leading-tight ${
                displayTotal < 0 ? "text-brand-red" : "text-foreground"
              }`}
            >
              {fmtPrimary(displayTotal)}
            </div>
            {!isUsdOnly && wallet.hasUsdActivity ? (
              <div className="mt-0.5 font-mono text-[12px] font-semibold text-income tabular-nums">
                + {formatUsd(wallet.totalUsd)}
              </div>
            ) : null}
            <div className="mt-1 text-[12px] text-muted tabular-nums truncate">
              Inicial: {formatCurrency(wallet.initial_balance_ars)}
              {wallet.initial_balance_usd > 0
                ? ` · ${formatUsd(wallet.initial_balance_usd)}`
                : ""}
            </div>
          </div>

          <div className="glass-well rounded-[var(--radius-md)] px-4 py-3.5">
            <div className="text-[10px] font-bold uppercase tracking-[0.06em] text-muted">
              En reservas
            </div>
            <div className="mt-1.5 font-mono text-[22px] font-bold tracking-[-0.02em] tabular-nums leading-tight text-income">
              {fmtPrimary(displayReserved)}
            </div>
            {!isUsdOnly && wallet.hasUsdActivity ? (
              <div className="mt-0.5 font-mono text-[12px] font-semibold text-income tabular-nums">
                + {formatUsd(wallet.reservedUsd)}
              </div>
            ) : null}
            <div className="mt-1 text-[12px] text-muted tabular-nums">
              En {wallet.reservesBreakdown.length}{" "}
              {wallet.reservesBreakdown.length === 1 ? "bolsillo" : "bolsillos"}{" "}
              ({reservedPct}%)
            </div>
          </div>

          <div className="glass-well rounded-[var(--radius-md)] px-4 py-3.5">
            <div className="text-[10px] font-bold uppercase tracking-[0.06em] text-muted">
              Rendimiento est.
            </div>
            {yieldSummary ? (
              yieldSummary.rateUnavailable ? (
                <>
                  <div className="mt-1.5 font-mono text-[20px] font-bold tracking-[-0.02em] text-warning leading-tight">
                    Sin tasa
                  </div>
                  <div className="mt-1 text-[12px] text-muted truncate">
                    {yieldSummary.providerLabel}
                  </div>
                </>
              ) : (
                <>
                  <div className="mt-1.5 font-mono text-[22px] font-bold tracking-[-0.02em] tabular-nums leading-tight text-income">
                    ~{formatCurrency(yieldSummary.projectedFullMonthArs)}
                  </div>
                  <div className="mt-1 text-[12px] text-income font-semibold truncate tabular-nums">
                    {yieldSummary.tna !== null
                      ? `${yieldSummary.tna.toFixed(1).replace(".", ",")}% TNA`
                      : "TNA"}
                    {referenceTna30d && referenceTna30d > 0 ? (
                      <span className="text-muted font-medium">
                        {" "}
                        · 30d {referenceTna30d.toFixed(1).replace(".", ",")}%
                      </span>
                    ) : null}{" "}
                    · {yieldSummary.providerLabel}
                  </div>
                </>
              )
            ) : (
              <>
                <div className="mt-1.5 font-mono text-[22px] font-bold tracking-[-0.02em] text-muted leading-tight">
                  Sin TNA
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditModalKey((k) => k + 1);
                    setEditModalOpen(true);
                  }}
                  className="mt-1 text-[12px] font-semibold text-income hover:underline cursor-pointer"
                >
                  Activar rendimiento →
                </button>
              </>
            )}
          </div>
        </div>

        {/* Mobile */}
        <div className="sm:hidden space-y-2.5">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[0.06em] text-muted">
              Libre para gastar
            </div>
            <div
              className={`mt-1 font-mono text-[30px] font-extrabold tracking-[-0.03em] tabular-nums leading-tight ${
                displayFree < 0 ? "text-brand-red" : "text-foreground"
              }`}
            >
              {fmtPrimary(displayFree)}
            </div>
            {!isUsdOnly && wallet.hasUsdActivity ? (
              <div className="font-mono text-[12px] font-semibold text-income tabular-nums">
                + {formatUsd(wallet.availableUsd)}
              </div>
            ) : null}
            <div className="mt-1 text-[11px] text-muted tabular-nums">
              Total {fmtPrimary(displayTotal)} · Reservado{" "}
              <strong className="text-income font-semibold">
                {fmtPrimary(displayReserved)}
              </strong>
            </div>
          </div>
        </div>

        {/* Barra de distribución */}
        <div className="flex items-center gap-3">
          <div className="flex-1 h-[7px] sm:h-[8px] rounded-full bg-income-soft overflow-hidden flex">
            <div
              className="h-full bg-foreground transition-all duration-500"
              style={{ width: `${freePct}%` }}
            />
            {reservedPct > 0 ? (
              <div
                className="h-full bg-income transition-all duration-500"
                style={{ width: `${reservedPct}%` }}
              />
            ) : null}
          </div>
          <div className="hidden sm:flex items-center gap-3 text-[11px] text-muted shrink-0 tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-foreground" />
              Libre {freePct}%
            </span>
            <span className="inline-flex items-center gap-1.5 text-income font-semibold">
              <span className="h-1.5 w-1.5 rounded-full bg-income" />
              Reservado {reservedPct}%
            </span>
          </div>
        </div>

        {/* Quick Actions en Mobile (Doop 372EBchCmh) */}
        <div className="sm:hidden grid grid-cols-3 gap-[7px] pt-0.5">
          <button
            type="button"
            onClick={() =>
              openQuickTx({ type: "expense", fromWalletId: walletId })
            }
            className="h-[38px] rounded-full bg-foreground text-background text-[12px] font-semibold cursor-pointer active:scale-[0.97] transition-transform"
          >
            + Movimiento
          </button>
          <button
            type="button"
            onClick={() =>
              openQuickTx({
                type: "transfer",
                fromWalletId: walletId,
                toWalletId: walletId,
                toReserveId: ledger.reserves[0]?.id ?? "",
              })
            }
            className="h-[38px] rounded-full border border-border bg-surface text-foreground text-[12px] font-semibold cursor-pointer active:scale-[0.97] transition-transform"
          >
            Reservar
          </button>
          <button
            type="button"
            onClick={openAdjustModal}
            className="h-[38px] rounded-full border border-border bg-surface text-foreground text-[12px] font-semibold cursor-pointer active:scale-[0.97] transition-transform"
          >
            Ajustar
          </button>
        </div>
      </section>

      {/* Strip compacto móvil para rendimiento pendiente (Doop 372EBchCmh) */}
      {pendingYieldDays.length > 0 ? (
        <div className="lg:hidden glass-panel rounded-[18px] px-3.5 py-3 flex items-center justify-between gap-2.5">
          <div className="min-w-0">
            <div className="text-[12px] font-bold text-foreground">
              Rendimiento {pendingYieldDays[0].daysAgo === 0 ? "hoy" : formatDate(pendingYieldDays[0].yieldDate)} ·{" "}
              <span className="font-mono text-income tabular-nums">
                +{formatCurrency(pendingYieldDays[0].estimatedAmountArs)}
              </span>
            </div>
            <div className="text-[11px] text-muted">
              {pendingYieldDays.length === 1
                ? `Pendiente de confirmar${pendingYieldDays[0].includedDates.length > 1 ? ` · ${pendingYieldDays[0].includedDates.length} días acumulados` : ""}`
                : `${pendingYieldDays.length} días pendientes de confirmar${pendingYieldDays[0].includedDates.length > 1 ? ` · ${pendingYieldDays[0].includedDates.length} días acumulados` : ""}`}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setConfirmingYieldDay(pendingYieldDays[0]);
              setConfirmYieldModalKey((k) => k + 1);
            }}
            className="h-[30px] px-3 rounded-full bg-income text-on-accent text-[11px] font-semibold shrink-0 cursor-pointer hover:opacity-90"
          >
            Confirmar
          </button>
        </div>
      ) : null}

      {/* Cuerpo 2 columnas (Doop hLSAzLP-cZ) */}
      <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-4 sm:gap-[18px] items-start">
        {/* Columna izquierda: Rendimiento diario + Reservas alojadas */}
        <div className="flex flex-col gap-4">
          {/* Card de Rendimientos (ADR 0004) */}
          {yieldSummary ? (
            <section
              aria-label="Rendimientos de la billetera"
              className="glass-panel rounded-[var(--radius-xl)] p-4 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <TrendingUp className="h-4 w-4 text-income shrink-0" />
                  <h2 className="text-[13px] font-bold text-foreground truncate">
                    Rendimiento diario
                  </h2>
                </div>
                {pendingYieldDays.length > 0 ? (
                  <span className="px-2.5 py-[3px] rounded-full bg-warning-soft text-warning text-[11px] font-bold shrink-0">
                    {pendingYieldDays.length}{" "}
                    {pendingYieldDays.length === 1 ? "pendiente" : "pendientes"}
                  </span>
                ) : (
                  <span className="px-2.5 py-[3px] rounded-full bg-income-soft text-income text-[11px] font-bold shrink-0">
                    Al día
                  </span>
                )}
              </div>

              {yieldSummary.rateUnavailable ? (
                <p className="rounded-[13px] bg-warning-soft border border-warning/25 px-3 py-2 text-[11px] text-warning leading-snug">
                  No pudimos obtener la tasa vigente de{" "}
                  {yieldSummary.providerLabel}. Podés cargar una TNA manual
                  desde Configurar.
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="glass-well rounded-[13px] px-3 py-2">
                      <div className="text-[10px] font-semibold uppercase tracking-[0.04em] text-muted">
                        Hoy est.
                      </div>
                      <div className="mt-0.5 font-mono text-[14px] font-bold text-income tabular-nums">
                        +{formatCurrency(yieldSummary.todayEstimatedArs)}
                      </div>
                    </div>
                    <div className="glass-well rounded-[13px] px-3 py-2">
                      <div className="text-[10px] font-semibold uppercase tracking-[0.04em] text-muted">
                        Sin asentar{" "}
                        {yieldSummary.unsettledDaysCount > 0
                          ? `(${yieldSummary.unsettledDaysCount}d)`
                          : ""}
                      </div>
                      <div className="mt-0.5 font-mono text-[14px] font-bold text-income tabular-nums">
                        +{formatCurrency(yieldSummary.unsettledMonthArs)}
                      </div>
                    </div>
                  </div>

                  <p className="text-[11px] text-muted leading-snug">
                    {yieldSummary.recordedThisMonthArs > 0 ? (
                      <>
                        Ya asentaste{" "}
                        <strong className="font-mono text-foreground">
                          {formatCurrency(yieldSummary.recordedThisMonthArs)}
                        </strong>{" "}
                        este mes
                        {yieldSummary.lastRecordedYieldDate
                          ? ` (${formatDate(yieldSummary.lastRecordedYieldDate)})`
                          : ""}
                        .
                      </>
                    ) : (
                      <>
                        Calculado día a día sobre Saldo Total ARS
                        {yieldSummary.capArs
                          ? ` (tope ${formatCurrency(yieldSummary.capArs)})`
                          : ""}
                        .
                      </>
                    )}
                  </p>

                  {pendingYieldDays.length > 0 ? (
                    <div className="space-y-2">
                      {visiblePendingYieldDays.map((item) => (
                        <div
                          key={`wallet-pending-yield-${item.yieldDate}`}
                          className="glass-well rounded-[14px] p-2.5 flex flex-col gap-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[12px] font-bold text-foreground">
                                {item.daysAgo === 0
                                  ? `Hoy, ${formatDate(item.yieldDate)}`
                                  : item.daysAgo === 1
                                    ? `Ayer, ${formatDate(item.yieldDate)}`
                                    : formatDate(item.yieldDate)}
                              </div>
                              <div className="text-[11px] text-muted truncate tabular-nums">
                                Base {formatCurrency(item.baseBalanceArs)} ·{" "}
                                {item.tna.toFixed(1).replace(".", ",")}% TNA
                                {item.includedDates.length > 1
                                  ? ` · ${item.includedDates.length} días acumulados`
                                  : ""}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-mono text-[13px] font-bold text-income tabular-nums">
                                +{formatCurrency(item.estimatedAmountArs)}
                              </div>
                              <div className="text-[10px] text-muted">
                                Estimado
                              </div>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSkippingYieldDay(item)}
                              disabled={isPending}
                              className="h-8 rounded-full border border-border bg-surface text-muted hover:text-foreground text-[11.5px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50 transition-colors"
                            >
                              <SkipForward className="h-3 w-3" />
                              <span>Omitir</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmingYieldDay(item);
                                setConfirmYieldModalKey((k) => k + 1);
                              }}
                              disabled={isPending}
                              className="h-8 rounded-full bg-income text-on-accent text-[11.5px] font-semibold inline-flex items-center justify-center gap-1 hover:opacity-90 cursor-pointer disabled:opacity-50 transition-opacity"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              <span>Confirmar</span>
                            </button>
                          </div>
                        </div>
                      ))}

                      {pendingYieldDays.length > 5 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setShowAllPendingYields((prev) => !prev)
                          }
                          className="w-full h-8 rounded-full border border-border bg-glass-subtle text-[11.5px] font-semibold text-muted hover:text-foreground inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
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
                                Ver {pendingYieldDays.length - 5} días más
                              </span>
                            </>
                          )}
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="flex items-center gap-2 pt-0.5">
                    <GlassButton
                      tone="soft-income"
                      size="sm"
                      fullWidth
                      icon={<ArrowDownLeft className="h-3.5 w-3.5" />}
                      label="Registrar rendimiento"
                      onClick={() =>
                        openQuickTx({
                          type: "income",
                          currency: "ARS",
                          toWalletId: walletId,
                          name: `Rendimiento ${monthLabel}`,
                          category: "Rendimientos",
                          amount:
                            yieldSummary.unsettledMonthArs > 0
                              ? yieldSummary.unsettledMonthArs
                              : undefined,
                        })
                      }
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setEditModalKey((k) => k + 1);
                        setEditModalOpen(true);
                      }}
                      className="h-[34px] px-3 rounded-full border border-border bg-glass-subtle text-[11.5px] font-semibold text-muted hover:text-foreground shrink-0 cursor-pointer transition-colors"
                    >
                      TNA
                    </button>
                  </div>
                </>
              )}
            </section>
          ) : !wallet.archived ? (
            <section className="rounded-[var(--radius-xl)] bg-glass-subtle border border-dashed border-border p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-pill text-muted">
                  <TrendingUp className="h-4 w-4" />
                </span>
                <div className="text-[12px] text-muted leading-snug">
                  Activá TNA para estimar rendimientos diarios en{" "}
                  <strong className="text-foreground">{wallet.name}</strong>.
                </div>
              </div>
              <GlassButton
                tone="glass"
                size="sm"
                label="Activar"
                onClick={() => {
                  setEditModalKey((k) => k + 1);
                  setEditModalOpen(true);
                }}
              />
            </section>
          ) : null}

          {/* Reservas alojadas */}
          <section className="glass-panel rounded-[var(--radius-xl)] p-4 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[13px] font-bold text-foreground">
                Reservas alojadas ({wallet.reservesBreakdown.length})
              </h2>
              <span className="font-mono text-[12px] font-bold text-income tabular-nums">
                {fmtPrimary(displayReserved)}
              </span>
            </div>

            {wallet.reservesBreakdown.length === 0 ? (
              <p className="text-[12px] text-muted leading-relaxed">
                No tenés dinero reservado dentro de esta billetera. Usá{" "}
                <strong className="text-foreground">Reservar</strong> para
                apartar un monto como transacción.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {wallet.reservesBreakdown.map((slice) => {
                  const shareDenom = isUsdOnly
                    ? wallet.reservedUsd
                    : wallet.reservedArs;
                  const shareVal = isUsdOnly ? slice.usd : slice.ars;
                  const sharePct =
                    shareDenom > 0
                      ? Math.round((shareVal / shareDenom) * 100)
                      : 0;
                  return (
                    <div
                      key={slice.reserveId}
                      className="glass-well rounded-[14px] px-3 py-2.5 flex items-center justify-between gap-2.5"
                    >
                      <Link
                        href={`/reservas/${slice.reserveId}`}
                        className="flex items-center gap-2.5 min-w-0 flex-1 hover:opacity-80"
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: slice.reserveColor }}
                        />
                        <div className="min-w-0">
                          <div className="text-[13px] font-bold text-foreground truncate">
                            {slice.reserveName}
                          </div>
                          <div className="text-[11px] text-muted tabular-nums">
                            {sharePct}% de lo reservado aquí
                          </div>
                        </div>
                      </Link>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right font-mono tabular-nums">
                          {slice.ars > 0 ? (
                            <div className="text-[13px] font-bold text-foreground">
                              {formatCurrency(slice.ars)}
                            </div>
                          ) : null}
                          {slice.usd > 0 ? (
                            <div className="text-[11px] font-semibold text-income">
                              {formatUsd(slice.usd)}
                            </div>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            openQuickTx({
                              type: "transfer",
                              fromWalletId: walletId,
                              fromReserveId: slice.reserveId,
                              toWalletId: walletId,
                              currency:
                                slice.ars <= 0 && slice.usd > 0 ? "USD" : "ARS",
                            })
                          }
                          className="h-7 px-2.5 rounded-full bg-pill text-[11px] font-semibold text-foreground hover:bg-border transition-colors cursor-pointer"
                        >
                          Liberar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <GlassButton
                tone="glass"
                size="sm"
                label="Reservar"
                onClick={() =>
                  openQuickTx({
                    type: "transfer",
                    fromWalletId: walletId,
                    toWalletId: walletId,
                    toReserveId: ledger.reserves[0]?.id ?? "",
                  })
                }
              />
              <GlassButton
                tone="glass"
                size="sm"
                label="Transferir"
                onClick={() =>
                  openQuickTx({
                    type: "transfer",
                    fromWalletId: walletId,
                    toWalletId:
                      ledger.activeWallets.find((w) => w.id !== walletId)?.id ??
                      walletId,
                  })
                }
              />
            </div>

            <button
              type="button"
              onClick={() =>
                openQuickTx({
                  type: "exchange",
                  fromWalletId: walletId,
                  toWalletId: walletId,
                  currency: "ARS",
                })
              }
              className="mt-0.5 h-8 rounded-full border border-border/75 bg-transparent hover:bg-glass-subtle text-[11.5px] font-semibold text-muted hover:text-foreground inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Cambiar moneda (ARS ⇄ USD)</span>
            </button>
          </section>
        </div>

        {/* Columna derecha: Historial de transacciones */}
        <section className="glass-panel rounded-[var(--radius-xl)] p-4 sm:px-5 sm:py-[18px] flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[14px] sm:text-[15px] font-bold tracking-[-0.015em] text-foreground">
                  Historial de {wallet.name}
                </h2>
                {isHistoryLoading ? (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin text-muted"
                    aria-label="Cargando movimientos"
                  />
                ) : null}
              </div>
              <p className="mt-0.5 text-[11px] sm:text-[12px] text-muted">
                Movimientos reales registrados en esta billetera · {monthLabel}
              </p>
            </div>

            <div className="relative w-full sm:w-auto">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-[13px] w-[13px] text-muted" />
              <input
                type="text"
                value={txSearch}
                onChange={(e) => setTxSearch(e.target.value)}
                placeholder="Buscar movimiento..."
                aria-label="Buscar movimiento"
                className="h-[34px] w-full sm:w-[190px] pl-8 pr-3 rounded-full border border-border bg-surface text-[12px] text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-brand-red/35"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar -my-2 py-2 -mx-2 px-2">
              <FilterPill
                active={historyFilter === "all"}
                label="Todos"
                count={walletTransactions.length}
                onClick={() => {
                  setHistoryFilter("all");
                  setPageKey({
                    filter: "all",
                    search: normalizedSearch,
                    page: 1,
                  });
                }}
              />
              <FilterPill
                active={historyFilter === "income"}
                label="Ingresos"
                onClick={() => {
                  setHistoryFilter("income");
                  setPageKey({
                    filter: "income",
                    search: normalizedSearch,
                    page: 1,
                  });
                }}
              />
              <FilterPill
                active={historyFilter === "expense"}
                label="Gastos"
                onClick={() => {
                  setHistoryFilter("expense");
                  setPageKey({
                    filter: "expense",
                    search: normalizedSearch,
                    page: 1,
                  });
                }}
              />
              <FilterPill
                active={historyFilter === "reserve"}
                label="Reservas"
                onClick={() => {
                  setHistoryFilter("reserve");
                  setPageKey({
                    filter: "reserve",
                    search: normalizedSearch,
                    page: 1,
                  });
                }}
              />
              <FilterPill
                active={historyFilter === "exchange"}
                label="Cambios"
                onClick={() => {
                  setHistoryFilter("exchange");
                  setPageKey({
                    filter: "exchange",
                    search: normalizedSearch,
                    page: 1,
                  });
                }}
              />
            </div>

            <span className="font-mono text-[11px] text-muted tabular-nums shrink-0">
              Neto mes:{" "}
              <strong
                className={
                  monthNetArs > 0
                    ? "text-income"
                    : monthNetArs < 0
                      ? "text-brand-red"
                      : "text-foreground"
                }
              >
                {monthNetArs > 0 ? "+" : monthNetArs < 0 ? "−" : ""}
                {formatCurrency(Math.abs(monthNetArs))}
              </strong>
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
              className={`glass-well rounded-[16px] p-6 text-center text-[12px] text-muted transition-opacity ${
                isHistoryLoading ? "opacity-60 pointer-events-none" : ""
              }`}
            >
              {walletTransactions.length === 0
                ? "Sin transacciones registradas todavía en esta billetera."
                : "No hay movimientos que coincidan con el filtro actual."}
            </div>
          ) : (
            <div
              className={`space-y-3.5 transition-opacity ${
                isHistoryLoading ? "opacity-60 pointer-events-none" : ""
              }`}
            >
              {monthGroups.map((group) => (
                <div
                  key={group.key}
                  className="rounded-[18px] bg-glass-subtle border border-border/80 overflow-hidden"
                >
                  <div className="px-4 py-2 border-b border-border/70 flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.04em] text-muted">
                    <span>{group.label}</span>
                    <span className="font-mono tabular-nums">
                      {group.items.length} mov.
                    </span>
                  </div>
                  <div className="divide-y divide-border/65">
                    {group.items.map((tx) => (
                      <TransactionRow
                        key={tx.id}
                        transaction={tx}
                        walletsById={ledger.walletsById}
                        reservesById={ledger.reservesById}
                        perspectiveWalletId={walletId}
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
              <PaginationBar
                page={historyPage}
                totalItems={displayedPage.totalCount}
                pageSize={displayedPage.pageSize || HISTORY_PAGE_SIZE}
                onPageChange={(nextPage) =>
                  setPageKey({
                    filter: historyFilter,
                    search: normalizedSearch,
                    page: nextPage,
                  })
                }
                itemLabel="movimientos"
              />
            </div>
          )}
        </section>
      </div>

      {/* Modales */}
      <TransactionDetailModal
        transaction={selectedTx}
        walletsById={ledger.walletsById}
        reservesById={ledger.reservesById}
        origin={selectedTx ? originsByTxId[selectedTx.id] ?? null : null}
        perspectiveWalletId={walletId}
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

      <WalletFormModal
        key={`edit-${editModalKey}`}
        open={editModalOpen}
        editingWallet={wallet}
        yieldRates={yieldRates}
        onClose={() => setEditModalOpen(false)}
      />

      <AdjustBalanceModal
        key={`adjust-${adjustModalKey}`}
        open={adjustModalOpen}
        wallet={wallet}
        defaultDate={defaultDate}
        onClose={() => setAdjustModalOpen(false)}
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
            ? `Se omitirá el rendimiento estimado de "${skippingYieldDay.walletName}" del ${formatDate(skippingYieldDay.yieldDate)}${skippingYieldDay.includedDates.length > 1 ? ` (${skippingYieldDay.includedDates.length} días acumulados)` : ""} (${formatCurrency(skippingYieldDay.estimatedAmountArs)}) sin crear ningún ingreso.`
            : ""
        }
        confirmLabel="Omitir día"
        variant="warning"
        loading={isPending}
        onConfirm={() => {
          if (!skippingYieldDay) return;
          setActionError(null);
          startTransition(async () => {
            const res = await skipWalletYieldDay({
              walletId: skippingYieldDay.walletId,
              yieldDate: skippingYieldDay.yieldDate,
              estimatedAmount: skippingYieldDay.estimatedAmountArs,
              tnaApplied: skippingYieldDay.tna,
              includedDates: skippingYieldDay.includedDates,
            });
            if (res.error) setActionError(res.error);
            setSkippingYieldDay(null);
          });
        }}
        onCancel={() => setSkippingYieldDay(null)}
      />

      <ConfirmDialog
        open={Boolean(txToDelete)}
        title="Eliminar transacción"
        description="Se eliminará esta transacción y se recalcularán los saldos."
        confirmLabel="Eliminar"
        loading={isPending}
        onCancel={() => setTxToDelete(null)}
        onConfirm={handleConfirmDeleteTx}
      />

      <ConfirmDialog
        open={deleteOpen}
        title={`Eliminar billetera "${wallet.name}"`}
        description="Esta billetera no tiene transacciones y se eliminará permanentemente."
        confirmLabel="Eliminar billetera"
        loading={isPending}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={handleConfirmDeleteWallet}
      />
    </div>
  );
}
