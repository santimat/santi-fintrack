"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  DollarSign,
  FileText,
  Layers,
  Loader2,
  Pause,
  Pencil,
  Play,
  Plus,
  Receipt,
  Repeat,
  ShieldAlert,
  Tag,
  Target,
  Trash2,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  deleteBudget,
  deleteBudgetMovement,
  deleteBudgetSubscription,
  payBudgetSubscription,
  toggleBudgetSubscriptionActive,
} from "@/app/budgets/actions";
import { deleteExpense } from "@/app/gastos/actions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useHeaderAction } from "@/components/HeaderActionContext";
import { PaymentMethodIcon } from "@/components/PaymentMethodIcon";
import { BudgetFormModal } from "@/components/budgets/BudgetFormModal";
import { BudgetMovementModal } from "@/components/budgets/BudgetMovementModal";
import { BudgetSubscriptionModal } from "@/components/budgets/BudgetSubscriptionModal";
import { UsdRateChart } from "@/components/budgets/UsdRateChart";
import { MovementFormModal } from "@/components/movements/MovementFormModal";
import {
  computeSingleBudgetBalances,
  computeUsdRateStats,
  groupBudgetHistoryByMonth,
  summarizeSubscriptions,
  type Budget,
  type BudgetHistoryItem,
  type BudgetMovement,
  type BudgetMovementType,
  type BudgetSubscription,
  type BudgetWithBalances,
} from "@/lib/budgets";
import type { DolarBlueQuote } from "@/lib/dolar";
import { getExpenseDisplayTitle, type Expense } from "@/lib/expenses";
import {
  formatCurrency,
  formatDate,
  formatUsd,
  getTodayIsoDate,
} from "@/lib/format";
import { getMonthLabel } from "@/lib/incomes";

interface BudgetDetailViewProps {
  budget: Budget;
  allBudgets: BudgetWithBalances[];
  movements: BudgetMovement[];
  subscriptions: BudgetSubscription[];
  expenses: Expense[];
  existingExpenseCategories: string[];
  existingPaymentMethods: string[];
  spentFromBudgetArs: number;
  spentThisMonthFromBudgetArs: number;
  currentMonthKey: string;
  availableArsFromIncomes: number;
  dolarBlue: DolarBlueQuote | null;
  subscriptionUsdRate: number | null;
  subscriptionUsdRateLabel: string | null;
}

const MOVEMENT_META: Record<
  BudgetMovementType,
  { label: string; badgeClass: string }
> = {
  add_ars: {
    label: "Pesos destinados",
    badgeClass: "bg-income-soft text-income",
  },
  buy_usd: {
    label: "Compra USD",
    badgeClass: "bg-warning-soft text-warning",
  },
  withdraw_ars: {
    label: "Retiro ARS",
    badgeClass: "bg-brand-red-soft text-brand-red",
  },
  withdraw_usd: {
    label: "Retiro USD",
    badgeClass: "bg-brand-red-soft text-brand-red",
  },
};

