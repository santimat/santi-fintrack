import type { Expense } from "@/lib/expenses";
import { normalizeTagKey, type Income } from "@/lib/incomes";
import {
  UNSPECIFIED_PAYMENT_METHOD_KEY,
  UNSPECIFIED_PAYMENT_METHOD_LABEL,
} from "@/lib/payment-methods";

export interface InitialBalance {
  id: string;
  payment_method: string;
  amount: number;
  note: string | null;
  created_at: string;
  updated_at: string;
}

export interface PaymentMethodBalance {
  key: string;
  label: string;
  isUnspecified: boolean;
  initialBalance: InitialBalance | null;
  initialAmount: number;
  incomesTotal: number;
  incomesCount: number;
  expensesTotal: number;
  expensesCount: number;
  currentBalance: number;
  movementsCount: number;
}

export interface PaymentMethodBalancesOverview {
  items: PaymentMethodBalance[];
  totalCurrentBalance: number;
  totalInitialBalance: number;
  totalIncomes: number;
  totalExpenses: number;
  totalPositiveBalance: number;
}

export function computePaymentMethodBalances(
  initialBalances: InitialBalance[],
  incomes: Income[],
  expenses: Expense[]
): PaymentMethodBalancesOverview {
  const map = new Map<string, PaymentMethodBalance>();

  const getOrCreate = (rawMethod: string | null | undefined) => {
    const clean = rawMethod?.trim();
    const isUnspecified = !clean;
    const key = isUnspecified
      ? UNSPECIFIED_PAYMENT_METHOD_KEY
      : normalizeTagKey(clean);
    const label = isUnspecified ? UNSPECIFIED_PAYMENT_METHOD_LABEL : clean;

    let entry = map.get(key);
    if (!entry) {
      entry = {
        key,
        label,
        isUnspecified,
        initialBalance: null,
        initialAmount: 0,
        incomesTotal: 0,
        incomesCount: 0,
        expensesTotal: 0,
        expensesCount: 0,
        currentBalance: 0,
        movementsCount: 0,
      };
      map.set(key, entry);
    }
    return entry;
  };

  let totalInitialBalance = 0;
  for (const ib of initialBalances) {
    const amount = Number(ib.amount) || 0;
    const entry = getOrCreate(ib.payment_method);
    entry.label = ib.payment_method.trim();
    entry.initialBalance = ib;
    entry.initialAmount += amount;
    entry.currentBalance += amount;
    totalInitialBalance += amount;
  }

  let totalIncomes = 0;
  for (const inc of incomes) {
    const amount = Number(inc.amount) || 0;
    const entry = getOrCreate(inc.payment_method);
    entry.incomesTotal += amount;
    entry.incomesCount += 1;
    entry.currentBalance += amount;
    entry.movementsCount += 1;
    totalIncomes += amount;
  }

  let totalExpenses = 0;
  for (const exp of expenses) {
    const amount = Number(exp.amount) || 0;
    const entry = getOrCreate(exp.payment_method);
    entry.expensesTotal += amount;
    entry.expensesCount += 1;
    entry.currentBalance -= amount;
    entry.movementsCount += 1;
    totalExpenses += amount;
  }

  const items = Array.from(map.values()).sort((a, b) => {
    if (a.isUnspecified !== b.isUnspecified) {
      return a.isUnspecified ? 1 : -1;
    }
    if (b.currentBalance !== a.currentBalance) {
      return b.currentBalance - a.currentBalance;
    }
    if (b.movementsCount !== a.movementsCount) {
      return b.movementsCount - a.movementsCount;
    }
    return a.label.localeCompare(b.label, "es-AR");
  });

  const totalCurrentBalance = totalInitialBalance + totalIncomes - totalExpenses;
  const totalPositiveBalance = items.reduce(
    (acc, item) => (item.currentBalance > 0 ? acc + item.currentBalance : acc),
    0
  );

  return {
    items,
    totalCurrentBalance,
    totalInitialBalance,
    totalIncomes,
    totalExpenses,
    totalPositiveBalance,
  };
}
