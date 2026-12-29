"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  ChevronRight,
  FileText,
  Layers,
  Pencil,
  Plus,
  Tag,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { deleteInitialBalance } from "@/app/balance-inicial/actions";
import { deleteExpense } from "@/app/gastos/actions";
import { deleteIncome } from "@/app/ingresos/actions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useHeaderAction } from "@/components/HeaderActionContext";
import { HorizontalCardCarousel } from "@/components/HorizontalCardCarousel";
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
  sumExpensesForMonth,
  summarizeExpensesByCategory,
  type Expense,
  type UnifiedMovement,
} from "@/lib/expenses";
import {
  formatCurrency,
  formatDate,
  formatUsd,
  getTodayIsoDate,
} from "@/lib/format";
import {
  getMonthLabel,
  normalizeTagKey,
  sumIncomesForMonth,
  summarizeIncomesByTag,
  type Income,
} from "@/lib/incomes";
import {
  computePaymentMethodBalances,
  type InitialBalance,
} from "@/lib/initial-balances";
import {
  collectUsedPaymentMethods,
  summarizeByPaymentMethod,
  UNSPECIFIED_PAYMENT_METHOD_KEY,
} from "@/lib/payment-methods";

type FilterTab = "balance" | "expense" | "income";
type PeriodScope = "month" | "all";

interface HomeMovementsViewProps {
  initialBalances: InitialBalance[];
  incomes: Income[];
  expenses: Expense[];
  budgets: BudgetWithBalances[];
  budgetMovements?: BudgetMovement[];
  currentMonthKey: string;
}

