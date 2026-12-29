import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BudgetDetailView } from "@/components/budgets/BudgetDetailView";
import {
  computeAllBudgetsBalances,
  parseBudgetKind,
  type Budget,
  type BudgetCurrency,
  type BudgetLimitPeriod,
  type BudgetMovement,
  type BudgetMovementType,
  type BudgetSubscription,
} from "@/lib/budgets";
import { fetchBudgetDollarRates } from "@/lib/dolar";
import {
  summarizeExpensesByCategory,
  type Expense,
} from "@/lib/expenses";
import {
  getCurrentArgentinaMonthKey,
  getTodayArgentinaIsoDate,
} from "@/lib/format";
import type {
  BudgetInstallment,
  BudgetInstallmentPayment,
} from "@/lib/installments";
import { collectUsedPaymentMethods } from "@/lib/payment-methods";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

interface BudgetDetailPageProps {
  params: Promise<{ id: string }>;
}

export const metadata: Metadata = {
  title: "Detalle de Reserva",
};

function BudgetDetailSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="h-4 w-28 rounded bg-pill animate-pulse" />
        <div className="h-8 w-48 rounded-lg bg-pill animate-pulse" />
      </div>
      <div className="h-44 rounded-2xl bg-surface border border-border animate-pulse" />
    </div>
  );
}

