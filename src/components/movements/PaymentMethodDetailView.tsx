"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  FileText,
  Layers,
  Pencil,
  Plus,
  Tag,
  Trash2,
  Wallet,
} from "lucide-react";
import { deleteInitialBalance } from "@/app/balance-inicial/actions";
import { deleteExpense } from "@/app/gastos/actions";
import { deleteIncome } from "@/app/ingresos/actions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import {
  useHeaderAction,
  useHeaderBack,
} from "@/components/HeaderActionContext";
import { PaymentMethodIcon } from "@/components/PaymentMethodIcon";
import { InitialBalanceModal } from "@/components/movements/InitialBalanceModal";
import {
  MovementFormModal,
  type MovementKind,
} from "@/components/movements/MovementFormModal";
import type { BudgetMovement, BudgetWithBalances } from "@/lib/budgets";
import {
  buildUnifiedMovements,
  groupUnifiedMovementsByMonth,
  type Expense,
  type UnifiedMovement,
} from "@/lib/expenses";
import {
  formatCurrency,
  formatDate,
  formatUsd,
  getTodayIsoDate,
} from "@/lib/format";
import type { Income } from "@/lib/incomes";
import {
  shouldBudgetMovementAffectBalance,
  shouldExpenseAffectBalance,
  type InitialBalance,
} from "@/lib/initial-balances";
import { getPaymentMethodKey } from "@/lib/payment-methods";

export type MethodDetailTab = "all" | "expense" | "income";

interface PaymentMethodDetailViewProps {
  methodName: string;
  isUnspecified: boolean;
  initialTab: MethodDetailTab;
  initialBalance: InitialBalance | null;
  initialBalanceUsd?: InitialBalance | null;
  allInitialBalances: InitialBalance[];
  incomes: Income[];
  expenses: Expense[];
  budgets: BudgetWithBalances[];
  budgetMovements?: BudgetMovement[];
  existingIncomeTags: string[];
  existingExpenseCategories: string[];
  existingPaymentMethods: string[];
}