export function HomeMovementsView({
  initialBalances,
  incomes,
  expenses,
  budgets,
  budgetMovements = [],
  currentMonthKey,
}: HomeMovementsViewProps) {
  const [filter, setFilter] = useState<FilterTab>("balance");
  const [period, setPeriod] = useState<PeriodScope>("month");
  const [selectedExpenseCatKey, setSelectedExpenseCatKey] = useState<
    string | null
  >(null);
  const [onlyInstallments, setOnlyInstallments] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalKey, setModalKey] = useState(0);
  const [modalInitialKind, setModalInitialKind] =
    useState<MovementKind>("expense");
  const [defaultDate, setDefaultDate] = useState("");
  const [editingIncome, setEditingIncome] = useState<Income | null>(null);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<UnifiedMovement | null>(
    null
  );

  const [initialBalanceModalOpen, setInitialBalanceModalOpen] = useState(false);
  const [initialBalanceModalKey, setInitialBalanceModalKey] = useState(0);
  const [editingInitialBalance, setEditingInitialBalance] =
    useState<InitialBalance | null>(null);
  const [defaultInitialBalanceMethod, setDefaultInitialBalanceMethod] =
    useState("");
  const [initialBalanceToDelete, setInitialBalanceToDelete] =
    useState<InitialBalance | null>(null);

  const [isPending, startTransition] = useTransition();

  const budgetsById = useMemo(() => {
    const map = new Map<string, BudgetWithBalances>();
    for (const b of budgets) map.set(b.id, b);
    return map;
  }, [budgets]);

  const alertedBudgets = useMemo(
    () =>
      budgets.filter(
        (b) => b.limitStatus === "exceeded" || b.limitStatus === "warning"
      ),
    [budgets]
  );

  const incomeStats = useMemo(
    () => summarizeIncomesByTag(incomes),
    [incomes]
  );
  const expenseStats = useMemo(
    () => summarizeExpensesByCategory(expenses),
    [expenses]
  );

  const monthIncome = useMemo(
    () => sumIncomesForMonth(incomes, currentMonthKey),
    [incomes, currentMonthKey]
  );
  const monthExpense = useMemo(
    () => sumExpensesForMonth(expenses, currentMonthKey),
    [expenses, currentMonthKey]
  );
  const currentMonthLabel = useMemo(
    () => getMonthLabel(currentMonthKey),
    [currentMonthKey]
  );

  const paymentMethodBalances = useMemo(
    () =>
      computePaymentMethodBalances(
        initialBalances,
        incomes,
        expenses,
        budgetMovements
      ),
    [initialBalances, incomes, expenses, budgetMovements]
  );

  const shownIncomeTotal =
    period === "month" ? monthIncome.total : incomeStats.totalAmount;
  const shownExpenseTotal =
    period === "month" ? monthExpense.total : expenseStats.totalAmount;
  const shownBalance = paymentMethodBalances.totalCurrentBalance;
  const shownIncomeCount =
    period === "month" ? monthIncome.count : incomes.length;
  const shownExpenseCount =
    period === "month" ? monthExpense.count : expenses.length;

  const existingIncomeTags = useMemo(
    () => incomeStats.tags.map((t) => t.tag),
    [incomeStats.tags]
  );
  const existingExpenseCategories = useMemo(
    () => expenseStats.categories.map((c) => c.category),
    [expenseStats.categories]
  );
  const existingPaymentMethods = useMemo(
    () =>
      collectUsedPaymentMethods(
        initialBalances,
        incomes,
        expenses,
        budgetMovements
      ),
    [initialBalances, incomes, expenses, budgetMovements]
  );

  const scopedIncomes = useMemo(
    () =>
      period === "month" && currentMonthKey
        ? incomes.filter((i) => i.income_date.startsWith(currentMonthKey))
        : incomes,
    [incomes, period, currentMonthKey]
  );
  const scopedExpenses = useMemo(
    () =>
      period === "month" && currentMonthKey
        ? expenses.filter((e) => e.expense_date.startsWith(currentMonthKey))
        : expenses,
    [expenses, period, currentMonthKey]
  );

  const scopedIncomeStats = useMemo(
    () => summarizeIncomesByTag(scopedIncomes),
    [scopedIncomes]
  );
  const scopedExpenseStats = useMemo(
    () => summarizeExpensesByCategory(scopedExpenses),
    [scopedExpenses]
  );

  const paymentMethodSummaries = useMemo(() => {
    const allSummaries = summarizeByPaymentMethod(scopedIncomes, scopedExpenses);
    const hasNamedMethod = allSummaries.some((s) => !s.isUnspecified);
    if (!hasNamedMethod) return [];

    if (filter === "income") {
      return allSummaries.filter((s) => s.incomesCount > 0);
    }
    if (filter === "expense") {
      return allSummaries.filter((s) => s.expensesCount > 0);
    }
    return allSummaries;
  }, [scopedIncomes, scopedExpenses, filter]);

  const installmentsSummary = useMemo(() => {
    let count = 0;
    let total = 0;
    for (const exp of scopedExpenses) {
      if (exp.installments_count && exp.installments_count >= 2) {
        count += 1;
        total += Number(exp.amount) || 0;
      }
    }
    return { count, total };
  }, [scopedExpenses]);

  const allInstallmentsCount = useMemo(
    () =>
      expenses.filter((e) => e.installments_count && e.installments_count >= 2)
        .length,
    [expenses]
  );

  const unified = useMemo(
    () => buildUnifiedMovements(incomes, expenses),
    [incomes, expenses]
  );

  const filteredMovements = useMemo(() => {
    return unified.filter((m) => {
      if (filter === "income" && m.kind !== "income") return false;
      if (filter === "expense") {
        if (m.kind !== "expense") return false;
        if (
          selectedExpenseCatKey &&
          (!m.tag || normalizeTagKey(m.tag) !== selectedExpenseCatKey)
        ) {
          return false;
        }
      }

      if (onlyInstallments) {
        if (
          m.kind !== "expense" ||
          !m.installments_count ||
          m.installments_count < 2
        ) {
          return false;
        }
      }

      return true;
    });
  }, [unified, filter, selectedExpenseCatKey, onlyInstallments]);

  const monthGroups = useMemo(
    () => groupUnifiedMovementsByMonth(filteredMovements),
    [filteredMovements]
  );

  const activeExpenseCat = useMemo(
    () =>
      expenseStats.categories.find((c) => c.key === selectedExpenseCatKey) ??
      null,
    [expenseStats.categories, selectedExpenseCatKey]
  );

  const hasActiveSubFilters = Boolean(
    selectedExpenseCatKey || onlyInstallments
  );

  function clearSubFilters() {
    setSelectedExpenseCatKey(null);
    setOnlyInstallments(false);
  }

  function openNewModal(kind?: MovementKind) {
    setEditingIncome(null);
    setEditingExpense(null);
    setModalInitialKind(
      kind ?? (filter === "income" ? "income" : "expense")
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

  useHeaderAction({
    label:
      filter === "expense"
        ? "Cargar gasto"
        : filter === "income"
          ? "Cargar ingreso"
          : "Registrar movimiento",
    onClick: () =>
      openNewModal(
        filter === "expense"
          ? "expense"
          : filter === "income"
            ? "income"
            : undefined
      ),
  });

  function openNewInitialBalance(paymentMethod = "") {
    setEditingInitialBalance(null);
    setDefaultInitialBalanceMethod(paymentMethod);
    setInitialBalanceModalKey((k) => k + 1);
    setInitialBalanceModalOpen(true);
  }

  function openEditInitialBalance(balance: InitialBalance) {
    setEditingInitialBalance(balance);
    setDefaultInitialBalanceMethod(balance.payment_method);
    setInitialBalanceModalKey((k) => k + 1);
    setInitialBalanceModalOpen(true);
  }

  function requestDeleteInitialBalance(balance: InitialBalance) {
    setInitialBalanceModalOpen(false);
    setInitialBalanceToDelete(balance);
  }

  function confirmDeleteInitialBalance() {
    if (!initialBalanceToDelete) return;
    const target = initialBalanceToDelete;
    startTransition(async () => {
      await deleteInitialBalance(target.id);
      setInitialBalanceToDelete(null);
    });
  }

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

  return (
    <div className="space-y-5">
      {/* Sección 1: Card Resumen Unificada (Balance, Ingresos, Gastos + Estadísticas desplegables) */}
      <section
        aria-label="Resumen financiero"
        className="rounded-2xl bg-surface border border-border overflow-hidden"
      >
        {/* Switch período (aplica a ingresos y gastos) */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-border/80 flex items-center justify-between gap-2 bg-background/40">
          <span className="text-xs font-medium text-muted truncate">
            Ingresos y gastos ·{" "}
            {period === "month" ? currentMonthLabel : "Histórico"}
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

        {/* 3 columnas (caen a filas solo si < 360px) */}
        <div className="grid grid-cols-1 min-[360px]:grid-cols-3 divide-y min-[360px]:divide-y-0 min-[360px]:divide-x divide-border/80">
          {/* Balance */}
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
                shownBalance < 0 ? "text-brand-red" : "text-foreground"
              }`}
            >
              {formatCurrency(shownBalance)}
            </p>
            <p className="mt-1 sm:mt-1.5 text-[10px] sm:text-xs text-muted truncate tabular-nums">
              {paymentMethodBalances.totalCurrentBalanceUsd !== 0 ? (
                <span className="text-income font-medium">
                  + {formatUsd(paymentMethodBalances.totalCurrentBalanceUsd)}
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
              {formatCurrency(shownIncomeTotal)}
            </p>
            <p className="mt-1 sm:mt-1.5 text-[10px] sm:text-xs text-muted truncate">
              {shownIncomeCount}{" "}
              {shownIncomeCount === 1 ? "ingreso" : "ingresos"}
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
              {formatCurrency(shownExpenseTotal)}
            </p>
            <p className="mt-1 sm:mt-1.5 text-[10px] sm:text-xs text-muted truncate">
              {shownExpenseCount}{" "}
              {shownExpenseCount === 1 ? "gasto" : "gastos"}
            </p>
          </div>
        </div>
      </section>

      {/* Alertas de límites de gasto por budget */}
      {alertedBudgets.length > 0 ? (
        <section
          aria-label="Alertas de límites de gasto"
          className="space-y-2"
        >
          {alertedBudgets.map((b) => {
            const isExceeded = b.limitStatus === "exceeded";
            const pct = Math.round(b.limitProgress ?? 0);
            const periodText =
              b.spending_limit_period === "monthly" ? "mensual" : "total";
            return (
              <Link
                key={`home-alert-${b.id}`}
                href={`/reservas/${b.id}`}
                className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs sm:text-sm transition-opacity hover:opacity-90 ${
                  isExceeded
                    ? "bg-brand-red-soft border-brand-red/25 text-brand-red"
                    : "bg-warning-soft border-warning/25 text-warning"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    <span className="font-semibold">{b.name}</span>:{" "}
                    {isExceeded
                      ? `límite ${periodText} alcanzado (${pct}% · ${formatCurrency(b.limitSpentArs)} / ${formatCurrency(b.spending_limit ?? 0)})`
                      : `cerca del límite ${periodText} (${pct}% · ${formatCurrency(b.limitSpentArs)} / ${formatCurrency(b.spending_limit ?? 0)})`}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0" />
              </Link>
            );
          })}
        </section>
      ) : null}

      {/* Sección 2: Filtro rápido (Balance / Gastos / Ingresos) */}
      <div className="flex items-center justify-between gap-3">
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-pill p-1 w-full sm:w-auto sm:min-w-[290px]">
          {(
            [
              { id: "balance", label: "Balance" },
              { id: "expense", label: "Gastos" },
              { id: "income", label: "Ingresos" },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setFilter(tab.id);
                  if (tab.id !== "expense") setSelectedExpenseCatKey(null);
                  if (tab.id !== "expense") setOnlyInstallments(false);
                }}
                className={`h-9 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? "bg-foreground text-background shadow-xs"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <span className="hidden sm:inline text-xs text-muted shrink-0">
          {filter === "balance"
            ? `${paymentMethodBalances.items.length} ${
                paymentMethodBalances.items.length === 1 ? "medio" : "medios"
              }`
            : `${filteredMovements.length} ${
                filteredMovements.length === 1 ? "registro" : "registros"
              }`}
        </span>
      </div>

      {/* Vista Balance: plata disponible por medio + carga de balance inicial */}
      {filter === "balance" ? (
        <section
          aria-label="Balance por medio de pago"
          className="space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-foreground">
                Plata disponible por medio
              </h2>
              <p className="text-xs text-muted">
                Balance inicial + ingresos − gastos de cada medio
              </p>
            </div>

            <button
              type="button"
              onClick={() => openNewInitialBalance()}
              className="h-9 px-3.5 rounded-xl bg-foreground text-background text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-ink-soft transition-colors cursor-pointer shrink-0"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
              <span>Balance inicial</span>
            </button>
          </div>

          {paymentMethodBalances.items.length === 0 ? (
            <div className="rounded-2xl bg-surface border border-border p-8 text-center">
              <div className="mx-auto mb-3 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-pill text-foreground">
                <Wallet className="h-5 w-5" />
              </div>
              <h3 className="text-base font-semibold text-foreground">
                Todavía no tenés saldos registrados
              </h3>
              <p className="mt-1 mx-auto max-w-sm text-sm text-muted">
                Cargá tu balance inicial por medio (Efectivo, Mercado Pago,
                Banco, etc.) para empezar con la plata que ya tenés sin
                registrarla como ingreso.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => openNewInitialBalance()}
                  className="h-10 px-4 rounded-xl bg-foreground text-background text-sm font-medium inline-flex items-center gap-1.5 hover:bg-ink-soft transition-colors cursor-pointer"
                >
                  <Plus className="h-4 w-4" strokeWidth={2.5} />
                  <span>Cargar balance inicial</span>
                </button>
                <button
                  type="button"
                  onClick={() => openNewModal("expense")}
                  className="h-10 px-4 rounded-xl bg-pill text-foreground text-sm font-medium inline-flex items-center gap-1.5 hover:bg-border transition-colors cursor-pointer"
                >
                  <Plus className="h-4 w-4 text-brand-red" strokeWidth={2.5} />
                  <span>Nuevo gasto</span>
                </button>
                <button
                  type="button"
                  onClick={() => openNewModal("income")}
                  className="h-10 px-4 rounded-xl bg-income-soft text-income text-sm font-medium inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
                >
                  <Plus className="h-4 w-4" strokeWidth={2.5} />
                  <span>Nuevo ingreso</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Total acumulado real entre todos los medios */}
              <div className="rounded-2xl bg-surface border border-border px-4 py-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted">
                    Total disponible acumulado
                  </p>
                  <p
                    className={`mt-0.5 text-xl sm:text-2xl font-bold tracking-tight tabular-nums ${
                      paymentMethodBalances.totalCurrentBalance < 0
                        ? "text-brand-red"
                        : "text-foreground"
                    }`}
                  >
                    {formatCurrency(paymentMethodBalances.totalCurrentBalance)}
                    {paymentMethodBalances.totalCurrentBalanceUsd !== 0 ? (
                      <span className="ml-2 text-base sm:text-lg font-semibold text-income">
                        + {formatUsd(paymentMethodBalances.totalCurrentBalanceUsd)}
                      </span>
                    ) : null}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums text-muted">
                  <span>
                    Inicial:{" "}
                    <strong className="font-semibold text-foreground">
                      {formatCurrency(paymentMethodBalances.totalInitialBalance)}
                    </strong>
                  </span>
                  {paymentMethodBalances.totalIncomes > 0 ? (
                    <span className="text-income font-medium">
                      +{formatCurrency(paymentMethodBalances.totalIncomes)}
                    </span>
                  ) : null}
                  {paymentMethodBalances.totalExpenses > 0 ? (
                    <span className="text-brand-red font-medium">
                      −{formatCurrency(paymentMethodBalances.totalExpenses)}
                    </span>
                  ) : null}
                  {paymentMethodBalances.totalReservesNet !== 0 ? (
                    <span className="font-medium text-foreground">
                      Reservas:{" "}
                      {paymentMethodBalances.totalReservesNet > 0 ? "+" : "−"}
                      {formatCurrency(
                        Math.abs(paymentMethodBalances.totalReservesNet)
                      )}
                    </span>
                  ) : null}
                </div>
              </div>

              {/* Cards por medio */}
              <HorizontalCardCarousel
                variant="wide"
                ariaLabel="Balance por medio de pago"
              >
                {paymentMethodBalances.items.map((item) => {
                  const hasBoth = item.hasArsActivity && item.hasUsdActivity;
                  const isUsdOnly = item.hasUsdActivity && !item.hasArsActivity;
                  const sharePct =
                    item.currentBalance > 0 &&
                    paymentMethodBalances.totalPositiveBalance > 0
                      ? (item.currentBalance /
                          paymentMethodBalances.totalPositiveBalance) *
                        100
                      : 0;

                  return (
                    <div
                      key={item.key}
                      className="rounded-2xl bg-surface border border-border p-4 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <Link
                            href={`/medios/${encodeURIComponent(
                              item.isUnspecified
                                ? UNSPECIFIED_PAYMENT_METHOD_KEY
                                : item.label
                            )}`}
                            className="group flex items-center gap-2 min-w-0 hover:opacity-80 transition-opacity"
                          >
                            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-pill text-foreground">
                              <PaymentMethodIcon
                                method={item.isUnspecified ? null : item.label}
                                className="h-4 w-4"
                              />
                            </span>
                            <span className="text-sm font-semibold text-foreground truncate">
                              {item.label}
                            </span>
                            <ChevronRight className="h-3.5 w-3.5 text-muted/70 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                          </Link>

                          {!item.isUnspecified ? (
                            item.initialBalance || item.initialBalanceUsd ? (
                              <div className="flex items-center gap-1 shrink-0">
                                {item.initialBalance ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openEditInitialBalance(
                                        item.initialBalance!
                                      )
                                    }
                                    aria-label={`Editar balance inicial ARS de ${item.label}`}
                                    title="Editar balance inicial ARS"
                                    className="inline-flex h-7 items-center justify-center gap-0.5 rounded-lg px-1.5 text-[11px] font-medium text-muted hover:bg-pill hover:text-foreground transition-colors cursor-pointer"
                                  >
                                    {item.initialBalanceUsd ? (
                                      <span>ARS</span>
                                    ) : null}
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                ) : null}
                                {item.initialBalanceUsd ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openEditInitialBalance(
                                        item.initialBalanceUsd!
                                      )
                                    }
                                    aria-label={`Editar balance inicial USD de ${item.label}`}
                                    title="Editar balance inicial USD"
                                    className="inline-flex h-7 items-center justify-center gap-0.5 rounded-lg px-1.5 text-[11px] font-medium text-income hover:bg-income-soft transition-colors cursor-pointer"
                                  >
                                    {item.initialBalance ? (
                                      <span>USD</span>
                                    ) : null}
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                ) : null}
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  openNewInitialBalance(item.label)
                                }
                                className="inline-flex items-center gap-1 rounded-full bg-pill px-2.5 py-1 text-[11px] font-medium text-muted hover:text-foreground hover:bg-border transition-colors cursor-pointer shrink-0"
                              >
                                <Plus className="h-3 w-3" />
                                <span>Inicial</span>
                              </button>
                            )
                          ) : (
                            <span className="rounded-full bg-pill px-2 py-0.5 text-[10px] font-medium text-muted shrink-0">
                              Sin medio
                            </span>
                          )}
                        </div>

                        {isUsdOnly ? (
                          <p
                            className={`mt-3 text-xl sm:text-2xl font-bold tracking-tight tabular-nums truncate ${
                              item.currentBalanceUsd < 0
                                ? "text-brand-red"
                                : "text-income"
                            }`}
                          >
                            {formatUsd(item.currentBalanceUsd)}
                          </p>
                        ) : (
                          <div className="mt-3 space-y-0.5">
                            <p
                              className={`text-xl sm:text-2xl font-bold tracking-tight tabular-nums truncate ${
                                item.currentBalance < 0
                                  ? "text-brand-red"
                                  : "text-foreground"
                              }`}
                            >
                              {formatCurrency(item.currentBalance)}
                            </p>
                            {hasBoth ? (
                              <p
                                className={`text-sm sm:text-base font-bold tracking-tight tabular-nums truncate ${
                                  item.currentBalanceUsd < 0
                                    ? "text-brand-red"
                                    : "text-income"
                                }`}
                              >
                                {formatUsd(item.currentBalanceUsd)}
                              </p>
                            ) : null}
                          </div>
                        )}

                        {sharePct > 0 ? (
                          <div className="mt-2 space-y-1">
                            <div className="h-1.5 w-full rounded-full bg-pill overflow-hidden">
                              <div
                                className="h-full rounded-full bg-foreground/80 transition-all duration-300"
                                style={{ width: `${Math.max(sharePct, 3)}%` }}
                              />
                            </div>
                            <p className="text-[11px] text-muted tabular-nums">
                              {Math.round(sharePct)}% del saldo positivo
                            </p>
                          </div>
                        ) : null}
                      </div>

                      <div className="pt-2.5 border-t border-border/70 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] tabular-nums text-muted">
                          {item.initialBalance ? (
                            <span>
                              Inicial:{" "}
                              <span className="font-medium text-foreground">
                                {formatCurrency(item.initialAmount)}
                              </span>
                            </span>
                          ) : null}
                          {item.initialBalanceUsd ? (
                            <span>
                              Inicial USD:{" "}
                              <span className="font-medium text-income">
                                {formatUsd(item.initialAmountUsd)}
                              </span>
                            </span>
                          ) : null}
                          {item.incomesTotal > 0 ? (
                            <span className="text-income font-medium">
                              +{formatCurrency(item.incomesTotal)}
                            </span>
                          ) : null}
                          {item.expensesTotal > 0 ? (
                            <span className="text-brand-red font-medium">
                              −{formatCurrency(item.expensesTotal)}
                            </span>
                          ) : null}
                          {item.reservesNetTotal !== 0 ? (
                            <span className="font-medium text-foreground">
                              Reservas: {item.reservesNetTotal > 0 ? "+" : "−"}
                              {formatCurrency(Math.abs(item.reservesNetTotal))}
                            </span>
                          ) : null}
                          {item.reservesNetTotalUsd !== 0 ? (
                            <span className="font-medium text-income">
                              Reservas USD:{" "}
                              {item.reservesNetTotalUsd > 0 ? "+" : "−"}
                              {formatUsd(Math.abs(item.reservesNetTotalUsd))}
                            </span>
                          ) : null}
                          {item.incomesCount === 0 &&
                          item.expensesCount === 0 &&
                          item.reservesCount === 0 &&
                          (item.initialBalance || item.initialBalanceUsd) ? (
                            <span>Solo balance inicial</span>
                          ) : null}
                        </div>

                        {item.initialBalance?.note ||
                        item.initialBalanceUsd?.note ? (
                          <p className="text-[11px] text-muted/90 truncate">
                            {item.initialBalance?.note ??
                              item.initialBalanceUsd?.note}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </HorizontalCardCarousel>
            </>
          )}
        </section>
      ) : null}

      {/* Resumen y filtro por medio de pago / cuotas (solo en Gastos e Ingresos) */}
      {filter !== "balance" &&
      (paymentMethodSummaries.length > 0 ||
        (filter === "expense" && allInstallmentsCount > 0)) ? (
        <section aria-label="Resumen por medio de pago" className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-sm font-semibold text-foreground">
                Por medio de pago
              </h2>
              <span className="text-[11px] text-muted">
                · {period === "month" ? "Este mes" : "Histórico"}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {filter !== "income" && allInstallmentsCount > 0 ? (
                <button
                  type="button"
                  onClick={() => setOnlyInstallments((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium border transition-colors cursor-pointer ${
                    onlyInstallments
                      ? "bg-warning text-white border-warning shadow-xs"
                      : "bg-warning-soft text-warning border-warning/25 hover:opacity-90"
                  }`}
                >
                  <Layers className="h-3 w-3 shrink-0" />
                  <span>
                    En cuotas ({installmentsSummary.count}
                    {installmentsSummary.total > 0
                      ? ` · ${formatCurrency(installmentsSummary.total)}`
                      : ""}
                    )
                  </span>
                  {onlyInstallments ? <X className="h-3 w-3" /> : null}
                </button>
              ) : (
                <span className="text-xs text-muted">
                  Tocá un medio para ver su detalle
                </span>
              )}
            </div>
          </div>

          {paymentMethodSummaries.length > 0 ? (
            <HorizontalCardCarousel
              variant="compact"
              ariaLabel="Medios de pago"
            >
              {paymentMethodSummaries.map((item) => {
                const countForTab =
                  filter === "income"
                    ? item.incomesCount
                    : item.expensesCount;

                const mainAmount =
                  filter === "income"
                    ? item.incomesTotal
                    : item.expensesTotal;

                const mainAmountClass =
                  filter === "income" ? "text-income" : "text-brand-red";

                const methodSlug = item.isUnspecified
                  ? UNSPECIFIED_PAYMENT_METHOD_KEY
                  : item.label;

                return (
                  <Link
                    key={item.key}
                    href={`/medios/${encodeURIComponent(methodSlug)}?tab=${filter}`}
                    className="group text-left rounded-2xl p-3.5 sm:p-4 bg-surface text-foreground border border-border hover:border-foreground/30 transition-all cursor-pointer block"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold truncate">
                        <PaymentMethodIcon
                          method={item.isUnspecified ? null : item.label}
                          className="h-3.5 w-3.5 shrink-0 text-muted"
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      <span className="text-[10px] sm:text-[11px] font-medium px-2 py-0.5 rounded-full shrink-0 bg-pill text-muted">
                        {countForTab}
                      </span>
                    </div>

                    <p
                      className={`mt-2 text-base sm:text-lg font-bold tracking-tight tabular-nums truncate ${mainAmountClass}`}
                    >
                      {formatCurrency(mainAmount)}
                    </p>

                    <div className="mt-1 flex items-center justify-between gap-2 text-[11px] tabular-nums text-muted">
                      {filter === "expense" ? (
                        <span className="truncate">
                          {item.installmentsCount > 0
                            ? `${item.installmentsCount} en cuotas`
                            : `${item.expensesCount} ${
                                item.expensesCount === 1 ? "gasto" : "gastos"
                              }`}
                        </span>
                      ) : (
                        <span className="truncate">
                          {item.incomesCount}{" "}
                          {item.incomesCount === 1 ? "ingreso" : "ingresos"}
                        </span>
                      )}
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                    </div>
                  </Link>
                );
              })}
            </HorizontalCardCarousel>
          ) : null}
        </section>
      ) : null}

      {/* Cards por etiqueta de ingreso (en vista Ingresos) */}
      {filter === "income" && scopedIncomeStats.tags.length > 0 ? (
        <section aria-label="Etiquetas de ingresos" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-sm font-semibold text-foreground">
                Por etiqueta
              </h2>
              <span className="text-[11px] text-muted">
                · {period === "month" ? "Este mes" : "Histórico"}
              </span>
            </div>
            <span className="text-xs text-muted">
              Tocá una card para ver su detalle
            </span>
          </div>

          <HorizontalCardCarousel
            variant="compact"
            ariaLabel="Etiquetas de ingresos"
          >
            {scopedIncomeStats.tags.map((item) => (
              <Link
                key={item.key}
                href={`/ingresos/${encodeURIComponent(item.tag)}`}
                className="group rounded-2xl p-3.5 sm:p-4 bg-surface text-foreground border border-border hover:border-foreground/30 transition-all cursor-pointer"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold truncate">
                    <Tag className="h-3.5 w-3.5 shrink-0 text-income" />
                    <span className="truncate">{item.tag}</span>
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-medium px-2 py-0.5 rounded-full bg-pill text-muted shrink-0">
                    {item.count} {item.count === 1 ? "ingreso" : "ingresos"}
                  </span>
                </div>

                <p className="mt-2.5 text-lg sm:text-xl font-bold tracking-tight tabular-nums text-income truncate">
                  {formatCurrency(item.total)}
                </p>

                <div className="mt-1 flex items-center justify-between text-[11px] sm:text-xs text-muted">
                  <span>
                    {item.percentage.toFixed(1).replace(".0", "")}% del total
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </Link>
            ))}
          </HorizontalCardCarousel>
        </section>
      ) : null}

      {/* Cards por categoría de gasto (en vista Gastos) */}
      {filter === "expense" && scopedExpenseStats.categories.length > 0 ? (
        <section aria-label="Categorías de gastos" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-sm font-semibold text-foreground">
                Por categoría
              </h2>
              <span className="text-[11px] text-muted">
                · {period === "month" ? "Este mes" : "Histórico"}
              </span>
            </div>
            {activeExpenseCat ? (
              <button
                type="button"
                onClick={() => setSelectedExpenseCatKey(null)}
                className="inline-flex items-center gap-1 rounded-full bg-pill px-2.5 py-0.5 text-xs font-medium text-foreground hover:bg-border transition-colors cursor-pointer"
              >
                <span>{activeExpenseCat.category}</span>
                <X className="h-3 w-3" />
              </button>
            ) : (
              <span className="text-xs text-muted">
                Tocá una card para filtrar
              </span>
            )}
          </div>

          <HorizontalCardCarousel
            variant="compact"
            ariaLabel="Categorías de gastos"
          >
            {scopedExpenseStats.categories.map((item) => {
              const selected = selectedExpenseCatKey === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() =>
                    setSelectedExpenseCatKey(selected ? null : item.key)
                  }
                  className={`text-left rounded-2xl p-3.5 sm:p-4 border transition-all cursor-pointer ${
                    selected
                      ? "bg-foreground text-background border-foreground shadow-xs"
                      : "bg-surface text-foreground border-border hover:border-foreground/30"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold truncate">
                      <Tag
                        className={`h-3.5 w-3.5 shrink-0 ${
                          selected ? "text-brand-red" : "text-brand-red"
                        }`}
                      />
                      <span className="truncate">{item.category}</span>
                    </span>
                    <span
                      className={`text-[10px] sm:text-[11px] font-medium px-2 py-0.5 rounded-full shrink-0 ${
                        selected
                          ? "bg-white/15 text-background"
                          : "bg-pill text-muted"
                      }`}
                    >
                      {item.count} {item.count === 1 ? "gasto" : "gastos"}
                    </span>
                  </div>

                  <p
                    className={`mt-2.5 text-lg sm:text-xl font-bold tracking-tight tabular-nums truncate ${
                      selected ? "text-background" : "text-brand-red"
                    }`}
                  >
                    {formatCurrency(item.total)}
                  </p>

                  <p
                    className={`mt-1 text-[11px] sm:text-xs ${
                      selected ? "text-background/70" : "text-muted"
                    }`}
                  >
                    {item.percentage.toFixed(1).replace(".0", "")}% del total
                  </p>
                </button>
              );
            })}
          </HorizontalCardCarousel>
        </section>
      ) : null}

      {/* Sección 3: Historial agrupado por mes y año (solo en Gastos e Ingresos) */}
      {filter !== "balance" ? (
        <section aria-label="Historial de movimientos" className="space-y-3">
        {filteredMovements.length === 0 ? (
          <div className="rounded-2xl bg-surface border border-border p-8 text-center">
            {hasActiveSubFilters ? (
              <>
                <h3 className="text-base font-semibold text-foreground">
                  Sin movimientos con estos filtros
                </h3>
                <p className="mt-1 mx-auto max-w-sm text-sm text-muted">
                  No encontramos registros que coincidan con la combinación de
                  filtros seleccionada.
                </p>
                <div className="mt-5 flex justify-center">
                  <button
                    type="button"
                    onClick={clearSubFilters}
                    className="h-10 px-4 rounded-xl bg-foreground text-background text-sm font-medium inline-flex items-center gap-1.5 hover:bg-ink-soft transition-colors cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                    <span>Limpiar filtros</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <h3 className="text-base font-semibold text-foreground">
                  {filter === "expense"
                    ? "Todavía no registraste gastos"
                    : "Todavía no registraste ingresos"}
                </h3>
                <p className="mt-1 mx-auto max-w-sm text-sm text-muted">
                  {filter === "expense"
                    ? "Registrá un gasto para empezar a ver tu balance y tu historial mensual."
                    : "Registrá un ingreso para empezar a ver tu balance y tu historial mensual."}
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                  {filter === "expense" ? (
                    <button
                      type="button"
                      onClick={() => openNewModal("expense")}
                      className="h-10 px-4 rounded-xl bg-foreground text-background text-sm font-medium inline-flex items-center gap-1.5 hover:bg-ink-soft transition-colors cursor-pointer"
                    >
                      <Plus
                        className="h-4 w-4 text-brand-red"
                        strokeWidth={2.5}
                      />
                      <span>Cargar gasto</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openNewModal("income")}
                      className="h-10 px-4 rounded-xl bg-income-soft text-income text-sm font-medium inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      <Plus className="h-4 w-4" strokeWidth={2.5} />
                      <span>Cargar ingreso</span>
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {monthGroups.map((group) => (
              <div key={group.key} className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                    {group.label}
                  </h3>
                  {filter === "income" ? (
                    <span className="text-xs font-semibold tabular-nums text-income">
                      +{formatCurrency(group.incomesTotal)}
                    </span>
                  ) : filter === "expense" ? (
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

                            {item.payment_method ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-pill px-2.5 py-0.5 text-[11px] font-medium text-foreground">
                                <PaymentMethodIcon
                                  method={item.payment_method}
                                  className="h-3 w-3 text-muted shrink-0"
                                />
                                <span>{item.payment_method}</span>
                              </span>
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
      ) : null}

      <MovementFormModal
        key={modalKey}
        open={modalOpen}
        initialKind={modalInitialKind}
        hideKindSwitch={filter === "expense" || filter === "income"}
        defaultDate={defaultDate}
        existingIncomeTags={existingIncomeTags}
        existingExpenseCategories={existingExpenseCategories}
        existingPaymentMethods={existingPaymentMethods}
        budgets={budgets}
        editingIncome={editingIncome}
        editingExpense={editingExpense}
        onClose={() => setModalOpen(false)}
      />

      <InitialBalanceModal
        key={initialBalanceModalKey}
        open={initialBalanceModalOpen}
        existingPaymentMethods={existingPaymentMethods}
        existingInitialBalances={initialBalances}
        defaultPaymentMethod={defaultInitialBalanceMethod}
        editingBalance={editingInitialBalance}
        onRequestDelete={requestDeleteInitialBalance}
        onClose={() => setInitialBalanceModalOpen(false)}
      />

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