async function BudgetDetailContent({ id }: { id: string }) {
  "use cache: private";
  cacheLife("minutes");

  const currentMonthKey = getCurrentArgentinaMonthKey();
  const todayIso = getTodayArgentinaIsoDate();

  if (!isSupabaseConfigured()) {
    notFound();
  }

  const supabase = await createClient();

  const [
    budgetsRes,
    allMovementsRes,
    allSubscriptionsRes,
    allInstallmentsRes,
    allInstallmentPaymentsRes,
    initialBalancesRes,
    incomesRes,
    expensesRes,
    dollarRates,
  ] = await Promise.all([
    supabase
      .from("budgets")
      .select(
        "id, name, color, kind, monthly_amount, monthly_currency, goal_amount, goal_currency, spending_limit, spending_limit_period, spending_limit_alert_pct, payment_method, note, created_at"
      )
      .order("created_at", { ascending: false }),
    supabase
      .from("budget_movements")
      .select(
        "id, budget_id, type, amount_ars, amount_usd, usd_rate, movement_date, payment_method, source_payment_method, affects_balance, note, created_at"
      )
      .order("movement_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("budget_subscriptions")
      .select(
        "id, budget_id, name, amount, currency, billing_day, billing_reminder_enabled, billing_reminder_days_before, payment_method, active, is_trial, trial_started_at, trial_ends_at, trial_reminder_enabled, trial_reminder_days_before, note, created_at"
      )
      .order("billing_day", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("budget_installments")
      .select(
        "id, budget_id, name, installments_count, installment_amount, total_amount, currency, due_day, reminder_enabled, reminder_days_before, payment_method, note, created_at"
      )
      .order("due_day", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("budget_installment_payments")
      .select(
        "id, installment_id, installment_number, paid_at, expense_id, created_at"
      )
      .order("installment_number", { ascending: true }),
    supabase.from("initial_balances").select("amount, currency, payment_method"),
    supabase.from("incomes").select("amount, payment_method"),
    supabase
      .from("expenses")
      .select(
        "id, name, category, amount, expense_date, budget_id, subscription_id, payment_method, installments_count, installment_amount, note, created_at"
      )
      .order("expense_date", { ascending: false })
      .order("created_at", { ascending: false }),
    fetchBudgetDollarRates(),
  ]);

  const { dolarBlue, dolarTarjeta } = dollarRates;
  const subscriptionUsdRate =
    dolarTarjeta?.venta ?? dolarBlue?.venta ?? null;
  const subscriptionUsdRateLabel = dolarTarjeta
    ? "Dólar Tarjeta"
    : dolarBlue
      ? "Dólar Blue"
      : null;

  const allBudgets: Budget[] = (budgetsRes.data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    color: row.color,
    kind: parseBudgetKind(row.kind),
    monthly_amount:
      row.monthly_amount !== null ? Number(row.monthly_amount) : null,
    monthly_currency: (row.monthly_currency === "USD"
      ? "USD"
      : "ARS") as BudgetCurrency,
    goal_amount: row.goal_amount !== null ? Number(row.goal_amount) : null,
    goal_currency: (row.goal_currency === "USD" ? "USD" : "ARS") as BudgetCurrency,
    spending_limit:
      row.spending_limit !== null ? Number(row.spending_limit) : null,
    spending_limit_period: (row.spending_limit_period === "total"
      ? "total"
      : "monthly") as BudgetLimitPeriod,
    spending_limit_alert_pct:
      row.spending_limit_alert_pct !== null
        ? Number(row.spending_limit_alert_pct)
        : 80,
    payment_method: row.payment_method ?? null,
    note: row.note,
    created_at: row.created_at,
  }));

  const budget = allBudgets.find((b) => b.id === id);
  if (!budget) {
    notFound();
  }

  const allMovements: BudgetMovement[] = (allMovementsRes.data ?? []).map(
    (row) => ({
      id: row.id,
      budget_id: row.budget_id,
      type: row.type as BudgetMovementType,
      amount_ars: Number(row.amount_ars),
      amount_usd: Number(row.amount_usd),
      usd_rate: row.usd_rate !== null ? Number(row.usd_rate) : null,
      movement_date: row.movement_date,
      payment_method: row.payment_method ?? null,
      source_payment_method: row.source_payment_method ?? null,
      affects_balance: row.affects_balance !== false,
      note: row.note,
      created_at: row.created_at,
    })
  );

  const allSubscriptions: BudgetSubscription[] = (
    allSubscriptionsRes.data ?? []
  ).map((row) => ({
    id: row.id,
    budget_id: row.budget_id,
    name: row.name,
    amount: Number(row.amount),
    currency: (row.currency === "USD" ? "USD" : "ARS") as BudgetCurrency,
    billing_day: row.billing_day !== null ? Number(row.billing_day) : null,
    billing_reminder_enabled: Boolean(row.billing_reminder_enabled),
    billing_reminder_days_before:
      row.billing_reminder_days_before !== null &&
      row.billing_reminder_days_before !== undefined
        ? Number(row.billing_reminder_days_before)
        : 3,
    payment_method: row.payment_method ?? null,
    active: Boolean(row.active),
    is_trial: Boolean(row.is_trial),
    trial_started_at: row.trial_started_at ?? null,
    trial_ends_at: row.trial_ends_at ?? null,
    trial_reminder_enabled: Boolean(row.trial_reminder_enabled),
    trial_reminder_days_before:
      row.trial_reminder_days_before !== null &&
      row.trial_reminder_days_before !== undefined
        ? Number(row.trial_reminder_days_before)
        : 3,
    note: row.note,
    created_at: row.created_at,
  }));

  const allInstallments: BudgetInstallment[] = (
    allInstallmentsRes.data ?? []
  ).map((row) => ({
    id: row.id,
    budget_id: row.budget_id,
    name: row.name,
    installments_count: Number(row.installments_count),
    installment_amount: Number(row.installment_amount),
    total_amount: Number(row.total_amount),
    currency: (row.currency === "USD" ? "USD" : "ARS") as BudgetCurrency,
    due_day: row.due_day !== null ? Number(row.due_day) : null,
    reminder_enabled: Boolean(row.reminder_enabled),
    reminder_days_before:
      row.reminder_days_before !== null ? Number(row.reminder_days_before) : 3,
    payment_method: row.payment_method ?? null,
    note: row.note ?? null,
    created_at: row.created_at,
  }));

  const allInstallmentPayments: BudgetInstallmentPayment[] = (
    allInstallmentPaymentsRes.data ?? []
  ).map((row) => ({
    id: row.id,
    installment_id: row.installment_id,
    installment_number: Number(row.installment_number),
    paid_at: row.paid_at,
    expense_id: row.expense_id ?? null,
    created_at: row.created_at,
  }));

  const budgetMovements = allMovements.filter((m) => m.budget_id === budget.id);
  const budgetSubscriptions = allSubscriptions.filter(
    (s) => s.budget_id === budget.id
  );
  const budgetInstallments = allInstallments.filter(
    (i) => i.budget_id === budget.id
  );
  const budgetInstallmentIds = new Set(budgetInstallments.map((i) => i.id));
  const budgetInstallmentPayments = allInstallmentPayments.filter((p) =>
    budgetInstallmentIds.has(p.installment_id)
  );

  let totalCommittedArs = 0;
  for (const mov of allMovements) {
    if (mov.type === "add_ars") totalCommittedArs += mov.amount_ars;
    if (mov.type === "withdraw_ars") totalCommittedArs -= mov.amount_ars;
  }

  let spentFromThisBudget = 0;
  let spentThisMonthFromThisBudget = 0;
  let unallocatedExpensesArs = 0;
  const spentByBudgetId: Record<string, number> = {};
  const spentThisMonthByBudgetId: Record<string, number> = {};
  const allExpenses: Expense[] = [];
  const budgetExpenses: Expense[] = [];

  for (const row of expensesRes.data ?? []) {
    const amount = Number(row.amount) || 0;
    const mapped: Expense = {
      id: row.id,
      name: row.name ?? null,
      category: row.category ?? null,
      amount,
      expense_date: row.expense_date,
      budget_id: row.budget_id,
      subscription_id: row.subscription_id ?? null,
      payment_method: row.payment_method ?? null,
      installments_count:
        row.installments_count !== null ? Number(row.installments_count) : null,
      installment_amount:
        row.installment_amount !== null ? Number(row.installment_amount) : null,
      note: row.note,
      created_at: row.created_at,
    };
    allExpenses.push(mapped);

    const isCurrentMonth =
      Boolean(currentMonthKey) && row.expense_date.startsWith(currentMonthKey);

    if (row.budget_id) {
      spentByBudgetId[row.budget_id] =
        (spentByBudgetId[row.budget_id] ?? 0) + amount;
      if (isCurrentMonth) {
        spentThisMonthByBudgetId[row.budget_id] =
          (spentThisMonthByBudgetId[row.budget_id] ?? 0) + amount;
      }
      if (row.budget_id === budget.id) {
        spentFromThisBudget += amount;
        if (isCurrentMonth) {
          spentThisMonthFromThisBudget += amount;
        }
        budgetExpenses.push(mapped);
      }
    } else {
      unallocatedExpensesArs += amount;
    }
  }

  const { budgetsWithBalances } = computeAllBudgetsBalances(
    allBudgets,
    allMovements,
    spentByBudgetId,
    spentThisMonthByBudgetId,
    currentMonthKey,
    allSubscriptions,
    subscriptionUsdRate,
    allInstallments,
    allInstallmentPayments,
    todayIso
  );

  const existingExpenseCategories = summarizeExpensesByCategory(
    allExpenses
  ).categories.map((c) => c.category);

  const existingPaymentMethods = collectUsedPaymentMethods(
    (initialBalancesRes.data ?? []).map((r) => ({
      payment_method: r.payment_method ?? null,
    })),
    (incomesRes.data ?? []).map((r) => ({
      payment_method: r.payment_method ?? null,
    })),
    allExpenses,
    allBudgets,
    allMovements,
    allSubscriptions,
    allInstallments
  );

  const totalInitialBalancesArs = (initialBalancesRes.data ?? []).reduce(
    (acc, row) =>
      row.currency === "USD" ? acc : acc + (Number(row.amount) || 0),
    0
  );

  const totalIncomesArs =
    totalInitialBalancesArs +
    (incomesRes.data ?? []).reduce(
      (acc, row) => acc + (Number(row.amount) || 0),
      0
    );

  return (
    <BudgetDetailView
      budget={budget}
      allBudgets={budgetsWithBalances}
      movements={budgetMovements}
      subscriptions={budgetSubscriptions}
      installments={budgetInstallments}
      installmentPayments={budgetInstallmentPayments}
      expenses={budgetExpenses}
      existingExpenseCategories={existingExpenseCategories}
      existingPaymentMethods={existingPaymentMethods}
      spentFromBudgetArs={spentFromThisBudget}
      spentThisMonthFromBudgetArs={spentThisMonthFromThisBudget}
      currentMonthKey={currentMonthKey}
      todayIso={todayIso}
      availableArsFromIncomes={
        totalIncomesArs - totalCommittedArs - unallocatedExpensesArs
      }
      dolarBlue={dolarBlue}
      subscriptionUsdRate={subscriptionUsdRate}
      subscriptionUsdRateLabel={subscriptionUsdRateLabel}
    />
  );
}

async function BudgetDetailLoader({ params }: BudgetDetailPageProps) {
  const { id } = await params;
  return <BudgetDetailContent id={id} />;
}

export default function BudgetDetailPage({ params }: BudgetDetailPageProps) {
  return (
    <Suspense fallback={<BudgetDetailSkeleton />}>
      <BudgetDetailLoader params={params} />
    </Suspense>
  );
}
