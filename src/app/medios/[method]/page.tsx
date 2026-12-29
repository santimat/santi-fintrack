import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import {
  PaymentMethodDetailView,
  type MethodDetailTab,
} from "@/components/movements/PaymentMethodDetailView";
import {
  computeAllBudgetsBalances,
  parseBudgetKind,
  type Budget,
  type BudgetCurrency,
  type BudgetLimitPeriod,
  type BudgetMovement,
  type BudgetMovementType,
} from "@/lib/budgets";
import {
  summarizeExpensesByCategory,
  type Expense,
} from "@/lib/expenses";
import { getCurrentArgentinaMonthKey } from "@/lib/format";
import {
  normalizeTagKey,
  summarizeIncomesByTag,
  type Income,
} from "@/lib/incomes";
import type { InitialBalance } from "@/lib/initial-balances";
import {
  collectUsedPaymentMethods,
  getPaymentMethodKey,
  UNSPECIFIED_PAYMENT_METHOD_KEY,
  UNSPECIFIED_PAYMENT_METHOD_LABEL,
} from "@/lib/payment-methods";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

interface MethodPageProps {
  params: Promise<{ method: string }>;
  searchParams: Promise<{ tab?: string }>;
}

function parseInitialTab(raw?: string): MethodDetailTab {
  if (raw === "expense") return "expense";
  if (raw === "income") return "income";
  return "all";
}

export async function generateMetadata({
  params,
}: MethodPageProps): Promise<Metadata> {
  const { method } = await params;
  const decoded = decodeURIComponent(method).trim();
  const label =
    decoded === UNSPECIFIED_PAYMENT_METHOD_KEY
      ? UNSPECIFIED_PAYMENT_METHOD_LABEL
      : decoded;
  return {
    title: `Medio · ${label}`,
  };
}

function MethodDetailSkeleton() {
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <div className="h-4 w-28 rounded bg-pill animate-pulse" />
        <div className="h-8 w-48 rounded-lg bg-pill animate-pulse" />
      </div>
      <div className="h-28 rounded-2xl bg-surface border border-border animate-pulse" />
      <div className="h-48 rounded-2xl bg-surface border border-border animate-pulse" />
    </div>
  );
}

