import type { Expense } from "@/lib/expenses";
import { normalizeTagKey, type Income } from "@/lib/incomes";

export const SUGGESTED_INCOME_PAYMENT_METHODS = [
  "Mercado Pago",
  "Reservas (MP)",
  "Efectivo",
  "Transferencia / Banco",
] as const;

export const SUGGESTED_INITIAL_BALANCE_PAYMENT_METHODS = [
  "Mercado Pago",
  "Reservas (MP)",
  "Efectivo",
  "Transferencia / Banco",
  "Dólares",
] as const;

export const SUGGESTED_EXPENSE_PAYMENT_METHODS = [
  "Mercado Pago",
  "Reservas (MP)",
  "Efectivo",
  "Transferencia / Banco",
  "Tarjeta de débito",
  "Tarjeta de crédito",
] as const;

export const QUICK_INSTALLMENT_OPTIONS = [2, 3, 6, 9, 12, 18, 24] as const;

export const UNSPECIFIED_PAYMENT_METHOD_KEY = "__unspecified__";
export const UNSPECIFIED_PAYMENT_METHOD_LABEL = "Sin especificar";

export type PaymentMethodIconKind =
  | "wallet-app"
  | "cash"
  | "dollar"
  | "bank"
  | "card"
  | "default";

export function getPaymentMethodKey(
  paymentMethod: string | null | undefined
): string {
  const clean = paymentMethod?.trim();
  if (!clean) return UNSPECIFIED_PAYMENT_METHOD_KEY;
  return normalizeTagKey(clean);
}

export function getPaymentMethodIconKind(
  paymentMethod: string | null | undefined
): PaymentMethodIconKind {
  const normalized = normalizeTagKey(paymentMethod ?? "");
  if (!normalized) return "default";

  if (
    normalized.includes("dólar") ||
    normalized.includes("dolar") ||
    normalized.includes("usd")
  ) {
    return "dollar";
  }

  if (
    normalized.includes("efectivo") ||
    normalized.includes("cash") ||
    normalized.includes("billete")
  ) {
    return "cash";
  }

  if (
    normalized.includes("tarjeta") ||
    normalized.includes("crédito") ||
    normalized.includes("credito") ||
    normalized.includes("débito") ||
    normalized.includes("debito") ||
    normalized.includes("visa") ||
    normalized.includes("master") ||
    normalized.includes("amex") ||
    normalized.includes("naranja")
  ) {
    return "card";
  }

  if (
    normalized.includes("mercado pago") ||
    normalized.includes("mercadopago") ||
    normalized === "mp" ||
    normalized.includes("(mp)") ||
    normalized.includes("ualá") ||
    normalized.includes("uala") ||
    normalized.includes("brubank") ||
    normalized.includes("personal pay") ||
    normalized.includes("modo") ||
    normalized.includes("lemon") ||
    normalized.includes("billetera")
  ) {
    return "wallet-app";
  }

  if (
    normalized.includes("banco") ||
    normalized.includes("transferencia") ||
    normalized.includes("galicia") ||
    normalized.includes("santander") ||
    normalized.includes("bbva") ||
    normalized.includes("macro") ||
    normalized.includes("icbc") ||
    normalized.includes("nación") ||
    normalized.includes("nacion") ||
    normalized.includes("provincia") ||
    normalized.includes("hsbc") ||
    normalized.includes("patagonia") ||
    normalized.includes("hipotecario")
  ) {
    return "bank";
  }

  return "default";
}

export function mergePaymentMethodSuggestions(
  suggested: readonly string[],
  used: string[]
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of suggested) {
    const clean = item.trim();
    const key = normalizeTagKey(clean);
    if (clean && !seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  }

  for (const item of used) {
    const clean = item.trim();
    const key = normalizeTagKey(clean);
    if (clean && !seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  }

  return result;
}

export function collectUsedPaymentMethods(
  ...lists: Array<Array<{ payment_method: string | null | undefined }>>
): string[] {
  const counts = new Map<string, { label: string; count: number }>();

  for (const list of lists) {
    for (const item of list) {
      const clean = item.payment_method?.trim();
      if (!clean) continue;
      const key = normalizeTagKey(clean);
      const existing = counts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(key, { label: clean, count: 1 });
      }
    }
  }

  return Array.from(counts.values())
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "es-AR"))
    .map((entry) => entry.label);
}

export interface PaymentMethodSummary {
  key: string;
  label: string;
  isUnspecified: boolean;
  incomesTotal: number;
  incomesCount: number;
  expensesTotal: number;
  expensesCount: number;
  netTotal: number;
  totalCount: number;
  installmentsCount: number;
  installmentsTotal: number;
}

export function summarizeByPaymentMethod(
  incomes: Income[],
  expenses: Expense[]
): PaymentMethodSummary[] {
  const map = new Map<string, PaymentMethodSummary>();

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
        incomesTotal: 0,
        incomesCount: 0,
        expensesTotal: 0,
        expensesCount: 0,
        netTotal: 0,
        totalCount: 0,
        installmentsCount: 0,
        installmentsTotal: 0,
      };
      map.set(key, entry);
    }
    return entry;
  };

  for (const inc of incomes) {
    const amount = Number(inc.amount) || 0;
    const entry = getOrCreate(inc.payment_method);
    entry.incomesTotal += amount;
    entry.incomesCount += 1;
    entry.netTotal += amount;
    entry.totalCount += 1;
  }

  for (const exp of expenses) {
    const amount = Number(exp.amount) || 0;
    const entry = getOrCreate(exp.payment_method);
    entry.expensesTotal += amount;
    entry.expensesCount += 1;
    entry.netTotal -= amount;
    entry.totalCount += 1;

    if (exp.installments_count && exp.installments_count >= 2) {
      entry.installmentsCount += 1;
      entry.installmentsTotal += amount;
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (a.isUnspecified !== b.isUnspecified) {
      return a.isUnspecified ? 1 : -1;
    }
    const volA = a.incomesTotal + a.expensesTotal;
    const volB = b.incomesTotal + b.expensesTotal;
    if (volB !== volA) return volB - volA;
    return b.totalCount - a.totalCount;
  });
}
