import {
  getIncomeDisplayTitle,
  normalizeTagKey,
  type Income,
} from "@/lib/incomes";

export interface Expense {
  id: string;
  name: string | null;
  category: string | null;
  amount: number;
  expense_date: string;
  budget_id: string | null;
  subscription_id?: string | null;
  payment_method: string | null;
  installments_count: number | null;
  installment_amount: number | null;
  note: string | null;
  created_at: string;
}

export function getExpenseDisplayTitle(
  expense: Pick<Expense, "name" | "category">
): string {
  return expense.name?.trim() || expense.category?.trim() || "Gasto";
}

export interface ExpenseCategorySummary {
  key: string;
  category: string;
  total: number;
  count: number;
  percentage: number;
}

export type UnifiedMovement =
  | {
      kind: "income";
      id: string;
      date: string;
      created_at: string;
      amount: number;
      name: string | null;
      tag: string | null;
      label: string;
      payment_method: string | null;
      note: string | null;
      income: Income;
    }
  | {
      kind: "expense";
      id: string;
      date: string;
      created_at: string;
      amount: number;
      name: string | null;
      tag: string | null;
      label: string;
      payment_method: string | null;
      installments_count: number | null;
      installment_amount: number | null;
      note: string | null;
      budget_id: string | null;
      expense: Expense;
    };

export interface UnifiedMonthGroup {
  key: string;
  label: string;
  incomesTotal: number;
  expensesTotal: number;
  netTotal: number;
  items: UnifiedMovement[];
}

const MONTH_NAMES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
] as const;

export function summarizeExpensesByCategory(expenses: Expense[]): {
  totalAmount: number;
  categories: ExpenseCategorySummary[];
  topThree: ExpenseCategorySummary[];
} {
  let totalAmount = 0;
  const map = new Map<
    string,
    { category: string; total: number; count: number }
  >();

  for (const expense of expenses) {
    const amount = Number(expense.amount) || 0;
    totalAmount += amount;

    const cleanCat = expense.category?.trim() ?? "";
    if (!cleanCat) continue;

    const key = normalizeTagKey(cleanCat);
    const existing = map.get(key);

    if (existing) {
      existing.total += amount;
      existing.count += 1;
    } else {
      map.set(key, { category: cleanCat, total: amount, count: 1 });
    }
  }

  const categories: ExpenseCategorySummary[] = Array.from(map.entries())
    .map(([key, value]) => ({
      key,
      category: value.category,
      total: value.total,
      count: value.count,
      percentage: totalAmount > 0 ? (value.total / totalAmount) * 100 : 0,
    }))
    .sort((a, b) => b.total - a.total);

  return {
    totalAmount,
    categories,
    topThree: categories.slice(0, 3),
  };
}

export function sumExpensesForMonth(
  expenses: Expense[],
  monthKey: string
): { total: number; count: number } {
  if (!monthKey) return { total: 0, count: 0 };

  let total = 0;
  let count = 0;

  for (const expense of expenses) {
    if (expense.expense_date.startsWith(monthKey)) {
      total += Number(expense.amount) || 0;
      count += 1;
    }
  }

  return { total, count };
}

export function buildUnifiedMovements(
  incomes: Income[],
  expenses: Expense[]
): UnifiedMovement[] {
  const combined: UnifiedMovement[] = [
    ...incomes.map((income) => ({
      kind: "income" as const,
      id: income.id,
      date: income.income_date,
      created_at: income.created_at,
      amount: Number(income.amount) || 0,
      name: income.name?.trim() || null,
      tag: income.tag?.trim() || null,
      label: getIncomeDisplayTitle(income),
      payment_method: income.payment_method ?? null,
      note: income.note,
      income,
    })),
    ...expenses.map((expense) => ({
      kind: "expense" as const,
      id: expense.id,
      date: expense.expense_date,
      created_at: expense.created_at,
      amount: Number(expense.amount) || 0,
      name: expense.name?.trim() || null,
      tag: expense.category?.trim() || null,
      label: getExpenseDisplayTitle(expense),
      payment_method: expense.payment_method ?? null,
      installments_count: expense.installments_count ?? null,
      installment_amount: expense.installment_amount ?? null,
      note: expense.note,
      budget_id: expense.budget_id,
      expense,
    })),
  ];

  combined.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.created_at.localeCompare(a.created_at);
  });

  return combined;
}

export function groupUnifiedMovementsByMonth(
  items: UnifiedMovement[]
): UnifiedMonthGroup[] {
  const map = new Map<string, UnifiedMonthGroup>();

  for (const item of items) {
    const [yearStr, monthStr] = item.date.split("-");
    const year = Number(yearStr);
    const month = Number(monthStr);
    const key = year && month ? `${yearStr}-${monthStr}` : "sin-fecha";
    const label =
      year && month >= 1 && month <= 12
        ? `${MONTH_NAMES[month - 1]} ${year}`
        : "Sin fecha";

    let group = map.get(key);
    if (!group) {
      group = {
        key,
        label,
        incomesTotal: 0,
        expensesTotal: 0,
        netTotal: 0,
        items: [],
      };
      map.set(key, group);
    }

    if (item.kind === "income") {
      group.incomesTotal += item.amount;
      group.netTotal += item.amount;
    } else {
      group.expensesTotal += item.amount;
      group.netTotal -= item.amount;
    }
    group.items.push(item);
  }

  return Array.from(map.values());
}
