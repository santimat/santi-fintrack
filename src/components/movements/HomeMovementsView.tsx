"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Calendar,
  ChevronDown,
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
import { deleteExpense } from "@/app/gastos/actions";
import { deleteIncome } from "@/app/ingresos/actions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useHeaderAction } from "@/components/HeaderActionContext";
import { PaymentMethodIcon } from "@/components/PaymentMethodIcon";
import {
  MovementFormModal,
  type MovementKind,
} from "@/components/movements/MovementFormModal";
import type { BudgetWithBalances } from "@/lib/budgets";
import {
  buildUnifiedMovements,
  groupUnifiedMovementsByMonth,
  sumExpensesForMonth,
  summarizeExpensesByCategory,
  type Expense,
  type UnifiedMovement,
} from "@/lib/expenses";
import { formatCurrency, formatDate, getTodayIsoDate } from "@/lib/format";
import {
  getMonthLabel,
  normalizeTagKey,
  sumIncomesForMonth,
  summarizeIncomesByTag,
  type Income,
} from "@/lib/incomes";
import {
  collectUsedPaymentMethods,
  getPaymentMethodKey,
  summarizeByPaymentMethod,
} from "@/lib/payment-methods";

type FilterTab = "all" | "expense" | "income";
type PeriodScope = "month" | "all";

interface HomeMovementsViewProps {
  incomes: Income[];
  expenses: Expense[];
  budgets: BudgetWithBalances[];
  currentMonthKey: string;
}

