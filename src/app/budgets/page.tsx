import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { BudgetsView } from "@/components/budgets/BudgetsView";
import type {
  Budget,
  BudgetCurrency,
  BudgetLimitPeriod,
  BudgetMovement,
  BudgetMovementType,
} from "@/lib/budgets";
import { fetchDolarBlue } from "@/lib/dolar";
import { getCurrentArgentinaMonthKey } from "@/lib/format";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Budgets",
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
  await connection();
  const currentMonthKey = getCurrentArgentinaMonthKey();

  if (!isSupabaseConfigured()) {
    return (
      <BudgetsView
        budgets={[]}
        movements={[]}
        totalIncomesArs={0}
        spentByBudgetId={{}}
        spentThisMonthByBudgetId={{}}
        unallocatedExpensesArs={0}
        currentMonthKey={currentMonthKey}
        dolarBlue={null}
      />
    );
  }

  const supabase = await createClient();

  const [budgetsRes, movementsRes, incomesRes, expensesRes, dolarBlue] =
    await Promise.all([
      supabase
        .from("budgets")
        .select(
          "id, name, color, monthly_amount, monthly_currency, goal_amount, goal_currency, spending_limit, spending_limit_period, spending_limit_alert_pct, note, created_at"
        )
        .order("created_at", { ascending: false }),
      supabase
        .from("budget_movements")
        .select(
          "id, budget_id, type, amount_ars, amount_usd, usd_rate, movement_date, payment_method, note, created_at"
        )
        .order("movement_date", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase.from("incomes").select("amount"),
      supabase.from("expenses").select("amount, budget_id, expense_date"),
      fetchDolarBlue(),
    ]);

  const budgets: Budget[] = (budgetsRes.data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    color: row.color,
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
    note: row.note,
    created_at: row.created_at,
  }));

  const totalIncomesArs = (incomesRes.data ?? []).reduce(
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

  return (
    <BudgetsView
      budgets={budgets}
      movements={movements}
      totalIncomesArs={totalIncomesArs}
      spentByBudgetId={spentByBudgetId}
      spentThisMonthByBudgetId={spentThisMonthByBudgetId}
      unallocatedExpensesArs={unallocatedExpensesArs}
      currentMonthKey={currentMonthKey}
      dolarBlue={dolarBlue}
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