export function PaymentMethodDetailView({
  methodName,
  isUnspecified,
  initialTab,
  initialBalance,
  initialBalanceUsd = null,
  allInitialBalances,
  incomes,
  expenses,
  budgets,
  budgetMovements = [],
  existingIncomeTags,
  existingExpenseCategories,
  existingPaymentMethods,
}: PaymentMethodDetailViewProps) {
  const [tab, setTab] = useState<MethodDetailTab>(initialTab);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalKey, setModalKey] = useState(0);
  const [modalInitialKind, setModalInitialKind] =
    useState<MovementKind>("expense");
  const [defaultDate, setDefaultDate] = useState("");
  const [editingIncome, setEditingIncome] = useState<Income | null>(null);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  const [initialBalanceModalOpen, setInitialBalanceModalOpen] = useState(false);
  const [initialBalanceModalKey, setInitialBalanceModalKey] = useState(0);
  const [editingInitialBalance, setEditingInitialBalance] =
    useState<InitialBalance | null>(null);
  const [initialBalanceToDelete, setInitialBalanceToDelete] =
    useState<InitialBalance | null>(null);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<UnifiedMovement | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

  const budgetsById = useMemo(() => {
    const map = new Map<string, BudgetWithBalances>();
    for (const b of budgets) map.set(b.id, b);
    return map;
  }, [budgets]);

  const incomesTotal = useMemo(
    () => incomes.reduce((acc, item) => acc + Number(item.amount), 0),
    [incomes]
  );
  const expensesTotal = useMemo(
    () => expenses.reduce((acc, item) => acc + Number(item.amount), 0),
    [expenses]
  );
  const balanceExpensesTotal = useMemo(
    () =>
      expenses.reduce(
        (acc, item) =>
          shouldExpenseAffectBalance(item, initialBalance)
            ? acc + Number(item.amount)
            : acc,
        0
      ),
    [expenses, initialBalance]
  );
  const currentMethodKey = isUnspecified ? null : getPaymentMethodKey(methodName);
  const { reservesNetTotalArs, reservesNetTotalUsd } = useMemo(() => {
    if (!currentMethodKey) {
      return { reservesNetTotalArs: 0, reservesNetTotalUsd: 0 };
    }
    let ars = 0;
    let usd = 0;

    for (const mov of budgetMovements) {
      if (!shouldBudgetMovementAffectBalance(mov)) continue;

      const matchesDest =
        Boolean(mov.payment_method?.trim()) &&
        getPaymentMethodKey(mov.payment_method) === currentMethodKey;
      const matchesSource =
        Boolean(mov.source_payment_method?.trim()) &&
        getPaymentMethodKey(mov.source_payment_method) === currentMethodKey;

      if (matchesDest) {
        if (mov.type === "buy_usd" || mov.type === "withdraw_usd") {
          const amt = Number(mov.amount_usd) || 0;
          if (amt > 0) usd += mov.type === "buy_usd" ? amt : -amt;
        } else if (mov.type === "add_ars" || mov.type === "withdraw_ars") {
          const amt = Number(mov.amount_ars) || 0;
          if (amt > 0) ars += mov.type === "add_ars" ? amt : -amt;
        }
      }

      if (matchesSource && (mov.type === "add_ars" || mov.type === "buy_usd")) {
        const amt = Number(mov.amount_ars) || 0;
        if (amt > 0) ars -= amt;
      }
    }

    return {
      reservesNetTotalArs: ars,
      reservesNetTotalUsd: Math.round(usd * 100) / 100,
    };
  }, [budgetMovements, currentMethodKey]);

  const initialAmount = initialBalance ? Number(initialBalance.amount) : 0;
  const initialAmountUsd = initialBalanceUsd
    ? Number(initialBalanceUsd.amount)
    : 0;
  const currentBalance =
    initialAmount + incomesTotal - balanceExpensesTotal + reservesNetTotalArs;
  const currentBalanceUsd =
    Math.round((initialAmountUsd + reservesNetTotalUsd) * 100) / 100;
  const hasUsdBalance = Boolean(initialBalanceUsd) || reservesNetTotalUsd !== 0;
  const isUsdOnly =
    hasUsdBalance &&
    !initialBalance &&
    incomes.length === 0 &&
    balanceExpensesTotal === 0 &&
    reservesNetTotalArs === 0;

  const unified = useMemo(
    () => buildUnifiedMovements(incomes, expenses),
    [incomes, expenses]
  );

  const filteredMovements = useMemo(() => {
    if (tab === "expense") return unified.filter((m) => m.kind === "expense");
    if (tab === "income") return unified.filter((m) => m.kind === "income");
    return unified;
  }, [unified, tab]);

  const monthGroups = useMemo(
    () => groupUnifiedMovementsByMonth(filteredMovements),
    [filteredMovements]
  );

  function openNewModal(kind?: MovementKind) {
    setEditingIncome(null);
    setEditingExpense(null);
    setModalInitialKind(
      kind ?? (tab === "income" ? "income" : "expense")
    );
    setDefaultDate(getTodayIsoDate());
    setModalKey((k) => k + 1);
    setModalOpen(true);
  }

  function openEditItem(item: UnifiedMovement) {
    if (item.kind === "income") {
      setEditingIncome(item.income);
      setEditingExpense(null);
      setModalInitialKind("income");
      setDefaultDate(item.income.income_date);
    } else {
      setEditingExpense(item.expense);
      setEditingIncome(null);
      setModalInitialKind("expense");
      setDefaultDate(item.expense.expense_date);
    }
    setModalKey((k) => k + 1);
    setModalOpen(true);
  }

  useHeaderBack({
    href: "/",
    label: "Volver a Inicio",
  });

  useHeaderAction({
    label:
      tab === "expense"
        ? `Cargar gasto en ${methodName}`
        : tab === "income"
          ? `Cargar ingreso en ${methodName}`
          : `Registrar movimiento en ${methodName}`,
    onClick: () =>
      openNewModal(
        tab === "expense" ? "expense" : tab === "income" ? "income" : undefined
      ),
  });

  function requestDelete(item: UnifiedMovement) {
    setItemToDelete(item);
    setConfirmOpen(true);
  }

  function confirmDelete() {
    if (!itemToDelete) return;
    const target = itemToDelete;
    startTransition(async () => {
      if (target.kind === "income") {
        await deleteIncome(target.id);
      } else {
        await deleteExpense(target.id);
      }
      setConfirmOpen(false);
    });
  }

  function openInitialBalanceModal(target: InitialBalance | null = null) {
    setEditingInitialBalance(target);
    setInitialBalanceModalKey((k) => k + 1);
    setInitialBalanceModalOpen(true);
  }

  function confirmDeleteInitialBalance() {
    if (!initialBalanceToDelete) return;
    const target = initialBalanceToDelete;
    startTransition(async () => {
      await deleteInitialBalance(target.id);
      setInitialBalanceToDelete(null);
    });
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-pill text-foreground">
              <PaymentMethodIcon
                method={isUnspecified ? null : methodName}
                className="h-4 w-4"
              />
            </span>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground truncate">
              {methodName}
            </h1>
          </div>
        </div>

        {!isUnspecified ? (
          <div className="flex flex-wrap items-center gap-1.5 shrink-0 self-end">
            {initialBalance ? (
              <button
                type="button"
                onClick={() => openInitialBalanceModal(initialBalance)}
                className="h-9 px-3 rounded-xl bg-pill text-foreground text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-border transition-colors cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>
                  {initialBalanceUsd ? "Inicial ARS" : "Editar inicial"}
                </span>
              </button>
            ) : null}
            {initialBalanceUsd ? (
              <button
                type="button"
                onClick={() => openInitialBalanceModal(initialBalanceUsd)}
                className="h-9 px-3 rounded-xl bg-income-soft text-income text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Inicial USD</span>
              </button>
            ) : null}
            {!initialBalance || !initialBalanceUsd ? (
              <button
                type="button"
                onClick={() => openInitialBalanceModal(null)}
                className="h-9 px-3 rounded-xl bg-pill text-foreground text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-border transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
                <span>
                  {initialBalance
                    ? "Agregar USD"
                    : initialBalanceUsd
                      ? "Agregar ARS"
                      : "Balance inicial"}
                </span>
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Card resumen del medio */}
      <section
        aria-label={`Resumen de ${methodName}`}
        className="rounded-2xl bg-surface border border-border overflow-hidden"
      >
        <div className="grid grid-cols-1 min-[360px]:grid-cols-3 divide-y min-[360px]:divide-y-0 min-[360px]:divide-x divide-border/80">
          {/* Saldo actual */}
          <div className="p-3 sm:p-5 min-w-0">
            <div className="flex items-center justify-between gap-1 sm:gap-2">
              <span className="text-[10px] sm:text-xs font-medium uppercase tracking-wide text-muted truncate">
                Balance
              </span>
              <span className="inline-flex h-6 w-6 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-md sm:rounded-lg bg-pill text-foreground">
                <Wallet className="h-3 w-3 sm:h-4 sm:w-4" />
              </span>
            </div>
            <p
              className={`mt-2 text-base sm:text-2xl md:text-3xl font-bold tracking-tight tabular-nums truncate ${
                isUsdOnly
                  ? currentBalanceUsd < 0
                    ? "text-brand-red"
                    : "text-income"
                  : currentBalance < 0
                    ? "text-brand-red"
                    : "text-foreground"
              }`}
            >
              {isUsdOnly
                ? formatUsd(currentBalanceUsd)
                : formatCurrency(currentBalance)}
            </p>
            <p className="mt-1 sm:mt-1.5 text-[10px] sm:text-xs text-muted truncate tabular-nums">
              {!isUsdOnly && hasUsdBalance ? (
                <span className="text-income font-medium">
                  + {formatUsd(currentBalanceUsd)}
                </span>
              ) : (
                "Saldo actual"
              )}
            </p>
          </div>

          {/* Ingresos */}
          <div className="p-3 sm:p-5 min-w-0">
            <div className="flex items-center justify-between gap-1 sm:gap-2">
              <span className="text-[10px] sm:text-xs font-medium uppercase tracking-wide text-muted truncate">
                Ingresos
              </span>
              <span className="inline-flex h-6 w-6 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-md sm:rounded-lg bg-income-soft text-income">
                <ArrowDownLeft className="h-3 w-3 sm:h-4 sm:w-4" />
              </span>
            </div>
            <p className="mt-2 text-base sm:text-2xl md:text-3xl font-bold tracking-tight tabular-nums text-income truncate">
              {formatCurrency(incomesTotal)}
            </p>
            <p className="mt-1 sm:mt-1.5 text-[10px] sm:text-xs text-muted truncate">
              {incomes.length}{" "}
              {incomes.length === 1 ? "ingreso" : "ingresos"}
            </p>
          </div>

          {/* Gastos */}
          <div className="p-3 sm:p-5 min-w-0">
            <div className="flex items-center justify-between gap-1 sm:gap-2">
              <span className="text-[10px] sm:text-xs font-medium uppercase tracking-wide text-muted truncate">
                Gastos
              </span>
              <span className="inline-flex h-6 w-6 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-md sm:rounded-lg bg-brand-red-soft text-brand-red">
                <ArrowUpRight className="h-3 w-3 sm:h-4 sm:w-4" />
              </span>
            </div>
            <p className="mt-2 text-base sm:text-2xl md:text-3xl font-bold tracking-tight tabular-nums text-brand-red truncate">
              {formatCurrency(expensesTotal)}
            </p>
            <p className="mt-1 sm:mt-1.5 text-[10px] sm:text-xs text-muted truncate">
              {expenses.length}{" "}
              {expenses.length === 1 ? "gasto" : "gastos"}
            </p>
          </div>
        </div>
      </section>

      {/* Filtro interno del medio: Todos / Gastos / Ingresos */}
      <div className="flex items-center justify-between gap-3">
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-pill p-1 w-full sm:w-auto sm:min-w-[290px]">
          {(
            [
              { id: "all", label: "Todos" },
              { id: "expense", label: "Gastos" },
              { id: "income", label: "Ingresos" },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`h-9 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? "bg-foreground text-background shadow-xs"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <span className="hidden sm:inline text-xs text-muted shrink-0">
          {filteredMovements.length}{" "}
          {filteredMovements.length === 1 ? "registro" : "registros"}
        </span>
      </div>

      {/* Historial del medio agrupado por mes */}
      <section aria-label={`Movimientos de ${methodName}`} className="space-y-3">
        {filteredMovements.length === 0 ? (
          <div className="rounded-2xl bg-surface border border-border p-8 text-center">
            <h3 className="text-base font-semibold text-foreground">
              {tab === "expense"
                ? `Sin gastos en ${methodName}`
                : tab === "income"
                  ? `Sin ingresos en ${methodName}`
                  : `Sin movimientos en ${methodName}`}
            </h3>
            <p className="mt-1 mx-auto max-w-sm text-sm text-muted">
              {tab === "expense"
                ? "Registrá un gasto con este medio para verlo acá."
                : tab === "income"
                  ? "Registrá un ingreso con este medio para verlo acá."
                  : "Registrá un gasto o un ingreso con este medio para empezar a ver su historial."}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              {tab !== "income" ? (
                <button
                  type="button"
                  onClick={() => openNewModal("expense")}
                  className="h-10 px-4 rounded-xl bg-foreground text-background text-sm font-medium inline-flex items-center gap-1.5 hover:bg-ink-soft transition-colors cursor-pointer"
                >
                  <Plus className="h-4 w-4 text-brand-red" strokeWidth={2.5} />
                  <span>Cargar gasto</span>
                </button>
              ) : null}
              {tab !== "expense" ? (
                <button
                  type="button"
                  onClick={() => openNewModal("income")}
                  className="h-10 px-4 rounded-xl bg-income-soft text-income text-sm font-medium inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
                >
                  <Plus className="h-4 w-4" strokeWidth={2.5} />
                  <span>Cargar ingreso</span>
                </button>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {monthGroups.map((group) => (
              <div key={group.key} className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                    {group.label}
                  </h3>
                  {tab === "income" ? (
                    <span className="text-xs font-semibold tabular-nums text-income">
                      +{formatCurrency(group.incomesTotal)}
                    </span>
                  ) : tab === "expense" ? (
                    <span className="text-xs font-semibold tabular-nums text-brand-red">
                      −{formatCurrency(group.expensesTotal)}
                    </span>
                  ) : (
                    <span
                      className={`text-xs font-semibold tabular-nums ${
                        group.netTotal >= 0 ? "text-income" : "text-brand-red"
                      }`}
                    >
                      {group.netTotal >= 0 ? "+" : "−"}
                      {formatCurrency(Math.abs(group.netTotal))}
                    </span>
                  )}
                </div>

                <div className="rounded-2xl bg-surface border border-border divide-y divide-border/80 overflow-hidden">
                  {group.items.map((item) => {
                    const isIncome = item.kind === "income";
                    const linkedBudget =
                      item.kind === "expense" && item.budget_id
                        ? budgetsById.get(item.budget_id) ?? null
                        : null;

                    return (
                      <div
                        key={`${item.kind}-${item.id}`}
                        className={`p-4 sm:px-5 flex justify-between gap-3 hover:bg-background/50 transition-colors ${
                          item.name || item.note
                            ? "items-start sm:items-center"
                            : "items-center"
                        }`}
                      >
                        <div
                          className={`min-w-0 flex-1 ${
                            item.name || item.note ? "space-y-1.5" : ""
                          }`}
                        >
                          {item.name ? (
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                                  isIncome
                                    ? "bg-income-soft text-income"
                                    : "bg-brand-red-soft text-brand-red"
                                }`}
                                aria-hidden="true"
                              >
                                {isIncome ? (
                                  <ArrowDownLeft className="h-3 w-3" />
                                ) : (
                                  <ArrowUpRight className="h-3 w-3" />
                                )}
                              </span>
                              <span className="text-sm font-semibold text-foreground truncate">
                                {item.name}
                              </span>
                            </div>
                          ) : null}

                          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                            {item.tag ? (
                              isIncome ? (
                                <Link
                                  href={`/ingresos/${encodeURIComponent(item.tag)}`}
                                  className="inline-flex items-center gap-1 rounded-full bg-income-soft text-income px-2.5 py-0.5 text-xs font-semibold hover:opacity-80 transition-opacity"
                                >
                                  {item.name ? (
                                    <Tag className="h-3 w-3" />
                                  ) : (
                                    <ArrowDownLeft className="h-3 w-3" />
                                  )}
                                  {item.tag}
                                </Link>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full bg-brand-red-soft text-brand-red px-2.5 py-0.5 text-xs font-semibold">
                                  {item.name ? (
                                    <Tag className="h-3 w-3" />
                                  ) : (
                                    <ArrowUpRight className="h-3 w-3" />
                                  )}
                                  {item.tag}
                                </span>
                              )
                            ) : null}

                            {item.kind === "expense" &&
                            item.installments_count &&
                            item.installment_amount ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft text-warning px-2.5 py-0.5 text-[11px] font-semibold tabular-nums">
                                <Layers className="h-3 w-3 shrink-0" />
                                <span>
                                  {item.installments_count} cuotas de{" "}
                                  {formatCurrency(item.installment_amount)}
                                </span>
                              </span>
                            ) : null}

                            {linkedBudget ? (
                              <Link
                                href={`/reservas/${linkedBudget.id}`}
                                className="inline-flex items-center gap-1.5 rounded-full bg-pill px-2.5 py-0.5 text-[11px] font-medium text-foreground hover:bg-border transition-colors"
                              >
                                <span
                                  className="h-2 w-2 rounded-full shrink-0"
                                  style={{
                                    backgroundColor: linkedBudget.color,
                                  }}
                                  aria-hidden="true"
                                />
                                <span>{linkedBudget.name}</span>
                              </Link>
                            ) : null}

                            <span className="inline-flex items-center gap-1 text-xs text-muted">
                              <Calendar className="h-3 w-3" />
                              {formatDate(item.date)}
                            </span>
                          </div>

                          {item.note ? (
                            <p className="flex items-start gap-1.5 text-xs text-muted pt-0.5">
                              <FileText className="h-3.5 w-3.5 shrink-0 mt-0.5 opacity-70" />
                              <span className="wrap-break-word">
                                {item.note}
                              </span>
                            </p>
                          ) : null}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <span
                            className={`text-sm sm:text-base font-bold tabular-nums mr-1 ${
                              isIncome ? "text-income" : "text-brand-red"
                            }`}
                          >
                            {isIncome ? "+" : "−"}
                            {formatCurrency(item.amount)}
                          </span>
                          <button
                            type="button"
                            onClick={() => openEditItem(item)}
                            aria-label={`Editar ${item.label}`}
                            title="Editar"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-pill hover:text-foreground transition-colors cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => requestDelete(item)}
                            aria-label={`Eliminar ${item.label}`}
                            title="Eliminar"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-brand-red-soft hover:text-brand-red transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <MovementFormModal
        key={modalKey}
        open={modalOpen}
        initialKind={modalInitialKind}
        hideKindSwitch={tab === "expense" || tab === "income"}
        defaultDate={defaultDate}
        defaultPaymentMethod={isUnspecified ? "" : methodName}
        existingIncomeTags={existingIncomeTags}
        existingExpenseCategories={existingExpenseCategories}
        existingPaymentMethods={existingPaymentMethods}
        budgets={budgets}
        editingIncome={editingIncome}
        editingExpense={editingExpense}
        onClose={() => setModalOpen(false)}
      />

      {!isUnspecified ? (
        <InitialBalanceModal
          key={initialBalanceModalKey}
          open={initialBalanceModalOpen}
          existingPaymentMethods={existingPaymentMethods}
          existingInitialBalances={allInitialBalances}
          defaultPaymentMethod={methodName}
          editingBalance={editingInitialBalance}
          onRequestDelete={(balance) => {
            setInitialBalanceModalOpen(false);
            setInitialBalanceToDelete(balance);
          }}
          onClose={() => setInitialBalanceModalOpen(false)}
        />
      ) : null}

      <ConfirmDialog
        open={confirmOpen}
        title={
          itemToDelete?.kind === "income"
            ? "Eliminar ingreso"
            : "Eliminar gasto"
        }
        description={
          itemToDelete
            ? `¿Seguro que querés eliminar ${
                itemToDelete.kind === "income" ? "el ingreso" : "el gasto"
              } "${itemToDelete.label}" por ${formatCurrency(
                itemToDelete.amount
              )} del ${formatDate(
                itemToDelete.date
              )}? Esta acción no se puede deshacer.`
            : "¿Seguro que querés eliminar este movimiento?"
        }
        confirmLabel="Eliminar"
        loading={isPending}
        onConfirm={confirmDelete}
        onCancel={() => setConfirmOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(initialBalanceToDelete)}
        title="Eliminar balance inicial"
        description={
          initialBalanceToDelete
            ? `¿Seguro que querés eliminar el balance inicial de "${initialBalanceToDelete.payment_method}" por ${
                initialBalanceToDelete.currency === "USD"
                  ? formatUsd(initialBalanceToDelete.amount)
                  : formatCurrency(initialBalanceToDelete.amount)
              }?`
            : "¿Seguro que querés eliminar este balance inicial?"
        }
        confirmLabel="Eliminar"
        loading={isPending}
        onConfirm={confirmDeleteInitialBalance}
        onCancel={() => setInitialBalanceToDelete(null)}
      />
    </div>
  );
}
