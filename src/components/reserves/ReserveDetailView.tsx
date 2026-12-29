"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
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
import { ReserveFormModal } from "@/components/reserves/ReserveFormModal";
import { TransactionDetailModal } from "@/components/transactions/TransactionDetailModal";
import {
  TransactionFormModal,
  type TransactionFormPrefill,
} from "@/components/transactions/TransactionFormModal";
import { TransactionRow } from "@/components/transactions/TransactionRow";
import type { DolarBlueQuote } from "@/lib/dolar";
import { formatCurrency, formatUsd, getTodayIsoDate } from "@/lib/format";
import {
  computeUsdRateStatsFromTransactions,
  groupTransactionsByMonth,
  summarizeTransactionsByCategory,
} from "@/lib/transactions";
import type { TransactionOrigin } from "@/lib/transaction-origins";
import {
  computeLedgerState,
  type Reserve,
  type Transaction,
  type Wallet,
} from "@/lib/wallets";

interface ReserveDetailViewProps {
  reserveId: string;
  wallets: Wallet[];
  reserves: Reserve[];
  transactions: Transaction[];
  originsByTxId: Record<string, TransactionOrigin>;
  currentMonthKey: string;
  todayIso: string;
  dolarBlue: DolarBlueQuote | null;
}

export function ReserveDetailView({
  reserveId,
  wallets,
  reserves,
  transactions,
  originsByTxId,
  currentMonthKey,
  todayIso,
  dolarBlue,
}: ReserveDetailViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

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

  const ledger = useMemo(
    () => computeLedgerState(wallets, reserves, transactions, currentMonthKey),
    [wallets, reserves, transactions, currentMonthKey]
  );

  const reserve = ledger.reservesById.get(reserveId);

  const reserveTransactions = useMemo(
    () =>
      transactions.filter(
        (tx) => tx.from_reserve_id === reserveId || tx.to_reserve_id === reserveId
      ),
    [transactions, reserveId]
  );

  const monthGroups = useMemo(
    () => groupTransactionsByMonth(reserveTransactions),
    [reserveTransactions]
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

  const defaultWalletId =
    reserve?.default_wallet_id ??
    reserve?.positions[0]?.walletId ??
    ledger.activeWallets[0]?.id ??
    "";

  function openQuickTx(prefill: TransactionFormPrefill) {
    setEditingTx(null);
    setTxPrefill(prefill);
    setDefaultDate(getTodayIsoDate());
    setTxModalKey((k) => k + 1);
    setTxModalOpen(true);
  }

  useHeaderBack({ href: "/reservas", label: "Reservas" });
  useHeaderAction({
    label: "Apartar dinero",
    onClick: () =>
      openQuickTx({
        type: "transfer",
        fromWalletId: defaultWalletId,
        toWalletId: defaultWalletId,
        toReserveId: reserveId,
        currency: reserve?.monthly_currency ?? "ARS",
        amount: reserve?.monthly_amount ?? null,
      }),
  });

  if (!reserve) return null;

  const equivArs =
    dolarBlue && dolarBlue.compra > 0 && reserve.totalUsd > 0
      ? Math.round(reserve.totalArs + reserve.totalUsd * dolarBlue.compra)
      : null;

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

  const firstFundedPosition = reserve.positions[0] ?? null;

  return (
    <div className="space-y-5">
      {/* Encabezado */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <span
              className="h-3.5 w-3.5 rounded-full shrink-0"
              style={{ backgroundColor: reserve.color }}
            />
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground truncate">
              {reserve.name}
            </h1>
          </div>
          {reserve.note ? (
            <p className="mt-1 text-sm text-muted">{reserve.note}</p>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setEditModalKey((k) => k + 1);
              setEditModalOpen(true);
            }}
            className="h-9 px-3 rounded-xl bg-pill text-xs font-semibold text-foreground inline-flex items-center gap-1.5 hover:bg-border transition-colors cursor-pointer"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>Editar</span>
          </button>
          <button
            type="button"
            onClick={() => setDeleteReserveOpen(true)}
            aria-label="Eliminar reserva"
            className="h-9 w-9 rounded-xl bg-pill text-muted hover:bg-brand-red-soft hover:text-brand-red inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Card principal de saldo + progreso */}
      <section className="rounded-2xl bg-surface border border-border overflow-hidden">
        <div
          className="h-1.5 w-full"
          style={{ backgroundColor: reserve.color }}
        />

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted">
                Total en ARS
              </p>
              <p className="mt-1 text-2xl sm:text-3xl font-bold tabular-nums text-foreground">
                {formatCurrency(reserve.totalArs)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted">
                Total en USD
              </p>
              <p className="mt-1 text-2xl sm:text-3xl font-bold tabular-nums text-income">
                {formatUsd(reserve.totalUsd)}
              </p>
              {equivArs !== null ? (
                <p className="text-[11px] text-muted tabular-nums mt-0.5">
                  Total ≈ {formatCurrency(equivArs)} al Blue
                </p>
              ) : null}
            </div>
          </div>

          {/* Meta / Aporte mensual / Límite */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border/70">
            {reserve.goal_amount ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted">Meta</span>
                  <span className="font-semibold text-foreground tabular-nums">
                    {reserve.goal_currency === "USD"
                      ? `${formatUsd(reserve.totalUsd)} / ${formatUsd(reserve.goal_amount)}`
                      : `${formatCurrency(reserve.totalArs)} / ${formatCurrency(reserve.goal_amount)}`}{" "}
                    ({Math.round(reserve.goalProgress ?? 0)}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-pill overflow-hidden">
                  <div
                    className="h-full rounded-full"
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
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted">Aporte este mes</span>
                  <span className="font-semibold text-foreground tabular-nums">
                    {reserve.monthly_currency === "USD"
                      ? `${formatUsd(reserve.contributedThisMonthUsd)} / ${formatUsd(reserve.monthly_amount)}`
                      : `${formatCurrency(reserve.contributedThisMonthArs)} / ${formatCurrency(reserve.monthly_amount)}`}{" "}
                    ({Math.round(reserve.monthlyProgress ?? 0)}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-pill overflow-hidden">
                  <div
                    className="h-full rounded-full bg-income"
                    style={{
                      width: `${Math.min(100, reserve.monthlyProgress ?? 0)}%`,
                    }}
                  />
                </div>
              </div>
            ) : null}
          </div>

          {reserve.spending_limit ? (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-center justify-between gap-2 ${
                reserve.limitStatus === "exceeded"
                  ? "bg-brand-red-soft border-brand-red/25 text-brand-red"
                  : reserve.limitStatus === "warning"
                    ? "bg-warning-soft border-warning/25 text-warning"
                    : "bg-background border-border text-muted"
              }`}
            >
              <span className="flex items-center gap-2">
                {reserve.limitStatus === "exceeded" ||
                reserve.limitStatus === "warning" ? (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                ) : null}
                <span>
                  Límite {reserve.spending_limit_period === "monthly" ? "mensual" : "total"} de gasto
                </span>
              </span>
              <span className="font-semibold tabular-nums">
                {formatCurrency(reserve.limitSpentArs)} / {formatCurrency(reserve.spending_limit)} (
                {Math.round(reserve.limitProgress ?? 0)}%)
              </span>
            </div>
          ) : null}

          {/* Acciones rápidas */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
            <button
              type="button"
              onClick={() =>
                openQuickTx({
                  type: "transfer",
                  fromWalletId: defaultWalletId,
                  toWalletId: defaultWalletId,
                  toReserveId: reserveId,
                  currency: reserve.monthly_currency,
                  amount: reserve.monthly_amount,
                })
              }
              className="h-10 px-3 rounded-xl bg-foreground text-background text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-ink-soft transition-colors cursor-pointer"
            >
              <ArrowDownLeft className="h-3.5 w-3.5 text-income" />
              <span>Reservar</span>
            </button>

            <button
              type="button"
              onClick={() =>
                openQuickTx({
                  type: "transfer",
                  fromWalletId: firstFundedPosition?.walletId ?? defaultWalletId,
                  fromReserveId: reserveId,
                  toWalletId: firstFundedPosition?.walletId ?? defaultWalletId,
                  currency:
                    firstFundedPosition && firstFundedPosition.ars <= 0 && firstFundedPosition.usd > 0
                      ? "USD"
                      : "ARS",
                })
              }
              disabled={reserve.positions.length === 0}
              className="h-10 px-3 rounded-xl bg-pill text-foreground text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-border transition-colors disabled:opacity-50 cursor-pointer"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span>Liberar</span>
            </button>

            <button
              type="button"
              onClick={() =>
                openQuickTx({
                  type: "exchange",
                  fromWalletId: firstFundedPosition?.walletId ?? defaultWalletId,
                  fromReserveId: firstFundedPosition && firstFundedPosition.ars > 0 ? reserveId : "",
                  toWalletId: firstFundedPosition?.walletId ?? defaultWalletId,
                  toReserveId: reserveId,
                  currency: "ARS",
                })
              }
              className="h-10 px-3 rounded-xl bg-pill text-foreground text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-border transition-colors cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5 text-warning" />
              <span>Cambiar USD</span>
            </button>

            <button
              type="button"
              onClick={() =>
                openQuickTx({
                  type: "expense",
                  fromWalletId: firstFundedPosition?.walletId ?? defaultWalletId,
                  fromReserveId: reserveId,
                  currency:
                    firstFundedPosition && firstFundedPosition.ars <= 0 && firstFundedPosition.usd > 0
                      ? "USD"
                      : "ARS",
                })
              }
              className="h-10 px-3 rounded-xl bg-brand-red-soft text-brand-red text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
            >
              <ArrowUpRight className="h-3.5 w-3.5" />
              <span>Gastar</span>
            </button>
          </div>
        </div>
      </section>

      {/* Dónde está guardada esta plata (desglose por Billetera) */}
      <section className="rounded-2xl bg-surface border border-border p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-foreground">
            Dónde está guardada esta reserva
          </h2>
          <span className="text-xs text-muted">
            {reserve.positions.length}{" "}
            {reserve.positions.length === 1 ? "billetera" : "billeteras"}
          </span>
        </div>

        {reserve.positions.length === 0 ? (
          <p className="text-xs text-muted">
            Todavía no apartaste plata en esta reserva. Tocá{" "}
            <strong className="text-foreground">Reservar</strong> para mover fondos
            desde una billetera como transacción.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {reserve.positions.map((pos) => (
              <Link
                key={pos.walletId}
                href={`/billeteras/${pos.walletId}`}
                className="flex items-center justify-between gap-3 rounded-xl bg-background border border-border px-3.5 py-3 hover:border-foreground/30 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-pill text-foreground">
                    <WalletIcon kind={pos.walletKind} className="h-4 w-4" />
                  </span>
                  <span className="text-sm font-medium text-foreground truncate">
                    {pos.walletName}
                  </span>
                </div>
                <div className="text-right tabular-nums shrink-0">
                  {pos.ars > 0 ? (
                    <p className="text-sm font-bold text-foreground">
                      {formatCurrency(pos.ars)}
                    </p>
                  ) : null}
                  {pos.usd > 0 ? (
                    <p className="text-xs font-semibold text-income">
                      {formatUsd(pos.usd)}
                    </p>
                  ) : null}
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Gráfico de cotización USD si hay compras/cambios con cotización */}
      {usdRateStats ? (
        <section className="rounded-2xl bg-surface border border-border p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-foreground">
              Evolución de cotización USD
            </h2>
            <span className="text-xs text-muted tabular-nums">
              Promedio ponderado:{" "}
              <strong className="text-foreground">
                {formatCurrency(Math.round(usdRateStats.weightedAverage))}
              </strong>
            </span>
          </div>
          <UsdRateChart points={usdRateStats.points} color={reserve.color} />
        </section>
      ) : null}

      {/* Historial de transacciones */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground">
          Historial de la reserva ({reserveTransactions.length})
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
                      perspectiveReserveId={reserveId}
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
        perspectiveReserveId={reserveId}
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
          reserve.totalArs > 0 || reserve.totalUsd > 0
            ? "Los fondos apartados en esta reserva volverán automáticamente al Saldo Disponible de las billeteras donde están guardados. No se perderá dinero."
            : "Esta acción eliminará la reserva permanentemente."
        }
        confirmLabel="Eliminar reserva"
        loading={isPending}
        onCancel={() => setDeleteReserveOpen(false)}
        onConfirm={handleConfirmDeleteReserve}
      />
    </div>
  );
}