async function MethodDetailContent({
  decodedMethod,
  initialTab,
}: {
  decodedMethod: string;
  initialTab: MethodDetailTab;
}) {
  "use cache: private";
  cacheLife("minutes");

  const isUnspecified =
    decodedMethod === UNSPECIFIED_PAYMENT_METHOD_KEY ||
    normalizeTagKey(decodedMethod) ===
      normalizeTagKey(UNSPECIFIED_PAYMENT_METHOD_LABEL);
  const targetKey = isUnspecified
    ? UNSPECIFIED_PAYMENT_METHOD_KEY
    : normalizeTagKey(decodedMethod);
  const currentMonthKey = getCurrentArgentinaMonthKey();

  if (!isSupabaseConfigured()) {
    return (
      <PaymentMethodDetailView
        methodName={
          isUnspecified ? UNSPECIFIED_PAYMENT_METHOD_LABEL : decodedMethod
        }
        isUnspecified={isUnspecified}
        initialTab={initialTab}
        initialBalance={null}
        initialBalanceUsd={null}
        allInitialBalances={[]}
        incomes={[]}
        expenses={[]}
        budgets={[]}
        budgetMovements={[]}
        existingIncomeTags={[]}
        existingExpenseCategories={[]}
        existingPaymentMethods={[]}
      />
    );
  }

  const supabase = await createClient();

  const [initialBalancesRes, incomesRes, expensesRes, budgetsRes, movementsRes] =
    await Promise.all([
      supabase
        .from("initial_balances")
        .select("id, payment_method, amount, currency, note, created_at, updated_at")
        .order("created_at", { ascending: false }),
      supabase
        .from("incomes")
        .select(
          "id, name, tag, amount, income_date, payment_method, note, created_at"
        )
        .order("income_date", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("expenses")
        .select(
          "id, name, category, amount, expense_date, budget_id, payment_method, installments_count, installment_amount, note, created_at"
        )
        .order("expense_date", { ascending: false })
        .order("created_at", { ascending: false }),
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
    ]);

  const allInitialBalances: InitialBalance[] = (
    initialBalancesRes.data ?? []
  ).map((row) => ({
    id: row.id,
    payment_method: row.payment_method,
    amount: Number(row.amount),
    currency: (row.currency === "USD" ? "USD" : "ARS") as BudgetCurrency,
    note: row.note ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }));

  const allIncomes: Income[] = (incomesRes.data ?? []).map((row) => ({
    id: row.id,
    name: row.name ?? null,
    tag: row.tag ?? null,
    amount: Number(row.amount),
    income_date: row.income_date,
    payment_method: row.payment_method ?? null,
    note: row.note,
    created_at: row.created_at,
  }));

  const allExpenses: Expense[] = (expensesRes.data ?? []).map((row) => ({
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
  for (const exp of allExpenses) {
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

  const matchingInitialBalance = isUnspecified
    ? null
    : (allInitialBalances.find(
        (b) =>
          normalizeTagKey(b.payment_method) === targetKey &&
          b.currency !== "USD"
      ) ?? null);

  const matchingInitialBalanceUsd = isUnspecified
    ? null
    : (allInitialBalances.find(
        (b) =>
          normalizeTagKey(b.payment_method) === targetKey &&
          b.currency === "USD"
      ) ?? null);

  const matchingIncomes = allIncomes.filter(
    (inc) => getPaymentMethodKey(inc.payment_method) === targetKey
  );
  const matchingExpenses = allExpenses.filter(
    (exp) => getPaymentMethodKey(exp.payment_method) === targetKey
  );
  const matchingBudgetMovements = isUnspecified
    ? []
    : budgetMovements.filter(
        (mov) =>
          (Boolean(mov.payment_method?.trim()) &&
            getPaymentMethodKey(mov.payment_method) === targetKey) ||
          (Boolean(mov.source_payment_method?.trim()) &&
            getPaymentMethodKey(mov.source_payment_method) === targetKey)
      );

  const displayName = isUnspecified
    ? UNSPECIFIED_PAYMENT_METHOD_LABEL
    : matchingInitialBalance?.payment_method ??
      matchingInitialBalanceUsd?.payment_method ??
      matchingIncomes[0]?.payment_method?.trim() ??
      matchingExpenses[0]?.payment_method?.trim() ??
      matchingBudgetMovements[0]?.payment_method?.trim() ??
      matchingBudgetMovements[0]?.source_payment_method?.trim() ??
      decodedMethod;

  const existingIncomeTags = summarizeIncomesByTag(allIncomes).tags.map(
    (t) => t.tag
  );
  const existingExpenseCategories = summarizeExpensesByCategory(
    allExpenses
  ).categories.map((c) => c.category);
  const existingPaymentMethods = collectUsedPaymentMethods(
    allInitialBalances,
    allIncomes,
    allExpenses
  );

  return (
    <PaymentMethodDetailView
      methodName={displayName}
      isUnspecified={isUnspecified}
      initialTab={initialTab}
      initialBalance={matchingInitialBalance}
      initialBalanceUsd={matchingInitialBalanceUsd}
      allInitialBalances={allInitialBalances}
      incomes={matchingIncomes}
      expenses={matchingExpenses}
      budgets={budgetsWithBalances}
      budgetMovements={matchingBudgetMovements}
      existingIncomeTags={existingIncomeTags}
      existingExpenseCategories={existingExpenseCategories}
      existingPaymentMethods={existingPaymentMethods}
    />
  );
}

async function MethodDetailLoader({ params, searchParams }: MethodPageProps) {
  const [{ method }, sp] = await Promise.all([params, searchParams]);
  const decodedMethod = decodeURIComponent(method).trim();
  const initialTab = parseInitialTab(sp.tab);
  return (
    <MethodDetailContent
      decodedMethod={decodedMethod}
      initialTab={initialTab}
    />
  );
}

export default function PaymentMethodDetailPage({
  params,
  searchParams,
}: MethodPageProps) {
  return (
    <Suspense fallback={<MethodDetailSkeleton />}>
      <MethodDetailLoader params={params} searchParams={searchParams} />
    </Suspense>
  );
}