export function BudgetDetailView({
  budget,
  allBudgets,
  movements,
  subscriptions,
  expenses,
  existingExpenseCategories,
  existingPaymentMethods,
  spentFromBudgetArs,
  spentThisMonthFromBudgetArs,
  currentMonthKey,
  availableArsFromIncomes,
  dolarBlue,
  subscriptionUsdRate,
  subscriptionUsdRateLabel,
}: BudgetDetailViewProps) {
  const isSubsBudget = budget.kind === "subscriptions";
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [editKey, setEditKey] = useState(0);

  const [movementOpen, setMovementOpen] = useState(false);
  const [movementKey, setMovementKey] = useState(0);
  const [movementType, setMovementType] =
    useState<BudgetMovementType>("add_ars");
  const [editingMovement, setEditingMovement] = useState<BudgetMovement | null>(
    null
  );
  const [defaultDate, setDefaultDate] = useState("");

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [expenseModalKey, setExpenseModalKey] = useState(0);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [expenseDefaultDate, setExpenseDefaultDate] = useState("");

  const [subModalOpen, setSubModalOpen] = useState(false);
  const [subModalKey, setSubModalKey] = useState(0);
  const [editingSub, setEditingSub] = useState<BudgetSubscription | null>(null);
  const [deleteSubOpen, setDeleteSubOpen] = useState(false);
  const [subToDelete, setSubToDelete] = useState<BudgetSubscription | null>(
    null
  );
  const [payingSubId, setPayingSubId] = useState<string | null>(null);
  const [subActionError, setSubActionError] = useState<string | null>(null);

  const [deleteBudgetOpen, setDeleteBudgetOpen] = useState(false);
  const [deleteItemOpen, setDeleteItemOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<BudgetHistoryItem | null>(
    null
  );
  const [usdStatsOpen, setUsdStatsOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const summary = useMemo(
    () =>
      computeSingleBudgetBalances(
        budget,
        movements,
        spentFromBudgetArs,
        spentThisMonthFromBudgetArs,
        currentMonthKey,
        subscriptions,
        subscriptionUsdRate
      ),
    [
      budget,
      movements,
      spentFromBudgetArs,
      spentThisMonthFromBudgetArs,
      currentMonthKey,
      subscriptions,
      subscriptionUsdRate,
    ]
  );

  const subsSummary = useMemo(
    () => summarizeSubscriptions(subscriptions, subscriptionUsdRate),
    [subscriptions, subscriptionUsdRate]
  );

  const paidSubIdsThisMonth = useMemo(() => {
    const set = new Set<string>();
    if (!currentMonthKey) return set;
    for (const exp of expenses) {
      if (
        exp.subscription_id &&
        exp.expense_date.startsWith(currentMonthKey)
      ) {
        set.add(exp.subscription_id);
      }
    }
    return set;
  }, [expenses, currentMonthKey]);

  const paidActiveSubsCount = useMemo(
    () =>
      subscriptions.filter(
        (s) => s.active && paidSubIdsThisMonth.has(s.id)
      ).length,
    [subscriptions, paidSubIdsThisMonth]
  );

  const currentMonthLabel = useMemo(
    () => getMonthLabel(currentMonthKey),
    [currentMonthKey]
  );

  const usdRateStats = useMemo(
    () => computeUsdRateStats(movements),
    [movements]
  );

  const historyGroups = useMemo(
    () => groupBudgetHistoryByMonth(movements, expenses),
    [movements, expenses]
  );

  const totalHistoryCount = movements.length + expenses.length;

  const equivUsd =
    dolarBlue && dolarBlue.venta > 0
      ? summary.savedUsd + summary.allocatedArs / dolarBlue.venta
      : null;
  const equivArs =
    dolarBlue && dolarBlue.compra > 0
      ? summary.allocatedArs + summary.savedUsd * dolarBlue.compra
      : null;

  function openNewMovementModal(type: BudgetMovementType = "add_ars") {
    setEditingMovement(null);
    setMovementType(type);
    setDefaultDate(getTodayIsoDate());
    setMovementKey((k) => k + 1);
    setMovementOpen(true);
  }

  function openEditMovementModal(mov: BudgetMovement) {
    setEditingMovement(mov);
    setMovementType(mov.type);
    setDefaultDate(mov.movement_date);
    setMovementKey((k) => k + 1);
    setMovementOpen(true);
  }

  function openEditModal() {
    setEditKey((k) => k + 1);
    setEditOpen(true);
  }

  function openNewExpenseModal() {
    setEditingExpense(null);
    setExpenseDefaultDate(getTodayIsoDate());
    setExpenseModalKey((k) => k + 1);
    setExpenseModalOpen(true);
  }

  function openEditExpenseModal(expense: Expense) {
    setEditingExpense(expense);
    setExpenseDefaultDate(expense.expense_date);
    setExpenseModalKey((k) => k + 1);
    setExpenseModalOpen(true);
  }

  function openNewSubscriptionModal() {
    setEditingSub(null);
    setSubModalKey((k) => k + 1);
    setSubModalOpen(true);
  }

  function openEditSubscriptionModal(sub: BudgetSubscription) {
    setEditingSub(sub);
    setSubModalKey((k) => k + 1);
    setSubModalOpen(true);
  }

  function handleToggleSubActive(sub: BudgetSubscription) {
    setSubActionError(null);
    startTransition(async () => {
      const res = await toggleBudgetSubscriptionActive(sub.id, !sub.active);
      if (res.error) setSubActionError(res.error);
    });
  }

  function handlePaySubscription(sub: BudgetSubscription) {
    setSubActionError(null);
    const amountArs =
      sub.currency === "USD"
        ? subscriptionUsdRate && subscriptionUsdRate > 0
          ? Math.round(sub.amount * subscriptionUsdRate * 100) / 100
          : 0
        : sub.amount;

    if (amountArs <= 0) {
      setSubActionError(
        "No pudimos obtener la cotización del dólar para convertir esta suscripción a pesos."
      );
      return;
    }

    const detailNote =
      sub.currency === "USD" && subscriptionUsdRate
        ? `${sub.name} (${formatUsd(sub.amount)} · ${subscriptionUsdRateLabel ?? "Dólar"} ${formatCurrency(subscriptionUsdRate)})`
        : sub.note
          ? `${sub.name} · ${sub.note}`
          : sub.name;

    setPayingSubId(sub.id);
    startTransition(async () => {
      const res = await payBudgetSubscription({
        subscriptionId: sub.id,
        budgetId: budget.id,
        amountArs,
        serviceName: sub.name,
        paymentMethod: sub.payment_method,
        note: detailNote,
      });
      setPayingSubId(null);
      if (res.error) setSubActionError(res.error);
    });
  }

  function requestDeleteSub(sub: BudgetSubscription) {
    setSubToDelete(sub);
    setDeleteSubOpen(true);
  }

  function confirmDeleteSub() {
    if (!subToDelete) return;
    const targetId = subToDelete.id;
    startTransition(async () => {
      await deleteBudgetSubscription(targetId);
      setDeleteSubOpen(false);
    });
  }

  useHeaderAction({
    label: isSubsBudget
      ? `Agregar servicio a ${budget.name}`
      : `Nuevo movimiento en ${budget.name}`,
    onClick: () =>
      isSubsBudget
        ? openNewSubscriptionModal()
        : openNewMovementModal("add_ars"),
  });

  function confirmDeleteBudget() {
    startTransition(async () => {
      const res = await deleteBudget(budget.id);
      if (!res.error) {
        setDeleteBudgetOpen(false);
        router.replace("/budgets");
      }
    });
  }

  function requestDeleteItem(item: BudgetHistoryItem) {
    setItemToDelete(item);
    setDeleteItemOpen(true);
  }

  function confirmDeleteItem() {
    if (!itemToDelete) return;
    const target = itemToDelete;
    startTransition(async () => {
      if (target.kind === "movement") {
        await deleteBudgetMovement(target.id);
      } else {
        await deleteExpense(target.id);
      }
      setDeleteItemOpen(false);
    });
  }

  const remainingGoal =
    summary.goal_amount && summary.goal_amount > 0
      ? Math.max(
          0,
          summary.goal_amount -
            (summary.goal_currency === "USD"
              ? summary.savedUsd
              : summary.allocatedArs)
        )
      : null;

  return (
    <div className="space-y-6">
      {/* Navegación superior + acciones del budget */}
      <div className="min-w-0">
        <Link
          href="/budgets"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Volver a Budgets</span>
        </Link>

        <div className="mt-1.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {isSubsBudget ? (
              <Repeat
                className="h-5 w-5 shrink-0"
                style={{ color: budget.color }}
                aria-hidden="true"
              />
            ) : (
              <span
                className="h-3.5 w-3.5 rounded-full shrink-0"
                style={{ backgroundColor: budget.color }}
                aria-hidden="true"
              />
            )}
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground truncate">
              {budget.name}
            </h1>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={openEditModal}
              aria-label="Editar budget"
              title="Editar budget"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-pill hover:text-foreground transition-colors cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setDeleteBudgetOpen(true)}
              aria-label="Eliminar budget"
              title="Eliminar budget"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-brand-red-soft hover:text-brand-red transition-colors cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {budget.note ? (
          <p className="mt-1 text-xs text-muted">{budget.note}</p>
        ) : null}
      </div>

      {/* Card resumen del budget */}
      <section className="rounded-2xl bg-surface border border-border overflow-hidden">
        <div
          className="h-1.5 w-full"
          style={{ backgroundColor: budget.color }}
          aria-hidden="true"
        />

        {/* Monto principal: Total suscripciones (automático) o Aporte mensual */}
        {isSubsBudget ? (
          <div className="px-4 sm:px-5 py-4 border-b border-border/80 bg-background/40 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted">
                  <Repeat className="h-3.5 w-3.5" />
                  <span>Total mensual en suscripciones</span>
                </span>
                <p className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight tabular-nums text-foreground">
                  {summary.effectiveMonthlyAmount
                    ? summary.effectiveMonthlyCurrency === "USD"
                      ? formatUsd(summary.effectiveMonthlyAmount)
                      : formatCurrency(summary.effectiveMonthlyAmount)
                    : formatCurrency(0)}
                  <span className="text-xs sm:text-sm font-medium text-muted ml-1">
                    / mes
                  </span>
                </p>
              </div>

              {subsSummary.activeCount > 0 ? (
                paidActiveSubsCount >= subsSummary.activeCount ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-income-soft text-income px-3 py-1 text-xs font-semibold">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>
                      {paidActiveSubsCount}/{subsSummary.activeCount} pagadas en{" "}
                      {currentMonthLabel}
                    </span>
                  </span>
                ) : (
                  <span className="inline-flex items-center rounded-full bg-pill text-foreground px-3 py-1 text-xs font-semibold tabular-nums">
                    {paidActiveSubsCount}/{subsSummary.activeCount} pagadas en{" "}
                    {currentMonthLabel}
                  </span>
                )
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-muted tabular-nums">
              <span>
                {subsSummary.activeCount}{" "}
                {subsSummary.activeCount === 1
                  ? "servicio activo"
                  : "servicios activos"}
              </span>
              {subsSummary.arsSum > 0 && subsSummary.usdSum > 0 ? (
                <span>
                  · {formatCurrency(subsSummary.arsSum)} +{" "}
                  {formatUsd(subsSummary.usdSum)}
                </span>
              ) : subsSummary.usdSum > 0 ? (
                <span>· {formatUsd(subsSummary.usdSum)}</span>
              ) : null}
              {subsSummary.usdSum > 0 && subscriptionUsdRate ? (
                <span>
                  ({subscriptionUsdRateLabel ?? "Dólar"}:{" "}
                  {formatCurrency(subscriptionUsdRate)})
                </span>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="px-4 sm:px-5 py-4 border-b border-border/80 bg-background/40 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted">
                  <CalendarClock className="h-3.5 w-3.5" />
                  <span>Aporte mensual planificado</span>
                </span>
                {summary.monthly_amount ? (
                  <p className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight tabular-nums text-foreground">
                    {summary.monthly_currency === "USD"
                      ? formatUsd(summary.monthly_amount)
                      : formatCurrency(summary.monthly_amount)}
                    <span className="text-xs sm:text-sm font-medium text-muted ml-1">
                      / mes
                    </span>
                  </p>
                ) : (
                  <p className="mt-1 text-sm text-muted">
                    Todavía no definiste cuánto destinás mes a mes.
                  </p>
                )}
              </div>

              {summary.monthly_amount && summary.monthlyProgress !== null ? (
                summary.monthlyProgress >= 100 ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-income-soft text-income px-3 py-1 text-xs font-semibold">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{currentMonthLabel} cumplido</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center rounded-full bg-pill text-foreground px-3 py-1 text-xs font-semibold tabular-nums">
                    {Math.round(summary.monthlyProgress)}% en{" "}
                    {currentMonthLabel}
                  </span>
                )
              ) : (
                <button
                  type="button"
                  onClick={openEditModal}
                  className="h-8 px-3 rounded-xl bg-pill text-xs font-semibold text-foreground hover:bg-border transition-colors cursor-pointer"
                >
                  Definir aporte mensual
                </button>
              )}
            </div>

            {summary.monthly_amount && summary.monthlyProgress !== null ? (
              <div className="space-y-1.5">
                <div className="h-1.5 w-full rounded-full bg-pill overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.max(summary.monthlyProgress, 2))}%`,
                      backgroundColor:
                        summary.monthlyProgress >= 100
                          ? "var(--income)"
                          : budget.color,
                    }}
                  />
                </div>
                <p className="text-[11px] text-muted tabular-nums">
                  {summary.monthly_currency === "USD"
                    ? `Aportado este mes: ${formatUsd(summary.contributedThisMonthUsd)} de ${formatUsd(summary.monthly_amount)}`
                    : `Aportado este mes: ${formatCurrency(summary.contributedThisMonthArs)} de ${formatCurrency(summary.monthly_amount)}`}
                </p>
              </div>
            ) : null}
          </div>
        )}

        {/* Acumulado en ARS y USD */}
        <div className="grid grid-cols-2 divide-x divide-border/80">
          <div className="p-3.5 sm:p-5 min-w-0">
            <div className="flex items-center justify-between gap-1.5 sm:gap-2">
              <span className="text-[10px] sm:text-xs font-medium uppercase tracking-wide text-muted truncate">
                <span className="sm:hidden">Acum. ARS</span>
                <span className="hidden sm:inline">Acumulado en pesos</span>
              </span>
              <span className="inline-flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg bg-pill text-foreground">
                <Wallet className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </span>
            </div>
            <p className="mt-2 text-lg sm:text-2xl font-bold tracking-tight tabular-nums text-foreground truncate">
              {formatCurrency(summary.allocatedArs)}
            </p>
            <p className="mt-1 sm:mt-1.5 text-[11px] sm:text-xs text-muted truncate">
              {spentFromBudgetArs > 0
                ? `Gastado: ${formatCurrency(spentFromBudgetArs)}`
                : `Sin asignar: ${formatCurrency(availableArsFromIncomes)}`}
            </p>
          </div>

          <div className="p-3.5 sm:p-5 min-w-0">
            <div className="flex items-center justify-between gap-1.5 sm:gap-2">
              <span className="text-[10px] sm:text-xs font-medium uppercase tracking-wide text-muted truncate">
                <span className="sm:hidden">Acum. USD</span>
                <span className="hidden sm:inline">Acumulado en dólares</span>
              </span>
              <span className="inline-flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg bg-income-soft text-income">
                <DollarSign className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </span>
            </div>
            <p className="mt-2 text-lg sm:text-2xl font-bold tracking-tight tabular-nums text-income truncate">
              {formatUsd(summary.savedUsd)}
            </p>
            <p className="mt-1 sm:mt-1.5 text-[11px] sm:text-xs text-muted truncate">
              Acumulado para {budget.name}
            </p>
          </div>
        </div>

        {/* Valuación estimada al Dólar Blue en vivo */}
        {dolarBlue && equivUsd !== null && equivArs !== null ? (
          <div className="px-4 sm:px-5 py-2.5 border-t border-border/80 bg-background/50 flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs">
            <span className="text-muted">
              Al Dólar Blue ({formatCurrency(dolarBlue.venta)}):
            </span>
            <span className="tabular-nums text-muted">
              <span className="font-semibold text-income">
                ≈ {formatUsd(Math.round(equivUsd * 100) / 100)}
              </span>
              <span className="mx-1.5">·</span>
              <span className="font-semibold text-foreground">
                ≈ {formatCurrency(Math.round(equivArs))}
              </span>
            </span>
          </div>
        ) : null}

        {/* Meta opcional */}
        {summary.goal_amount && summary.goalProgress !== null ? (
          <div className="px-5 py-4 border-t border-border/80 bg-background/40 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                <Target className="h-3.5 w-3.5 text-muted" />
                <span>
                  Meta:{" "}
                  {summary.goal_currency === "USD"
                    ? formatUsd(summary.goal_amount)
                    : formatCurrency(summary.goal_amount)}
                </span>
              </span>
              <span className="font-semibold tabular-nums text-foreground">
                {Math.round(summary.goalProgress)}%
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-pill overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.max(summary.goalProgress, 2)}%`,
                  backgroundColor: budget.color,
                }}
              />
            </div>
            {remainingGoal !== null ? (
              <p className="text-[11px] text-muted">
                {remainingGoal === 0
                  ? "¡Meta alcanzada!"
                  : `Faltan ${
                      summary.goal_currency === "USD"
                        ? formatUsd(remainingGoal)
                        : formatCurrency(remainingGoal)
                    } para completar la meta`}
              </p>
            ) : null}
          </div>
        ) : null}

        {/* Límite de gasto opcional */}
        {summary.spending_limit && summary.limitProgress !== null ? (
          <div
            className={`px-5 py-4 border-t border-border/80 space-y-2 ${
              summary.limitStatus === "exceeded"
                ? "bg-brand-red-soft/50"
                : summary.limitStatus === "warning"
                  ? "bg-warning-soft/50"
                  : "bg-background/40"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span
                className={`inline-flex items-center gap-1.5 font-medium ${
                  summary.limitStatus === "exceeded"
                    ? "text-brand-red"
                    : summary.limitStatus === "warning"
                      ? "text-warning"
                      : "text-foreground"
                }`}
              >
                {summary.limitStatus === "exceeded" ||
                summary.limitStatus === "warning" ? (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ShieldAlert className="h-3.5 w-3.5 text-muted shrink-0" />
                )}
                <span>
                  Límite de gasto{" "}
                  {summary.spending_limit_period === "monthly"
                    ? `(${currentMonthLabel})`
                    : "(total)"}
                  : {formatCurrency(summary.limitSpentArs)} /{" "}
                  {formatCurrency(summary.spending_limit)}
                </span>
              </span>

              <span
                className={`inline-flex items-center gap-1 font-semibold tabular-nums ${
                  summary.limitStatus === "exceeded"
                    ? "text-brand-red"
                    : summary.limitStatus === "warning"
                      ? "text-warning"
                      : "text-foreground"
                }`}
              >
                {Math.round(summary.limitProgress)}%
              </span>
            </div>

            <div className="h-2 w-full rounded-full bg-pill overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.min(100, Math.max(summary.limitProgress, 2))}%`,
                  backgroundColor:
                    summary.limitStatus === "exceeded"
                      ? "var(--brand-red)"
                      : summary.limitStatus === "warning"
                        ? "var(--warning)"
                        : budget.color,
                }}
              />
            </div>

            <p
              className={`text-[11px] ${
                summary.limitStatus === "exceeded"
                  ? "text-brand-red font-medium"
                  : summary.limitStatus === "warning"
                    ? "text-warning font-medium"
                    : "text-muted"
              }`}
            >
              {summary.limitStatus === "exceeded"
                ? summary.limitSpentArs > summary.spending_limit
                  ? `Superaste el límite por ${formatCurrency(summary.limitSpentArs - summary.spending_limit)}`
                  : "Alcanzaste el 100% del límite configurado"
                : summary.limitStatus === "warning"
                  ? `Alerta (${summary.spending_limit_alert_pct}%): te quedan ${formatCurrency(summary.spending_limit - summary.limitSpentArs)} antes de llegar al límite`
                  : `Te quedan ${formatCurrency(summary.spending_limit - summary.limitSpentArs)} disponibles (alerta al ${summary.spending_limit_alert_pct}%)`}
            </p>
          </div>
        ) : null}

        {/* Dropdown Evolución del precio USD (si hay compras con cotización) */}
        {usdRateStats ? (
          <div className="border-t border-border/80">
            <button
              type="button"
              onClick={() => setUsdStatsOpen((prev) => !prev)}
              aria-expanded={usdStatsOpen}
              className="w-full px-5 py-3 flex items-center justify-between gap-2 text-left hover:bg-pill/40 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-foreground min-w-0">
                <TrendingUp className="h-4 w-4 text-income shrink-0" />
                <span className="truncate">Evolución del dólar pagado</span>
              </span>
              <span className="inline-flex items-center gap-2 shrink-0">
                <span className="text-xs font-semibold tabular-nums text-muted">
                  Prom. {formatCurrency(usdRateStats.weightedAverage)}
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-muted transition-transform duration-200 ${
                    usdStatsOpen ? "rotate-180" : ""
                  }`}
                />
              </span>
            </button>

            <div
              className={`grid transition-[grid-template-rows] duration-200 ease-out ${
                usdStatsOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
              }`}
            >
              <div className="overflow-hidden">
                <div className="px-5 pb-5 pt-1 space-y-4">
                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-background border border-border/80 p-3 text-center">
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-muted">
                        Promedio
                      </p>
                      <p className="mt-0.5 text-sm font-bold tabular-nums text-foreground">
                        {formatCurrency(usdRateStats.weightedAverage)}
                      </p>
                    </div>
                    <div className="border-x border-border/80">
                      <p className="text-[10px] uppercase tracking-wide text-muted">
                        Mínimo
                      </p>
                      <p className="mt-0.5 text-sm font-bold tabular-nums text-income">
                        {formatCurrency(usdRateStats.minRate)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-muted">
                        Máximo
                      </p>
                      <p className="mt-0.5 text-sm font-bold tabular-nums text-brand-red">
                        {formatCurrency(usdRateStats.maxRate)}
                      </p>
                    </div>
                  </div>

                  {usdRateStats.points.length >= 2 ? (
                    usdStatsOpen ? (
                      <UsdRateChart
                        points={usdRateStats.points}
                        color={budget.color}
                      />
                    ) : null
                  ) : (
                    <p className="text-xs text-muted text-center py-1">
                      Registrá al menos 2 compras con cotización para ver el
                      gráfico de variación.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {/* Acciones rápidas */}
        <div className="px-5 py-3.5 border-t border-border/80 flex flex-wrap gap-2">
          {isSubsBudget ? (
            <button
              type="button"
              onClick={openNewSubscriptionModal}
              className="flex-1 sm:flex-none h-10 px-4 rounded-xl bg-foreground text-background text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-ink-soft active:scale-[0.99] transition-all cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 text-brand-red" strokeWidth={2.5} />
              <span>Agregar servicio</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => openNewMovementModal("add_ars")}
            className={`flex-1 sm:flex-none h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.99] transition-all cursor-pointer ${
              isSubsBudget
                ? "bg-pill text-foreground hover:bg-border"
                : "bg-foreground text-background hover:bg-ink-soft"
            }`}
          >
            <ArrowDownLeft
              className={`h-3.5 w-3.5 ${isSubsBudget ? "text-income" : "text-brand-red"}`}
            />
            <span>Destinar pesos</span>
          </button>

          {!isSubsBudget ? (
            <button
              type="button"
              onClick={() => openNewMovementModal("buy_usd")}
              className="flex-1 sm:flex-none h-10 px-4 rounded-xl bg-income-soft text-income text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90 active:scale-[0.99] transition-all cursor-pointer"
            >
              <DollarSign className="h-3.5 w-3.5" />
              <span>Registrar USD</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => openNewExpenseModal()}
            className="flex-1 sm:flex-none h-10 px-4 rounded-xl bg-brand-red-soft text-brand-red text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90 active:scale-[0.99] transition-all cursor-pointer"
          >
            <Receipt className="h-3.5 w-3.5" />
            <span>Registrar gasto</span>
          </button>

          <button
            type="button"
            onClick={() => openNewMovementModal("withdraw_ars")}
            className="h-10 px-3.5 rounded-xl bg-pill text-foreground text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-border transition-colors cursor-pointer"
          >
            <ArrowUpRight className="h-3.5 w-3.5 text-muted" />
            <span>Retirar</span>
          </button>
        </div>
      </section>

      {/* Sección de Servicios (solo para budgets de suscripciones) */}
      {isSubsBudget ? (
        <section aria-label="Servicios de suscripción" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-foreground">
              Servicios ({subscriptions.length})
            </h2>
            <button
              type="button"
              onClick={openNewSubscriptionModal}
              className="h-8 px-3 rounded-xl bg-pill text-xs font-semibold text-foreground inline-flex items-center gap-1.5 hover:bg-border transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Agregar</span>
            </button>
          </div>

          {subActionError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{subActionError}</span>
            </div>
          ) : null}

          {subscriptions.length === 0 ? (
            <div className="rounded-2xl bg-surface border border-border p-8 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-pill text-foreground">
                <Repeat className="h-5 w-5" />
              </div>
              <h3 className="mt-3 text-base font-semibold text-foreground">
                Todavía no cargaste servicios
              </h3>
              <p className="mt-1 mx-auto max-w-sm text-sm text-muted">
                Agregá cada suscripción (Spotify, Netflix, iCloud, ChatGPT...)
                con su monto en pesos o dólares para calcular automáticamente
                cuánto destinás mes a mes.
              </p>
              <button
                type="button"
                onClick={openNewSubscriptionModal}
                className="mt-5 h-10 px-4 rounded-xl bg-foreground text-background text-sm font-medium inline-flex items-center gap-2 hover:bg-ink-soft transition-colors cursor-pointer"
              >
                <Plus className="h-4 w-4 text-brand-red" strokeWidth={2.5} />
                <span>Agregar primer servicio</span>
              </button>
            </div>
          ) : (
            <div className="rounded-2xl bg-surface border border-border divide-y divide-border/80 overflow-hidden">
              {subscriptions.map((sub) => {
                const isPaid = paidSubIdsThisMonth.has(sub.id);
                const isPaying = payingSubId === sub.id && isPending;
                const estArs =
                  sub.currency === "USD" &&
                  subscriptionUsdRate &&
                  subscriptionUsdRate > 0
                    ? Math.round(sub.amount * subscriptionUsdRate * 100) / 100
                    : null;

                return (
                  <div
                    key={sub.id}
                    className={`p-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                      sub.active
                        ? "hover:bg-background/50"
                        : "opacity-55 bg-background/30"
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <span className="text-sm font-semibold text-foreground truncate">
                          {sub.name}
                        </span>

                        {!sub.active ? (
                          <span className="inline-flex items-center rounded-full bg-pill px-2 py-0.5 text-[11px] font-medium text-muted">
                            Pausada
                          </span>
                        ) : isPaid ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-income-soft text-income px-2 py-0.5 text-[11px] font-semibold">
                            <Check className="h-3 w-3" strokeWidth={2.5} />
                            <span>Pagado</span>
                          </span>
                        ) : null}

                        {sub.billing_day ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-pill px-2 py-0.5 text-[11px] font-medium text-muted tabular-nums">
                            <Calendar className="h-3 w-3" />
                            <span>Día {sub.billing_day}</span>
                          </span>
                        ) : null}

                        {sub.payment_method ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-pill px-2 py-0.5 text-[11px] font-medium text-foreground">
                            <PaymentMethodIcon
                              method={sub.payment_method}
                              className="h-3 w-3 text-muted shrink-0"
                            />
                            <span>{sub.payment_method}</span>
                          </span>
                        ) : null}
                      </div>

                      {sub.note ? (
                        <p className="text-xs text-muted truncate">{sub.note}</p>
                      ) : null}
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                      <div className="text-left sm:text-right tabular-nums mr-1">
                        <p className="text-sm sm:text-base font-bold text-foreground">
                          {sub.currency === "USD"
                            ? formatUsd(sub.amount)
                            : formatCurrency(sub.amount)}
                        </p>
                        {estArs !== null ? (
                          <p className="text-[11px] text-muted">
                            ≈ {formatCurrency(estArs)}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-1">
                        {sub.active && !isPaid ? (
                          <button
                            type="button"
                            onClick={() => handlePaySubscription(sub)}
                            disabled={
                              isPending ||
                              (sub.currency === "USD" && !subscriptionUsdRate)
                            }
                            title="Registrar pago de este mes como gasto"
                            className="h-8 px-2.5 rounded-lg bg-foreground text-background text-xs font-semibold inline-flex items-center gap-1 hover:bg-ink-soft transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            {isPaying ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Check className="h-3 w-3" />
                            )}
                            <span>Pagar</span>
                          </button>
                        ) : null}

                        <button
                          type="button"
                          onClick={() => handleToggleSubActive(sub)}
                          disabled={isPending}
                          aria-label={
                            sub.active ? "Pausar servicio" : "Reactivar servicio"
                          }
                          title={sub.active ? "Pausar" : "Reactivar"}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-pill hover:text-foreground transition-colors cursor-pointer"
                        >
                          {sub.active ? (
                            <Pause className="h-3.5 w-3.5" />
                          ) : (
                            <Play className="h-3.5 w-3.5" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => openEditSubscriptionModal(sub)}
                          aria-label={`Editar ${sub.name}`}
                          title="Editar"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-pill hover:text-foreground transition-colors cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => requestDeleteSub(sub)}
                          aria-label={`Eliminar ${sub.name}`}
                          title="Eliminar"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-brand-red-soft hover:text-brand-red transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      {/* Historial unificado (movimientos del budget + gastos vinculados) */}
      <section aria-label="Historial del budget" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-foreground">
            Historial de movimientos
          </h2>
          <span className="text-xs text-muted">
            {totalHistoryCount}{" "}
            {totalHistoryCount === 1 ? "registro" : "registros"}
          </span>
        </div>

        {totalHistoryCount === 0 ? (
          <div className="rounded-2xl bg-surface border border-border p-8 text-center">
            <h3 className="text-base font-semibold text-foreground">
              Sin movimientos todavía
            </h3>
            <p className="mt-1 mx-auto max-w-sm text-sm text-muted">
              Destiná pesos desde tus ingresos o registrá los dólares que ya
              compraste para este budget.
            </p>
            <button
              type="button"
              onClick={() => openNewMovementModal("add_ars")}
              className="mt-5 h-10 px-4 rounded-xl bg-foreground text-background text-sm font-medium inline-flex items-center gap-2 hover:bg-ink-soft transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4 text-brand-red" strokeWidth={2.5} />
              <span>Registrar movimiento</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {historyGroups.map((group) => (
              <div key={group.key} className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                    {group.label}
                  </h3>
                  <span className="text-xs text-muted">
                    {group.items.length}{" "}
                    {group.items.length === 1 ? "registro" : "registros"}
                  </span>
                </div>

                <div className="rounded-2xl bg-surface border border-border divide-y divide-border/80 overflow-hidden">
                  {group.items.map((item) => {
                    if (item.kind === "expense") {
                      const exp = item.expense;
                      const expTitle = getExpenseDisplayTitle(exp);
                      return (
                        <div
                          key={`exp-${exp.id}`}
                          className={`p-4 sm:px-5 flex justify-between gap-3 hover:bg-background/50 transition-colors ${
                            exp.name || exp.note
                              ? "items-start sm:items-center"
                              : "items-center"
                          }`}
                        >
                          <div
                            className={`min-w-0 flex-1 ${
                              exp.name || exp.note ? "space-y-1.5" : ""
                            }`}
                          >
                            {exp.name ? (
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-red-soft text-brand-red"
                                  aria-hidden="true"
                                >
                                  <Receipt className="h-3 w-3" />
                                </span>
                                <span className="text-sm font-semibold text-foreground truncate">
                                  {exp.name}
                                </span>
                              </div>
                            ) : null}

                            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                              {exp.category ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-brand-red-soft text-brand-red px-2.5 py-0.5 text-xs font-semibold">
                                  {exp.name ? (
                                    <Tag className="h-3 w-3" />
                                  ) : (
                                    <Receipt className="h-3 w-3" />
                                  )}
                                  {exp.name
                                    ? exp.category
                                    : `Gasto · ${exp.category}`}
                                </span>
                              ) : null}
                              {exp.payment_method ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-pill px-2.5 py-0.5 text-[11px] font-medium text-foreground">
                                  <PaymentMethodIcon
                                    method={exp.payment_method}
                                    className="h-3 w-3 text-muted shrink-0"
                                  />
                                  <span>{exp.payment_method}</span>
                                </span>
                              ) : null}
                              {exp.installments_count &&
                              exp.installment_amount ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft text-warning px-2.5 py-0.5 text-[11px] font-semibold tabular-nums">
                                  <Layers className="h-3 w-3 shrink-0" />
                                  <span>
                                    {exp.installments_count} cuotas de{" "}
                                    {formatCurrency(exp.installment_amount)}
                                  </span>
                                </span>
                              ) : null}
                              <span className="inline-flex items-center gap-1 text-xs text-muted">
                                <Calendar className="h-3 w-3" />
                                {formatDate(exp.expense_date)}
                              </span>
                            </div>

                            {exp.note ? (
                              <p className="flex items-start gap-1.5 text-xs text-muted pt-0.5">
                                <FileText className="h-3.5 w-3.5 shrink-0 mt-0.5 opacity-70" />
                                <span className="wrap-break-word">
                                  {exp.note}
                                </span>
                              </p>
                            ) : null}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <span className="text-sm sm:text-base font-bold tabular-nums text-brand-red mr-1">
                              −{formatCurrency(exp.amount)}
                            </span>
                            <button
                              type="button"
                              onClick={() => openEditExpenseModal(exp)}
                              aria-label={`Editar gasto ${expTitle}`}
                              title="Editar gasto"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-pill hover:text-foreground transition-colors cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => requestDeleteItem(item)}
                              aria-label={`Eliminar gasto ${expTitle}`}
                              title="Eliminar gasto"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-brand-red-soft hover:text-brand-red transition-colors cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      );
                    }

                    const mov = item.movement;
                    const meta = MOVEMENT_META[mov.type];

                    return (
                      <div
                        key={`mov-${mov.id}`}
                        className={`p-4 sm:px-5 flex justify-between gap-3 hover:bg-background/50 transition-colors ${
                          mov.note
                            ? "items-start sm:items-center"
                            : "items-center"
                        }`}
                      >
                        <div
                          className={`min-w-0 flex-1 ${
                            mov.note ? "space-y-1" : ""
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
                            >
                              {meta.label}
                            </span>
                            {mov.payment_method ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-pill px-2.5 py-0.5 text-[11px] font-medium text-foreground">
                                <PaymentMethodIcon
                                  method={mov.payment_method}
                                  className="h-3 w-3 text-muted shrink-0"
                                />
                                <span>{mov.payment_method}</span>
                              </span>
                            ) : null}
                            <span className="inline-flex items-center gap-1 text-xs text-muted">
                              <Calendar className="h-3 w-3" />
                              {formatDate(mov.movement_date)}
                            </span>
                            {mov.type === "buy_usd" && mov.usd_rate ? (
                              <span className="inline-flex items-center rounded-full bg-pill px-2 py-0.5 text-[11px] font-medium tabular-nums text-foreground">
                                @ {formatCurrency(mov.usd_rate)}
                              </span>
                            ) : null}
                          </div>

                          {mov.note ? (
                            <p className="flex items-start gap-1.5 text-xs text-muted pt-0.5">
                              <FileText className="h-3.5 w-3.5 shrink-0 mt-0.5 opacity-70" />
                              <span className="wrap-break-word">
                                {mov.note}
                              </span>
                            </p>
                          ) : null}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <div className="text-right tabular-nums mr-1">
                            {mov.type === "add_ars" ? (
                              <span className="text-sm sm:text-base font-bold text-income">
                                +{formatCurrency(Number(mov.amount_ars))}
                              </span>
                            ) : null}

                            {mov.type === "withdraw_ars" ? (
                              <span className="text-sm sm:text-base font-bold text-brand-red">
                                −{formatCurrency(Number(mov.amount_ars))}
                              </span>
                            ) : null}

                            {mov.type === "buy_usd" ? (
                              <div className="flex flex-col items-end">
                                <span className="text-sm sm:text-base font-bold text-income">
                                  +{formatUsd(Number(mov.amount_usd))}
                                </span>
                                {Number(mov.amount_ars) > 0 ? (
                                  <span className="text-[11px] font-medium text-muted">
                                    −{formatCurrency(Number(mov.amount_ars))}
                                  </span>
                                ) : null}
                              </div>
                            ) : null}

                            {mov.type === "withdraw_usd" ? (
                              <span className="text-sm sm:text-base font-bold text-brand-red">
                                −{formatUsd(Number(mov.amount_usd))}
                              </span>
                            ) : null}
                          </div>

                          <button
                            type="button"
                            onClick={() => openEditMovementModal(mov)}
                            aria-label="Editar movimiento"
                            title="Editar"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-pill hover:text-foreground transition-colors cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => requestDeleteItem(item)}
                            aria-label="Eliminar movimiento"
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

      <BudgetFormModal
        key={`edit-budget-${editKey}`}
        open={editOpen}
        editingBudget={budget}
        onClose={() => setEditOpen(false)}
      />

      <BudgetMovementModal
        key={`budget-mov-${movementKey}`}
        open={movementOpen}
        budgetId={budget.id}
        budgetName={budget.name}
        initialType={movementType}
        defaultDate={defaultDate}
        availableArsFromIncomes={availableArsFromIncomes}
        currentBudgetArs={summary.allocatedArs}
        currentBudgetUsd={summary.savedUsd}
        monthlyAmount={summary.effectiveMonthlyAmount}
        monthlyCurrency={summary.effectiveMonthlyCurrency}
        existingPaymentMethods={existingPaymentMethods}
        editingMovement={editingMovement}
        onClose={() => setMovementOpen(false)}
      />

      <BudgetSubscriptionModal
        key={`budget-sub-${subModalKey}`}
        open={subModalOpen}
        budgetId={budget.id}
        budgetName={budget.name}
        existingPaymentMethods={existingPaymentMethods}
        subscriptionUsdRate={subscriptionUsdRate}
        subscriptionUsdRateLabel={subscriptionUsdRateLabel}
        editingSubscription={editingSub}
        onClose={() => setSubModalOpen(false)}
      />

      <ConfirmDialog
        open={deleteSubOpen}
        title="Eliminar servicio"
        description={
          subToDelete
            ? `¿Seguro que querés eliminar "${subToDelete.name}" de este budget? Los pagos que ya registraste en tu historial se conservarán.`
            : "¿Seguro que querés eliminar este servicio?"
        }
        confirmLabel="Eliminar"
        loading={isPending}
        onConfirm={confirmDeleteSub}
        onCancel={() => setDeleteSubOpen(false)}
      />

      <MovementFormModal
        key={`budget-exp-${expenseModalKey}`}
        open={expenseModalOpen}
        initialKind="expense"
        defaultDate={expenseDefaultDate}
        defaultBudgetId={budget.id}
        hideKindSwitch
        existingIncomeTags={[]}
        existingExpenseCategories={existingExpenseCategories}
        existingPaymentMethods={existingPaymentMethods}
        budgets={allBudgets}
        editingExpense={editingExpense}
        onClose={() => setExpenseModalOpen(false)}
      />

      <ConfirmDialog
        open={deleteBudgetOpen}
        title={`Eliminar "${budget.name}"`}
        description="¿Seguro que querés eliminar este budget y todo su historial de movimientos? Esta acción no se puede deshacer."
        confirmLabel="Eliminar budget"
        loading={isPending}
        onConfirm={confirmDeleteBudget}
        onCancel={() => setDeleteBudgetOpen(false)}
      />

      <ConfirmDialog
        open={deleteItemOpen}
        title={
          itemToDelete?.kind === "expense"
            ? "Eliminar gasto"
            : "Eliminar movimiento"
        }
        description={
          itemToDelete?.kind === "expense"
            ? `¿Seguro que querés eliminar el gasto "${getExpenseDisplayTitle(itemToDelete.expense)}" por ${formatCurrency(itemToDelete.expense.amount)} del ${formatDate(itemToDelete.date)}?`
            : itemToDelete
              ? `¿Seguro que querés eliminar este movimiento del ${formatDate(itemToDelete.date)}? Los saldos del budget se recalcularán automáticamente.`
              : "¿Seguro que querés eliminar este registro?"
        }
        confirmLabel="Eliminar"
        loading={isPending}
        onConfirm={confirmDeleteItem}
        onCancel={() => setDeleteItemOpen(false)}
      />
    </div>
  );
}
