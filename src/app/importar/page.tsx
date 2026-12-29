import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { CsvImportView } from "@/components/import/CsvImportView";
import {
  computeAllBudgetsBalances,
  parseBudgetKind,
  type Budget,
  type BudgetCurrency,
  type BudgetLimitPeriod,
  type BudgetMovement,
  type BudgetMovementType,
} from "@/lib/budgets";
import type { ExistingMovementSignature } from "@/lib/csv-import";
import { summarizeExpensesByCategory, type Expense } from "@/lib/expenses";
import { getCurrentArgentinaMonthKey } from "@/lib/format";
import { summarizeIncomesByTag, type Income } from "@/lib/incomes";
import { collectUsedPaymentMethods } from "@/lib/payment-methods";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Importar CSV",
};

function ImportSkeleton() {
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <div className="h-4 w-28 rounded bg-pill animate-pulse" />
        <div className="h-8 w-64 rounded-lg bg-pill animate-pulse" />
      </div>
      <div className="h-56 rounded-2xl bg-surface border border-border animate-pulse" />
    </div>
  );
}

async function ImportLoader() {
  "use cache: private";
  cacheLife("minutes");

  const currentMonthKey = getCurrentArgentinaMonthKey();

  if (!isSupabaseConfigured()) {
    return (
      <CsvImportView
        existingIncomeTags={[]}
        existingExpenseCategories={[]}
        existingPaymentMethods={[]}
        existingSignatures={[]}
        budgets={[]}
      />
    );
  }

  const supabase = await createClient();

  const [incomesRes, expensesRes, budgetsRes, movementsRes] = await Promise.all(
    [
      supabase
        .from("incomes")
        .select(
          "id, name, tag, amount, income_date, payment_method, note, created_at"
        ),
      supabase
        .from("expenses")
        .select(
          "id, name, category, amount, expense_date, budget_id, payment_method, installments_count, installment_amount, note, created_at"
        ),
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
        ),
    ]
  );

  const incomes: Income[] = (incomesRes.data ?? []).map((row) => ({
    id: row.id,
    name: row.name ?? null,
    tag: row.tag ?? null,
    amount: Number(row.amount),
    income_date: row.income_date,
    payment_method: row.payment_method ?? null,
    note: row.note,
    created_at: row.created_at,
  }));

  const expenses: Expense[] = (expensesRes.data ?? []).map((row) => ({
    id: row.id,
    name: row.name ?? null,
    category: row.category ?? null,
    amount: Number(row.amount),
    expense_date: row.expense_date,
    budget_id: row.budget_id,
    payment_method: row.payment_method ?? null,
    installments_count:
      row.installments_count !== null ? Number(row.installments_count) : null,
    installment_amount:
      row.installment_amount !== null ? Number(row.installment_amount) : null,
    note: row.note,
    created_at: row.created_at,
  }));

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

  const budgetMovements: BudgetMovement[] = (movementsRes.data ?? []).map(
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

  const spentByBudgetId: Record<string, number> = {};
  const spentThisMonthByBudgetId: Record<string, number> = {};
  for (const exp of expenses) {
    if (exp.budget_id) {
      spentByBudgetId[exp.budget_id] =
        (spentByBudgetId[exp.budget_id] ?? 0) + exp.amount;
      if (currentMonthKey && exp.expense_date.startsWith(currentMonthKey)) {
        spentThisMonthByBudgetId[exp.budget_id] =
          (spentThisMonthByBudgetId[exp.budget_id] ?? 0) + exp.amount;
      }
    }
  }

  const { budgetsWithBalances } = computeAllBudgetsBalances(
    budgets,
    budgetMovements,
    spentByBudgetId,
    spentThisMonthByBudgetId,
    currentMonthKey
  );

  const existingIncomeTags = summarizeIncomesByTag(incomes).tags.map(
    (t) => t.tag
  );
  const existingExpenseCategories = summarizeExpensesByCategory(
    expenses
  ).categories.map((c) => c.category);
  const existingPaymentMethods = collectUsedPaymentMethods(
    incomes,
    expenses,
    budgetMovements
  );

  const existingSignatures: ExistingMovementSignature[] = [
    ...incomes.map((i) => ({
      kind: "income" as const,
      date: i.income_date,
      amount: i.amount,
    })),
    ...expenses.map((e) => ({
      kind: "expense" as const,
      date: e.expense_date,
      amount: e.amount,
    })),
  ];

  return (
    <CsvImportView
      existingIncomeTags={existingIncomeTags}
      existingExpenseCategories={existingExpenseCategories}
      existingPaymentMethods={existingPaymentMethods}
      existingSignatures={existingSignatures}
      budgets={budgetsWithBalances}
    />
  );
}

export default function ImportarPage() {
  return (
    <Suspense fallback={<ImportSkeleton />}>
      <ImportLoader />
    </Suspense>
  );
}
