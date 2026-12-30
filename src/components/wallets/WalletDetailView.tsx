"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Pencil,
  RefreshCw,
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
import { AdjustBalanceModal } from "@/components/wallets/AdjustBalanceModal";
import { ConfirmWalletYieldModal } from "@/components/wallets/ConfirmWalletYieldModal";
import { WalletFormModal } from "@/components/wallets/WalletFormModal";
import { formatCurrency, formatDate, formatUsd, getTodayIsoDate } from "@/lib/format";
import {
  getMonthLabel,
  groupTransactionsByMonth,
  summarizeTransactionsByCategory,
} from "@/lib/transactions";
import type { TransactionOrigin } from "@/lib/transaction-origins";
import {
  computeLedgerState,
  type Reserve,
  type Transaction,
  type Wallet,
  type WalletYieldDay,
} from "@/lib/wallets";
import {
  collectPendingWalletYieldDays,
  computeWalletMonthlyYield,
  type PendingWalletYieldDay,
  type YieldProviderRate,
} from "@/lib/yields";

interface WalletDetailViewProps {
  walletId: string;
  wallets: Wallet[];
  reserves: Reserve[];
  transactions: Transaction[];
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
  originsByTxId,
  yieldRates,
  walletYieldDays,
  currentMonthKey,
  todayIso,
}: WalletDetailViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [actionError, setActionError] = useState<string | null>(null);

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
            walletYieldDays
          )
        : null,
    [wallet, transactions, yieldRates, todayIso, walletYieldDays]
  );

  const pendingYieldDays = useMemo(
    () =>
      wallet
        ? collectPendingWalletYieldDays(
            [wallet],
            transactions,
            walletYieldDays,
            yieldRates,
            todayIso
          )
        : [],
    [wallet, transactions, walletYieldDays, yieldRates, todayIso]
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

  const monthGroups = useMemo(
    () => groupTransactionsByMonth(walletTransactions),
    [walletTransactions]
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

  function openQuickTx(prefill: TransactionFormPrefill) {
    setEditingTx(null);
    setTxPrefill(prefill);
    setDefaultDate(getTodayIsoDate());
    setTxModalKey((k) => k + 1);
    setTxModalOpen(true);
  }

  useHeaderBack({ href: "/", label: "Inicio" });
  useHeaderAction({
    label: "Nueva transacción",
    onClick: () => openQuickTx({ type: "expense", fromWalletId: walletId }),
  });

  if (!wallet) return null;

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
        router.push("/");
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
    <div className="space-y-5">
      {/* Encabezado */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white"
            style={{ backgroundColor: wallet.color }}
          >
            <WalletIcon kind={wallet.kind} className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground truncate">
                {wallet.name}
              </h1>
              {wallet.archived ? (
                <span className="px-2 py-0.5 rounded-full bg-pill text-[11px] font-semibold text-muted">
                  Archivada
                </span>
              ) : null}
            </div>
            {wallet.note ? (
              <p className="text-sm text-muted truncate">{wallet.note}</p>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setDefaultDate(getTodayIsoDate());
              setAdjustModalKey((k) => k + 1);
              setAdjustModalOpen(true);
            }}
            className="h-9 px-3 rounded-xl bg-pill text-xs font-semibold text-foreground inline-flex items-center gap-1.5 hover:bg-border transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Ajustar saldo</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEditModalKey((k) => k + 1);
              setEditModalOpen(true);
            }}
            aria-label="Editar billetera"
            className="h-9 w-9 rounded-xl bg-pill text-foreground hover:bg-border inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleArchiveToggle}
            disabled={isPending}
            aria-label={wallet.archived ? "Restaurar billetera" : "Archivar billetera"}
            title={wallet.archived ? "Restaurar billetera" : "Archivar billetera"}
            className="h-9 w-9 rounded-xl bg-pill text-muted hover:bg-border hover:text-foreground inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            {wallet.archived ? (
              <ArchiveRestore className="h-4 w-4" />
            ) : (
              <Archive className="h-4 w-4" />
            )}
          </button>
          {wallet.transactionsCount === 0 ? (
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              aria-label="Eliminar billetera"
              className="h-9 w-9 rounded-xl bg-pill text-muted hover:bg-brand-red-soft hover:text-brand-red inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </div>

      {actionError ? (
        <div className="rounded-xl bg-brand-red-soft border border-brand-red/20 px-4 py-2.5 text-xs text-brand-red">
          {actionError}
        </div>
      ) : null}

      {/* Card principal de saldos: Total = Disponible + Reservado */}
      <section className="rounded-2xl bg-surface border border-border overflow-hidden">
        <div className="grid grid-cols-2 sm:grid-cols-3">
          <div className="col-span-2 sm:col-span-1 p-4 sm:p-5 border-b sm:border-b-0 sm:border-r border-border/80 min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted">
              Saldo total
            </p>
            <p
              className={`mt-1.5 text-2xl md:text-3xl font-bold tabular-nums leading-tight ${
                wallet.totalArs < 0 ? "text-brand-red" : "text-foreground"
              }`}
            >
              {formatCurrency(wallet.totalArs)}
            </p>
            {wallet.hasUsdActivity ? (
              <p className="mt-0.5 text-sm font-semibold text-income tabular-nums">
                + {formatUsd(wallet.totalUsd)}
              </p>
            ) : null}
            <p className="mt-1 text-[11px] text-muted tabular-nums">
              Inicial: {formatCurrency(wallet.initial_balance_ars)}
              {wallet.initial_balance_usd > 0
                ? ` · ${formatUsd(wallet.initial_balance_usd)}`
                : ""}
            </p>
          </div>

          <div className="p-3.5 sm:p-5 border-r border-border/80 min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted">
              Disponible
            </p>
            <p className="mt-1.5 text-lg sm:text-2xl md:text-3xl font-bold tabular-nums leading-tight text-foreground">
              {formatCurrency(wallet.availableArs)}
            </p>
            {wallet.hasUsdActivity ? (
              <p className="mt-0.5 text-xs sm:text-sm font-semibold text-income tabular-nums">
                + {formatUsd(wallet.availableUsd)}
              </p>
            ) : null}
            <p className="mt-1 text-[11px] text-muted">
              Libre para gastar
            </p>
          </div>

          <div className="p-3.5 sm:p-5 min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted">
              Reservado
            </p>
            <p className="mt-1.5 text-lg sm:text-2xl md:text-3xl font-bold tabular-nums leading-tight text-income">
              {formatCurrency(wallet.reservedArs)}
            </p>
            {wallet.hasUsdActivity ? (
              <p className="mt-0.5 text-xs sm:text-sm font-semibold text-income tabular-nums">
                + {formatUsd(wallet.reservedUsd)}
              </p>
            ) : null}
            <p className="mt-1 text-[11px] text-muted">
              En {wallet.reservesBreakdown.length}{" "}
              {wallet.reservesBreakdown.length === 1 ? "reserva" : "reservas"}
            </p>
          </div>
        </div>

        {/* Acciones rápidas */}
        <div className="p-4 border-t border-border/80 bg-background/40 grid grid-cols-2 sm:grid-cols-4 gap-2">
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
            className="h-10 px-3 rounded-xl bg-foreground text-background text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-ink-soft transition-colors cursor-pointer"
          >
            <ArrowLeftRight className="h-3.5 w-3.5 text-income" />
            <span>Reservar</span>
          </button>

          <button
            type="button"
            onClick={() =>
              openQuickTx({
                type: "transfer",
                fromWalletId: walletId,
                toWalletId:
                  ledger.activeWallets.find((w) => w.id !== walletId)?.id ?? walletId,
              })
            }
            className="h-10 px-3 rounded-xl bg-pill text-foreground text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-border transition-colors cursor-pointer"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            <span>Transferir</span>
          </button>

          <button
            type="button"
            onClick={() =>
              openQuickTx({
                type: "income",
                toWalletId: walletId,
              })
            }
            className="h-10 px-3 rounded-xl bg-income-soft text-income text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
          >
            <ArrowDownLeft className="h-3.5 w-3.5" />
            <span>Ingreso</span>
          </button>

          <button
            type="button"
            onClick={() =>
              openQuickTx({
                type: "expense",
                fromWalletId: walletId,
              })
            }
            className="h-10 px-3 rounded-xl bg-brand-red-soft text-brand-red text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
          >
            <ArrowUpRight className="h-3.5 w-3.5" />
            <span>Gasto</span>
          </button>
        </div>
      </section>

      {/* Bloque de Rendimientos (TNA sincronizada o manual) */}
      {yieldSummary ? (
        <section
          aria-label="Rendimientos de la billetera"
          className="rounded-2xl bg-surface border border-border p-4 sm:p-5 space-y-3.5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                  <TrendingUp className="h-4 w-4 text-income shrink-0" />
                  <span>Rendimientos</span>
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-income-soft text-income text-[11px] font-semibold tabular-nums">
                  {yieldSummary.tna !== null
                    ? `${yieldSummary.tna.toFixed(2)}% TNA`
                    : "Tasa no disponible"}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-pill text-muted text-[11px] font-medium">
                  {yieldSummary.providerLabel}
                </span>
              </div>
              <p className="text-[11px] text-muted mt-1">
                Calculado día a día sobre el Saldo Total en ARS
                {yieldSummary.capArs
                  ? ` (tope ${formatCurrency(yieldSummary.capArs)})`
                  : ""}
                {yieldSummary.updatedAt
                  ? ` · Actualizado ${formatDate(yieldSummary.updatedAt)}`
                  : ""}
                .
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setEditModalKey((k) => k + 1);
                setEditModalOpen(true);
              }}
              className="h-8 px-2.5 rounded-lg border border-border bg-background text-xs font-medium text-muted hover:text-foreground hover:bg-pill transition-colors cursor-pointer shrink-0"
            >
              Configurar
            </button>
          </div>

          {yieldSummary.rateUnavailable ? (
            <p className="rounded-xl bg-warning-soft border border-warning/25 px-3 py-2 text-xs text-warning">
              No pudimos obtener la tasa vigente de {yieldSummary.providerLabel}{" "}
              en este momento. Podés reintentar más tarde o cargar una TNA
              manual desde Configurar.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="rounded-xl bg-background border border-border/80 px-3.5 py-2.5">
                  <p className="text-[11px] text-muted">Estimado hoy</p>
                  <p className="text-base font-bold text-income tabular-nums mt-0.5">
                    +{formatCurrency(yieldSummary.todayEstimatedArs)}
                  </p>
                </div>

                <div className="rounded-xl bg-background border border-border/80 px-3.5 py-2.5">
                  <p className="text-[11px] text-muted">
                    Acumulado sin asentar
                    {yieldSummary.unsettledDaysCount > 0
                      ? ` (${yieldSummary.unsettledDaysCount}d)`
                      : ""}
                  </p>
                  <p className="text-base font-bold text-income tabular-nums mt-0.5">
                    +{formatCurrency(yieldSummary.unsettledMonthArs)}
                  </p>
                </div>

                <div className="rounded-xl bg-background border border-border/80 px-3.5 py-2.5">
                  <p className="text-[11px] text-muted">
                    Proyección {getMonthLabel(currentMonthKey)}
                  </p>
                  <p className="text-base font-bold text-foreground tabular-nums mt-0.5">
                    ~{formatCurrency(yieldSummary.projectedFullMonthArs)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <p className="text-xs text-muted">
                  {yieldSummary.recordedThisMonthArs > 0 ? (
                    <>
                      Ya asentaste{" "}
                      <span className="font-semibold text-foreground tabular-nums">
                        {formatCurrency(yieldSummary.recordedThisMonthArs)}
                      </span>{" "}
                      este mes
                      {yieldSummary.lastRecordedYieldDate
                        ? ` (último: ${formatDate(yieldSummary.lastRecordedYieldDate)})`
                        : ""}
                      .
                    </>
                  ) : (
                    "Solo impacta tus saldos cuando registrás el ingreso real."
                  )}
                </p>

                <button
                  type="button"
                  onClick={() =>
                    openQuickTx({
                      type: "income",
                      currency: "ARS",
                      toWalletId: walletId,
                      name: `Rendimiento ${getMonthLabel(currentMonthKey)}`,
                      category: "Rendimientos",
                      amount:
                        yieldSummary.unsettledMonthArs > 0
                          ? yieldSummary.unsettledMonthArs
                          : undefined,
                    })
                  }
                  className="h-9 px-3.5 rounded-xl bg-income text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer shrink-0"
                >
                  <ArrowDownLeft className="h-3.5 w-3.5" />
                  <span>Registrar rendimiento</span>
                </button>
              </div>

              {pendingYieldDays.length > 0 ? (
                <div className="pt-2 border-t border-border/80 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-foreground">
                      Días pendientes de confirmar ({pendingYieldDays.length})
                    </h3>
                  </div>

                  <div className="space-y-2">
                    {visiblePendingYieldDays.map((item) => (
                      <div
                        key={`wallet-pending-yield-${item.yieldDate}`}
                        className="rounded-xl bg-background border border-border/80 px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-semibold text-foreground">
                              {formatDate(item.yieldDate)}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-income-soft text-income text-[10px] font-semibold">
                              {item.daysAgo === 0
                                ? "Hoy"
                                : item.daysAgo === 1
                                  ? "Ayer"
                                  : `Hace ${item.daysAgo}d`}
                            </span>
                          </div>
                          <p className="text-[11px] text-muted truncate tabular-nums">
                            Saldo base {formatCurrency(item.baseBalanceArs)} ·{" "}
                            {item.tna.toFixed(1)}% TNA
                          </p>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                          <span className="text-xs font-bold text-income tabular-nums">
                            +{formatCurrency(item.estimatedAmountArs)}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSkippingYieldDay(item)}
                              disabled={isPending}
                              title="Omitir este día"
                              className="h-7 px-2 rounded-lg border border-border bg-surface text-[11px] font-medium text-muted hover:text-foreground hover:bg-pill inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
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
                              className="h-7 px-2.5 rounded-lg bg-income text-white text-[11px] font-semibold inline-flex items-center gap-1 hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3 w-3" />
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
                      className="w-full h-8 rounded-lg border border-border bg-background text-xs font-semibold text-muted hover:text-foreground hover:bg-pill inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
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
                            Ver {pendingYieldDays.length - 5} días pendientes
                            más
                          </span>
                        </>
                      )}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </>
          )}
        </section>
      ) : !wallet.archived ? (
        <section className="rounded-2xl bg-surface/60 border border-dashed border-border px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-muted">
            <TrendingUp className="h-4 w-4 text-muted shrink-0" />
            <span>
              ¿Esta billetera genera rendimientos diarios (como Mercado Pago o
              Ualá)?
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditModalKey((k) => k + 1);
              setEditModalOpen(true);
            }}
            className="h-8 px-3 rounded-lg bg-pill text-foreground text-xs font-semibold hover:bg-border transition-colors cursor-pointer shrink-0"
          >
            Activar TNA
          </button>
        </section>
      ) : null}

      {/* Reservas alojadas dentro de esta billetera */}
      <section className="rounded-2xl bg-surface border border-border p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-foreground">
            Reservas en {wallet.name}
          </h2>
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
            className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-foreground cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Cambiar moneda</span>
          </button>
        </div>

        {wallet.reservesBreakdown.length === 0 ? (
          <p className="text-xs text-muted">
            No tenés dinero reservado dentro de esta billetera. Usá{" "}
            <strong className="text-foreground">Reservar</strong> para apartar
            un monto a cualquiera de tus reservas como transacción.
          </p>
        ) : (
          <div className="space-y-2">
            {wallet.reservesBreakdown.map((slice) => (
              <div
                key={slice.reserveId}
                className="flex items-center justify-between gap-3 rounded-xl bg-background border border-border px-3.5 py-2.5"
              >
                <Link
                  href={`/reservas/${slice.reserveId}`}
                  className="flex items-center gap-2.5 min-w-0 hover:opacity-80"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: slice.reserveColor }}
                  />
                  <span className="text-sm font-semibold text-foreground truncate">
                    {slice.reserveName}
                  </span>
                </Link>

                <div className="flex items-center gap-2.5 shrink-0">
                  <div className="text-right tabular-nums">
                    {slice.ars > 0 ? (
                      <p className="text-sm font-bold text-foreground">
                        {formatCurrency(slice.ars)}
                      </p>
                    ) : null}
                    {slice.usd > 0 ? (
                      <p className="text-xs font-semibold text-income">
                        {formatUsd(slice.usd)}
                      </p>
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
                        currency: slice.ars <= 0 && slice.usd > 0 ? "USD" : "ARS",
                      })
                    }
                    className="h-7 px-2.5 rounded-lg bg-pill text-[11px] font-semibold text-foreground hover:bg-border transition-colors cursor-pointer"
                  >
                    Liberar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Historial de transacciones */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground">
          Transacciones en {wallet.name} ({walletTransactions.length})
        </h2>

        {monthGroups.length === 0 ? (
          <div className="rounded-2xl bg-surface border border-border p-6 text-center text-xs text-muted">
            Sin transacciones registradas todavía.
          </div>
        ) : (
          <div className="space-y-4">
            {monthGroups.map((group) => (
              <div
                key={group.key}
                className="rounded-2xl bg-surface border border-border overflow-hidden"
              >
                <div className="px-4 py-2.5 bg-background/50 border-b border-border/80 flex items-center justify-between text-xs font-semibold text-muted">
                  <span>{group.label}</span>
                  <span>{group.items.length} mov.</span>
                </div>
                <div className="divide-y divide-border/70">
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
          </div>
        )}
      </section>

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
            ? `Se omitirá el rendimiento estimado de "${skippingYieldDay.walletName}" del ${formatDate(skippingYieldDay.yieldDate)} (${formatCurrency(skippingYieldDay.estimatedAmountArs)}) sin crear ningún ingreso.`
            : ""
        }
        confirmLabel="Omitir día"
        variant="default"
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