export function HomeMovementsView({
  incomes,
  expenses,
  budgets,
  currentMonthKey,
}: HomeMovementsViewProps) {
  const [filter, setFilter] = useState<FilterTab>("all");
  const [period, setPeriod] = useState<PeriodScope>("month");
  const [statsOpen, setStatsOpen] = useState(false);
  const [selectedExpenseCatKey, setSelectedExpenseCatKey] = useState<
    string | null
  >(null);
  const [selectedPaymentMethodKey, setSelectedPaymentMethodKey] = useState<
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

  const shownIncomeTotal =
    period === "month" ? monthIncome.total : incomeStats.totalAmount;
  const shownExpenseTotal =
    period === "month" ? monthExpense.total : expenseStats.totalAmount;
  const shownBalance = shownIncomeTotal - shownExpenseTotal;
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
    () => collectUsedPaymentMethods(incomes, expenses),
    [incomes, expenses]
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

      if (
        selectedPaymentMethodKey &&
        getPaymentMethodKey(m.payment_method) !== selectedPaymentMethodKey
      ) {
        return false;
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
  }, [
    unified,
    filter,
    selectedExpenseCatKey,
    selectedPaymentMethodKey,
    onlyInstallments,
  ]);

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

  const activePaymentMethod = useMemo(
    () =>
      paymentMethodSummaries.find((p) => p.key === selectedPaymentMethodKey) ??
      null,
    [paymentMethodSummaries, selectedPaymentMethodKey]
  );

  const hasActiveSubFilters = Boolean(
    selectedExpenseCatKey || selectedPaymentMethodKey || onlyInstallments
  );

  function clearSubFilters() {
    setSelectedExpenseCatKey(null);
    setSelectedPaymentMethodKey(null);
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
    label: "Registrar movimiento",
    onClick: () => openNewModal(),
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

  return (
    <div className="space-y-5">
      {/* Sección 1: Card Resumen Unificada (Balance, Ingresos, Gastos + Estadísticas desplegables) */}
      <section
        aria-label="Resumen financiero"
        className="rounded-2xl bg-surface border border-border overflow-hidden"
      >
        {/* Switch período */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-border/80 flex items-center justify-between gap-2 bg-background/40">
          <span className="text-xs font-medium text-muted truncate">
            {period === "month" ? currentMonthLabel : "Acumulado histórico"}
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
            <p className="mt-1 sm:mt-1.5 text-[10px] sm:text-xs text-muted truncate">
              {shownIncomeCount + shownExpenseCount}{" "}
              {shownIncomeCount + shownExpenseCount === 1
                ? "movimiento"
                : "movimientos"}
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

        {/* Dropdown colapsable de estadísticas rápidas (cerrado por defecto) */}
        <div className="border-t border-border/80">
          <button
            type="button"
            onClick={() => setStatsOpen((prev) => !prev)}
            aria-expanded={statsOpen}
            className="w-full px-4 sm:px-5 py-3 flex items-center justify-between gap-2 text-left hover:bg-pill/40 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-foreground">
              <BarChart3 className="h-4 w-4 text-muted shrink-0" />
              <span>Estadísticas rápidas (Top 3)</span>
            </span>
            <ChevronDown
              className={`h-4 w-4 text-muted shrink-0 transition-transform duration-200 ${
                statsOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          <div
            className={`grid transition-[grid-template-rows] duration-200 ease-out ${
              statsOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
            }`}
          >
            <div className="overflow-hidden">
              <div className="px-4 sm:px-5 pb-5 pt-1 grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Top 3 gastos */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Top 3 gastos ·{" "}
                    {period === "month" ? "Este mes" : "Histórico"}
                  </p>
                  {scopedExpenseStats.topThree.length === 0 ? (
                    <p className="text-xs text-muted">
                      {period === "month"
                        ? "Sin gastos registrados este mes."
                        : "Todavía no registraste gastos."}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {scopedExpenseStats.topThree.map((item, index) => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => {
                            setFilter("expense");
                            setSelectedExpenseCatKey(item.key);
                          }}
                          className="w-full text-left group -mx-1.5 px-1.5 py-1 rounded-xl block space-y-1 transition-colors hover:bg-pill/60 cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                            <span className="flex items-center gap-2 min-w-0">
                              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-pill text-[11px] font-bold text-foreground shrink-0">
                                {index + 1}
                              </span>
                              <span className="font-medium text-foreground group-hover:text-brand-red transition-colors truncate">
                                {item.category}
                              </span>
                            </span>
                            <span className="flex items-center gap-1.5 shrink-0 tabular-nums">
                              <span className="font-semibold text-brand-red">
                                {formatCurrency(item.total)}
                              </span>
                              <span className="text-xs text-muted w-8 text-right">
                                {Math.round(item.percentage)}%
                              </span>
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-pill overflow-hidden">
                            <div
                              className="h-full rounded-full bg-brand-red transition-all duration-300"
                              style={{
                                width: `${Math.max(item.percentage, 3)}%`,
                              }}
                            />
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Top 3 ingresos */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Top 3 ingresos ·{" "}
                    {period === "month" ? "Este mes" : "Histórico"}
                  </p>
                  {scopedIncomeStats.topThree.length === 0 ? (
                    <p className="text-xs text-muted">
                      {period === "month"
                        ? "Sin ingresos registrados este mes."
                        : "Todavía no registraste ingresos."}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {scopedIncomeStats.topThree.map((item, index) => (
                        <Link
                          key={item.key}
                          href={`/ingresos/${encodeURIComponent(item.tag)}`}
                          className="group -mx-1.5 px-1.5 py-1 rounded-xl block space-y-1 transition-colors hover:bg-pill/60 cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                            <span className="flex items-center gap-2 min-w-0">
                              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-pill text-[11px] font-bold text-foreground shrink-0">
                                {index + 1}
                              </span>
                              <span className="font-medium text-foreground group-hover:text-income transition-colors truncate">
                                {item.tag}
                              </span>
                            </span>
                            <span className="flex items-center gap-1 shrink-0 tabular-nums">
                              <span className="font-semibold text-income">
                                {formatCurrency(item.total)}
                              </span>
                              <span className="text-xs text-muted w-8 text-right">
                                {Math.round(item.percentage)}%
                              </span>
                              <ChevronRight className="h-3.5 w-3.5 text-muted/70 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground shrink-0" />
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-pill overflow-hidden">
                            <div
                              className="h-full rounded-full bg-income transition-all duration-300"
                              style={{
                                width: `${Math.max(item.percentage, 3)}%`,
                              }}
                            />
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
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
                href={`/budgets/${b.id}`}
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

      {/* Sección 2: Filtro rápido (Todos / Gastos / Ingresos) */}
      <div className="flex items-center justify-between gap-3">
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-pill p-1 w-full sm:w-auto sm:min-w-[290px]">
          {(
            [
              { id: "all", label: "Todos" },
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
                  if (tab.id === "income") setOnlyInstallments(false);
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
          {filteredMovements.length}{" "}
          {filteredMovements.length === 1 ? "registro" : "registros"}
        </span>
      </div>

      {/* Resumen y filtro por medio de pago / cuotas */}
      {paymentMethodSummaries.length > 0 ||
      (filter !== "income" && allInstallmentsCount > 0) ? (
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
              ) : null}

              {activePaymentMethod ? (
                <button
                  type="button"
                  onClick={() => setSelectedPaymentMethodKey(null)}
                  className="inline-flex items-center gap-1 rounded-full bg-pill px-2.5 py-1 text-xs font-medium text-foreground hover:bg-border transition-colors cursor-pointer"
                >
                  <span>{activePaymentMethod.label}</span>
                  <X className="h-3 w-3" />
                </button>
              ) : null}
            </div>
          </div>

          {paymentMethodSummaries.length > 0 ? (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
              {paymentMethodSummaries.map((item) => {
                const selected = selectedPaymentMethodKey === item.key;
                const countForTab =
                  filter === "income"
                    ? item.incomesCount
                    : filter === "expense"
                      ? item.expensesCount
                      : item.totalCount;

                const mainAmount =
                  filter === "income"
                    ? item.incomesTotal
                    : filter === "expense"
                      ? item.expensesTotal
                      : item.netTotal;

                const mainAmountClass = selected
                  ? "text-background"
                  : filter === "income"
                    ? "text-income"
                    : filter === "expense"
                      ? "text-brand-red"
                      : mainAmount > 0
                        ? "text-income"
                        : mainAmount < 0
                          ? "text-brand-red"
                          : "text-foreground";

                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() =>
                      setSelectedPaymentMethodKey(selected ? null : item.key)
                    }
                    className={`text-left rounded-2xl p-3.5 sm:p-4 border transition-all cursor-pointer ${
                      selected
                        ? "bg-foreground text-background border-foreground shadow-xs"
                        : "bg-surface text-foreground border-border hover:border-foreground/30"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold truncate">
                        <PaymentMethodIcon
                          method={item.isUnspecified ? null : item.label}
                          className={`h-3.5 w-3.5 shrink-0 ${
                            selected ? "text-background/80" : "text-muted"
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      <span
                        className={`text-[10px] sm:text-[11px] font-medium px-2 py-0.5 rounded-full shrink-0 ${
                          selected
                            ? "bg-white/15 text-background"
                            : "bg-pill text-muted"
                        }`}
                      >
                        {countForTab}
                      </span>
                    </div>

                    <p
                      className={`mt-2 text-base sm:text-lg font-bold tracking-tight tabular-nums truncate ${mainAmountClass}`}
                    >
                      {filter === "all" && mainAmount > 0 ? "+" : ""}
                      {formatCurrency(mainAmount)}
                    </p>

                    <div
                      className={`mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] tabular-nums ${
                        selected ? "text-background/75" : "text-muted"
                      }`}
                    >
                      {filter === "all" ? (
                        <>
                          {item.incomesTotal > 0 ? (
                            <span
                              className={selected ? "" : "text-income"}
                            >
                              +{formatCurrency(item.incomesTotal)}
                            </span>
                          ) : null}
                          {item.expensesTotal > 0 ? (
                            <span
                              className={selected ? "" : "text-brand-red"}
                            >
                              −{formatCurrency(item.expensesTotal)}
                            </span>
                          ) : null}
                        </>
                      ) : filter === "expense" ? (
                        <span>
                          {item.installmentsCount > 0
                            ? `${item.installmentsCount} en cuotas`
                            : `${item.expensesCount} ${
                                item.expensesCount === 1 ? "gasto" : "gastos"
                              }`}
                        </span>
                      ) : (
                        <span>
                          {item.incomesCount}{" "}
                          {item.incomesCount === 1 ? "ingreso" : "ingresos"}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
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

          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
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
          </div>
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

          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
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
          </div>
        </section>
      ) : null}

      {/* Sección 3: Historial unificado agrupado por mes y año */}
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
                    : filter === "income"
                      ? "Todavía no registraste ingresos"
                      : "Todavía no tenés movimientos"}
                </h3>
                <p className="mt-1 mx-auto max-w-sm text-sm text-muted">
                  Registrá un gasto o un ingreso desde el botón + para empezar a
                  ver tu balance y tu historial mensual.
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => openNewModal("expense")}
                    className="h-10 px-4 rounded-xl bg-foreground text-background text-sm font-medium inline-flex items-center gap-1.5 hover:bg-ink-soft transition-colors cursor-pointer"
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
                                href={`/budgets/${linkedBudget.id}`}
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
        defaultDate={defaultDate}
        existingIncomeTags={existingIncomeTags}
        existingExpenseCategories={existingExpenseCategories}
        existingPaymentMethods={existingPaymentMethods}
        budgets={budgets}
        editingIncome={editingIncome}
        editingExpense={editingExpense}
        onClose={() => setModalOpen(false)}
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
    </div>
  );
}
