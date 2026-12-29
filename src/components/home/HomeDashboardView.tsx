"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronRight,
  Layers,
  Plus,
  RefreshCw,
  Upload,
  Wallet as WalletLucide,
} from "lucide-react";
import { deleteTransaction } from "@/app/transacciones/actions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useHeaderAction } from "@/components/HeaderActionContext";
import { HorizontalCardCarousel } from "@/components/HorizontalCardCarousel";
import { WalletIcon } from "@/components/WalletIcon";
import {
  TransactionFormModal,
  type TransactionFormPrefill,
} from "@/components/transactions/TransactionFormModal";
import { TransactionRow } from "@/components/transactions/TransactionRow";
import { WalletFormModal } from "@/components/wallets/WalletFormModal";
import { formatCurrency, formatUsd, getTodayIsoDate } from "@/lib/format";
import {
  summarizeInstallments,
  type Installment,
  type InstallmentPayment,
} from "@/lib/installments";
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
} from "@/lib/wallets";

type TxFilterTab = "all" | "expense" | "income" | "transfer" | "exchange";
type PeriodScope = "month" | "all";

interface HomeDashboardViewProps {
  wallets: Wallet[];
  reserves: Reserve[];
  transactions: Transaction[];
  installments: Installment[];
  installmentPayments: InstallmentPayment[];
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
  const [txToDelete, setTxToDelete] = useState<Transaction | null>(null);

  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [walletModalKey, setWalletModalKey] = useState(0);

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
      </section>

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

      <TransactionFormModal
        key={txModalKey}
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
        key={walletModalKey}
        open={walletModalOpen}
        onClose={() => setWalletModalOpen(false)}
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
