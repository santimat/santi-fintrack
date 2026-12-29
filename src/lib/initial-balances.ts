import type { BudgetCurrency, BudgetMovement } from "@/lib/budgets";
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
  currency: BudgetCurrency;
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

/**
 * Un movimiento de reserva impacta en el balance del medio solo si el usuario
 * mantuvo activada la opción `affects_balance` (por defecto true).
 */
export function shouldBudgetMovementAffectBalance(
  movement: Pick<BudgetMovement, "affects_balance">
): boolean {
  return movement.affects_balance !== false;
}

export interface PaymentMethodBalance {
  key: string;
  label: string;
  isUnspecified: boolean;
  initialBalance: InitialBalance | null;
  initialBalanceUsd: InitialBalance | null;
  initialAmount: number;
  initialAmountUsd: number;
  incomesTotal: number;
  incomesCount: number;
  expensesTotal: number;
  expensesCount: number;
  reservesNetTotal: number;
  reservesNetTotalUsd: number;
  reservesCount: number;
  currentBalance: number;
  currentBalanceUsd: number;
  hasArsActivity: boolean;
  hasUsdActivity: boolean;
  movementsCount: number;
}

export interface PaymentMethodBalancesOverview {
  items: PaymentMethodBalance[];
  totalCurrentBalance: number;
  totalCurrentBalanceUsd: number;
  totalInitialBalance: number;
  totalInitialBalanceUsd: number;
  totalIncomes: number;
  totalExpenses: number;
  totalReservesNet: number;
  totalReservesNetUsd: number;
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
        initialBalanceUsd: null,
        initialAmount: 0,
        initialAmountUsd: 0,
        incomesTotal: 0,
        incomesCount: 0,
        expensesTotal: 0,
        expensesCount: 0,
        reservesNetTotal: 0,
        reservesNetTotalUsd: 0,
        reservesCount: 0,
        currentBalance: 0,
        currentBalanceUsd: 0,
        hasArsActivity: false,
        hasUsdActivity: false,
        movementsCount: 0,
      };
      map.set(key, entry);
    }
    return entry;
  };

  let totalInitialBalance = 0;
  let totalInitialBalanceUsd = 0;
  for (const ib of initialBalances) {
    const amount = Number(ib.amount) || 0;
    const currency: BudgetCurrency = ib.currency === "USD" ? "USD" : "ARS";
    const entry = getOrCreate(ib.payment_method);
    entry.label = ib.payment_method.trim();
    if (currency === "USD") {
      entry.initialBalanceUsd = ib;
      entry.initialAmountUsd += amount;
      entry.currentBalanceUsd += amount;
      entry.hasUsdActivity = true;
      totalInitialBalanceUsd += amount;
    } else {
      entry.initialBalance = ib;
      entry.initialAmount += amount;
      entry.currentBalance += amount;
      entry.hasArsActivity = true;
      totalInitialBalance += amount;
    }
  }

  let totalIncomes = 0;
  for (const inc of incomes) {
    const amount = Number(inc.amount) || 0;
    const entry = getOrCreate(inc.payment_method);
    entry.incomesTotal += amount;
    entry.incomesCount += 1;
    entry.currentBalance += amount;
    entry.hasArsActivity = true;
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
      entry.hasArsActivity = true;
      totalExpenses += amount;
    }
  }

  let totalReservesNet = 0;
  let totalReservesNetUsd = 0;
  for (const mov of budgetMovements) {
    if (!shouldBudgetMovementAffectBalance(mov)) continue;

    const cleanMethod = mov.payment_method?.trim();
    const cleanSource = mov.source_payment_method?.trim();

    if (cleanMethod) {
      const entry = getOrCreate(cleanMethod);

      if (mov.type === "buy_usd" || mov.type === "withdraw_usd") {
        const amountUsd = Number(mov.amount_usd) || 0;
        if (amountUsd > 0) {
          const delta = mov.type === "buy_usd" ? amountUsd : -amountUsd;
          entry.reservesNetTotalUsd += delta;
          entry.reservesCount += 1;
          entry.currentBalanceUsd += delta;
          entry.hasUsdActivity = true;
          entry.movementsCount += 1;
          totalReservesNetUsd += delta;
        }
      } else if (mov.type === "add_ars" || mov.type === "withdraw_ars") {
        const amountArs = Number(mov.amount_ars) || 0;
        if (amountArs > 0) {
          const delta = mov.type === "add_ars" ? amountArs : -amountArs;
          entry.reservesNetTotal += delta;
          entry.reservesCount += 1;
          entry.currentBalance += delta;
          entry.hasArsActivity = true;
          entry.movementsCount += 1;
          totalReservesNet += delta;
        }
      }
    }

    if (cleanSource && (mov.type === "add_ars" || mov.type === "buy_usd")) {
      const amountArs = Number(mov.amount_ars) || 0;
      if (amountArs > 0) {
        const sourceEntry = getOrCreate(cleanSource);
        sourceEntry.reservesNetTotal -= amountArs;
        sourceEntry.reservesCount += 1;
        sourceEntry.currentBalance -= amountArs;
        sourceEntry.hasArsActivity = true;
        sourceEntry.movementsCount += 1;
        totalReservesNet -= amountArs;
      }
    }
  }

  const items = Array.from(map.values()).sort((a, b) => {
    if (a.isUnspecified !== b.isUnspecified) {
      return a.isUnspecified ? 1 : -1;
    }
    if (b.currentBalance !== a.currentBalance) {
      return b.currentBalance - a.currentBalance;
    }
    if (b.currentBalanceUsd !== a.currentBalanceUsd) {
      return b.currentBalanceUsd - a.currentBalanceUsd;
    }
    if (b.movementsCount !== a.movementsCount) {
      return b.movementsCount - a.movementsCount;
    }
    return a.label.localeCompare(b.label, "es-AR");
  });

  const totalCurrentBalance =
    totalInitialBalance + totalIncomes - totalExpenses + totalReservesNet;
  const totalCurrentBalanceUsd =
    Math.round((totalInitialBalanceUsd + totalReservesNetUsd) * 100) / 100;
  const totalPositiveBalance = items.reduce(
    (acc, item) => (item.currentBalance > 0 ? acc + item.currentBalance : acc),
    0
  );

  return {
    items,
    totalCurrentBalance,
    totalCurrentBalanceUsd,
    totalInitialBalance,
    totalInitialBalanceUsd,
    totalIncomes,
    totalExpenses,
    totalReservesNet,
    totalReservesNetUsd,
    totalPositiveBalance,
  };
}
