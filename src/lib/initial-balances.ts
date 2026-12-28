import type { BudgetMovement } from "@/lib/budgets";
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

function toArgentinaIsoDateFromTimestamp(timestamp: string): string | null {
  const dt = new Date(timestamp);
  if (Number.isNaN(dt.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(dt);
  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;
  return year && month && day ? `${year}-${month}-${day}` : null;
}

/**
 * Un gasto solo descuenta del balance de un medio de pago si ese medio ya tiene
 * un balance inicial y el gasto no fue registrado ni fechado antes de crearlo.
 */
export function shouldExpenseAffectBalance(
  expense: Pick<Expense, "expense_date" | "created_at">,
  initialBalance: Pick<InitialBalance, "created_at"> | null
): boolean {
  if (!initialBalance) return false;

  const expCreatedMs = Date.parse(expense.created_at);
  const ibCreatedMs = Date.parse(initialBalance.created_at);
  if (Number.isFinite(expCreatedMs) && Number.isFinite(ibCreatedMs)) {
    if (expCreatedMs < ibCreatedMs) return false;
  }

  const ibDate = toArgentinaIsoDateFromTimestamp(initialBalance.created_at);
  if (ibDate && expense.expense_date && expense.expense_date < ibDate) {
    return false;
  }

  return true;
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
  reservesNetTotal: number;
  reservesCount: number;
  currentBalance: number;
  movementsCount: number;
}

export interface PaymentMethodBalancesOverview {
  items: PaymentMethodBalance[];
  totalCurrentBalance: number;
  totalInitialBalance: number;
  totalIncomes: number;
  totalExpenses: number;
  totalReservesNet: number;
  totalPositiveBalance: number;
}

export function computePaymentMethodBalances(
  initialBalances: InitialBalance[],
  incomes: Income[],
  expenses: Expense[],
  budgetMovements: BudgetMovement[] = []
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
        reservesNetTotal: 0,
        reservesCount: 0,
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
    entry.movementsCount += 1;

    if (shouldExpenseAffectBalance(exp, entry.initialBalance)) {
      entry.expensesTotal += amount;
      entry.expensesCount += 1;
      entry.currentBalance -= amount;
      totalExpenses += amount;
    }
  }

  let totalReservesNet = 0;
  for (const mov of budgetMovements) {
    const cleanMethod = mov.payment_method?.trim();
    if (!cleanMethod) continue;
    const amountArs = Number(mov.amount_ars) || 0;
    if (amountArs <= 0) continue;

    let delta = 0;
    if (mov.type === "add_ars") {
      delta = amountArs;
    } else if (mov.type === "withdraw_ars") {
      delta = -amountArs;
    } else {
      continue;
    }

    const entry = getOrCreate(cleanMethod);
    entry.reservesNetTotal += delta;
    entry.reservesCount += 1;
    entry.currentBalance += delta;
    entry.movementsCount += 1;
    totalReservesNet += delta;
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

  const totalCurrentBalance =
    totalInitialBalance + totalIncomes - totalExpenses + totalReservesNet;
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
    totalReservesNet,
    totalPositiveBalance,
  };
}
