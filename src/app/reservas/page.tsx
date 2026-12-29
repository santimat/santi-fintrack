import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { BudgetsView } from "@/components/budgets/BudgetsView";
import {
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

export const metadata: Metadata = {
  title: "Reservas",
};

function BudgetsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="h-32 rounded-2xl bg-surface border border-border animate-pulse" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="h-44 rounded-2xl bg-surface border border-border animate-pulse" />
        <div className="h-44 rounded-2xl bg-surface border border-border animate-pulse" />
      </div>
    </div>
  );
}

async function BudgetsLoader() {
  "use cache: private";
  cacheLife("minutes");

  const currentMonthKey = getCurrentArgentinaMonthKey();
  const todayIso = getTodayArgentinaIsoDate();

  if (!isSupabaseConfigured()) {
    return (
      <BudgetsView
        budgets={[]}
        movements={[]}
        subscriptions={[]}
        installments={[]}
        installmentPayments={[]}
        totalIncomesArs={0}
        spentByBudgetId={{}}
        spentThisMonthByBudgetId={{}}
        unallocatedExpensesArs={0}
        existingPaymentMethods={[]}
        currentMonthKey={currentMonthKey}
        todayIso={todayIso}
        dolarBlue={null}
        subscriptionUsdRate={null}
      />
    );
  }

  const supabase = await createClient();

  const [
    budgetsRes,
    movementsRes,
    subscriptionsRes,
    installmentsRes,
    installmentPaymentsRes,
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
    supabase.from("expenses").select("amount, budget_id, expense_date"),
    fetchBudgetDollarRates(),
  ]);

  const { dolarBlue, dolarTarjeta } = dollarRates;
  const subscriptionUsdRate =
    dolarTarjeta?.venta ?? dolarBlue?.venta ?? null;

  const budgets: Budget[] = (budgetsRes.data ?? []).map((row) => ({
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

  const movements: BudgetMovement[] = (movementsRes.data ?? []).map((row) => ({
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
  }));

  const subscriptions: BudgetSubscription[] = (
    subscriptionsRes.data ?? []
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

  const installments: BudgetInstallment[] = (
    installmentsRes.data ?? []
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

  const installmentPayments: BudgetInstallmentPayment[] = (
    installmentPaymentsRes.data ?? []
  ).map((row) => ({
    id: row.id,
    installment_id: row.installment_id,
    installment_number: Number(row.installment_number),
    paid_at: row.paid_at,
    expense_id: row.expense_id ?? null,
    created_at: row.created_at,
  }));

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

  const spentByBudgetId: Record<string, number> = {};
  const spentThisMonthByBudgetId: Record<string, number> = {};
  let unallocatedExpensesArs = 0;

  for (const row of expensesRes.data ?? []) {
    const amount = Number(row.amount) || 0;
    if (row.budget_id) {
      spentByBudgetId[row.budget_id] =
        (spentByBudgetId[row.budget_id] ?? 0) + amount;
      if (currentMonthKey && row.expense_date.startsWith(currentMonthKey)) {
        spentThisMonthByBudgetId[row.budget_id] =
          (spentThisMonthByBudgetId[row.budget_id] ?? 0) + amount;
      }
    } else {
      unallocatedExpensesArs += amount;
    }
  }

  const existingPaymentMethods = collectUsedPaymentMethods(
    (initialBalancesRes.data ?? []).map((r) => ({
      payment_method: r.payment_method ?? null,
    })),
    (incomesRes.data ?? []).map((r) => ({
      payment_method: r.payment_method ?? null,
    })),
    budgets,
    movements,
    subscriptions,
    installments
  );

  return (
    <BudgetsView
      budgets={budgets}
      movements={movements}
      subscriptions={subscriptions}
      installments={installments}
      installmentPayments={installmentPayments}
      totalIncomesArs={totalIncomesArs}
      spentByBudgetId={spentByBudgetId}
      spentThisMonthByBudgetId={spentThisMonthByBudgetId}
      unallocatedExpensesArs={unallocatedExpensesArs}
      existingPaymentMethods={existingPaymentMethods}
      currentMonthKey={currentMonthKey}
      todayIso={todayIso}
      dolarBlue={dolarBlue}
      subscriptionUsdRate={subscriptionUsdRate}
    />
  );
}

export default function BudgetsPage() {
  return (
    <Suspense fallback={<BudgetsSkeleton />}>
      <BudgetsLoader />
    </Suspense>
  );
}
