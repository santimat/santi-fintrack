import type { BudgetCurrency } from "@/lib/budgets";

export const QUICK_REMINDER_DAYS_OPTIONS = [0, 1, 2, 3, 5, 7] as const;

export interface BudgetInstallment {
  id: string;
  budget_id: string;
  name: string;
  installments_count: number;
  installment_amount: number;
  total_amount: number;
  currency: BudgetCurrency;
  due_day: number | null;
  reminder_enabled: boolean;
  reminder_days_before: number;
  payment_method: string | null;
  note: string | null;
  created_at: string;
}

export interface BudgetInstallmentPayment {
  id: string;
  installment_id: string;
  installment_number: number;
  paid_at: string;
  expense_id: string | null;
  created_at: string;
}

export interface BudgetInstallmentComputed {
  plan: BudgetInstallment;
  payments: BudgetInstallmentPayment[];
  paymentsByNumber: Record<number, BudgetInstallmentPayment>;
  paidNumbers: number[];
  paidCount: number;
  remainingCount: number;
  isCompleted: boolean;
  nextInstallmentNumber: number | null;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  progressPct: number;
  paidThisMonth: boolean;
  nextDueDate: string | null;
  daysUntilDue: number | null;
  isDueSoon: boolean;
  isOverdue: boolean;
}

export interface InstallmentsSummary {
  activePlansCount: number;
  completedPlansCount: number;
  totalPlansCount: number;
  monthlyArsSum: number;
  monthlyUsdSum: number;
  totalMonthlyEstimatedArs: number;
  totalPaidInstallments: number;
  totalInstallmentsCount: number;
  totalRemainingInstallments: number;
  totalAmountArs: number;
  totalPaidAmountArs: number;
  totalRemainingAmountArs: number;
  overallProgressPct: number | null;
  upcomingCount: number;
  nextUpcomingDueDays: number | null;
}

export interface UpcomingInstallmentReminder {
  budgetId: string;
  budgetName: string;
  budgetColor: string;
  plan: BudgetInstallment;
  nextInstallmentNumber: number;
  nextDueDate: string;
  daysUntilDue: number;
  isOverdue: boolean;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function parseIsoDateParts(iso: string): {
  year: number;
  month: number;
  day: number;
} | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

function daysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

export function buildClampedIsoDate(
  year: number,
  month1Based: number,
  desiredDay: number
): string {
  const normalizedDate = new Date(Date.UTC(year, month1Based - 1, 1));
  const y = normalizedDate.getUTCFullYear();
  const m = normalizedDate.getUTCMonth() + 1;
  const maxDay = daysInMonth(y, m);
  const clamped = Math.max(1, Math.min(desiredDay, maxDay));
  return `${y}-${String(m).padStart(2, "0")}-${String(clamped).padStart(2, "0")}`;
}

export function diffIsoDatesInDays(fromIso: string, toIso: string): number {
  const a = parseIsoDateParts(fromIso);
  const b = parseIsoDateParts(toIso);
  if (!a || !b) return 0;
  const utcA = Date.UTC(a.year, a.month - 1, a.day);
  const utcB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((utcB - utcA) / 86_400_000);
}

/**
 * Calcula la fecha inicial de `paid_at` para cuotas cargadas como "ya pagas"
 * al momento de crear la compra, evitando ocultar el vencimiento de este mes
 * si todavía no pasó.
 */
export function getInitialPaidDate(
  todayIso: string,
  dueDay: number | null
): string {
  const today = parseIsoDateParts(todayIso);
  if (!today || !dueDay) return todayIso;

  const thisMonthDue = buildClampedIsoDate(today.year, today.month, dueDay);
  if (todayIso <= thisMonthDue) {
    return buildClampedIsoDate(today.year, today.month - 1, dueDay);
  }
  return thisMonthDue;
}

/**
 * Determina el próximo vencimiento (YYYY-MM-DD) de una compra en cuotas.
 */
export function computeNextDueDate(params: {
  dueDay: number | null;
  isCompleted: boolean;
  paidThisMonth: boolean;
  todayIso: string;
  createdAtIso: string;
}): string | null {
  const { dueDay, isCompleted, paidThisMonth, todayIso, createdAtIso } = params;
  if (isCompleted || !dueDay || dueDay < 1 || dueDay > 31) return null;

  const today = parseIsoDateParts(todayIso);
  if (!today) return null;

  if (paidThisMonth) {
    return buildClampedIsoDate(today.year, today.month + 1, dueDay);
  }

  const thisMonthDue = buildClampedIsoDate(today.year, today.month, dueDay);
  const createdDateOnly = createdAtIso.slice(0, 10);

  // Si la compra se cargó después del día de vencimiento de este mes,
  // el primer vencimiento corresponde al mes siguiente.
  if (todayIso > thisMonthDue && createdDateOnly > thisMonthDue) {
    return buildClampedIsoDate(today.year, today.month + 1, dueDay);
  }

  return thisMonthDue;
}

export function computeInstallmentStatus(
  plan: BudgetInstallment,
  planPayments: BudgetInstallmentPayment[],
  todayIso: string,
  currentMonthKey: string
): BudgetInstallmentComputed {
  const totalCount = Math.max(1, Math.floor(Number(plan.installments_count) || 1));
  const perInstallment = Number(plan.installment_amount) || 0;
  const totalAmount = round2(totalCount * perInstallment);

  const paymentsByNumber: Record<number, BudgetInstallmentPayment> = {};
  const paidNumbers: number[] = [];

  for (const payment of planPayments) {
    const num = Math.floor(Number(payment.installment_number));
    if (num >= 1 && num <= totalCount && !paymentsByNumber[num]) {
      paymentsByNumber[num] = payment;
      paidNumbers.push(num);
    }
  }

  paidNumbers.sort((a, b) => a - b);

  const paidCount = paidNumbers.length;
  const remainingCount = Math.max(0, totalCount - paidCount);
  const isCompleted = remainingCount === 0;

  let nextInstallmentNumber: number | null = null;
  for (let i = 1; i <= totalCount; i++) {
    if (!paymentsByNumber[i]) {
      nextInstallmentNumber = i;
      break;
    }
  }

  const paidAmount = round2(paidCount * perInstallment);
  const remainingAmount = round2(remainingCount * perInstallment);
  const progressPct = totalCount > 0 ? (paidCount / totalCount) * 100 : 0;

  const paidThisMonth = Boolean(
    currentMonthKey &&
      planPayments.some((p) => p.paid_at.startsWith(currentMonthKey))
  );

  const nextDueDate = computeNextDueDate({
    dueDay: plan.due_day,
    isCompleted,
    paidThisMonth,
    todayIso,
    createdAtIso: plan.created_at,
  });

  const daysUntilDue =
    nextDueDate && todayIso ? diffIsoDatesInDays(todayIso, nextDueDate) : null;

  const reminderWindow = Math.max(0, Number(plan.reminder_days_before) || 0);
  const isOverdue = daysUntilDue !== null && daysUntilDue < 0;
  const isDueSoon =
    daysUntilDue !== null &&
    (isOverdue ||
      (plan.reminder_enabled
        ? daysUntilDue <= reminderWindow
        : daysUntilDue <= 3));

  return {
    plan,
    payments: planPayments,
    paymentsByNumber,
    paidNumbers,
    paidCount,
    remainingCount,
    isCompleted,
    nextInstallmentNumber,
    totalAmount,
    paidAmount,
    remainingAmount,
    progressPct,
    paidThisMonth,
    nextDueDate,
    daysUntilDue,
    isDueSoon,
    isOverdue,
  };
}

export function summarizeInstallments(
  plans: BudgetInstallment[],
  payments: BudgetInstallmentPayment[],
  usdToArsRate: number | null,
  todayIso: string,
  currentMonthKey: string
): {
  computedPlans: BudgetInstallmentComputed[];
  summary: InstallmentsSummary;
} {
  const paymentsByPlan = new Map<string, BudgetInstallmentPayment[]>();
  for (const payment of payments) {
    const list = paymentsByPlan.get(payment.installment_id);
    if (list) {
      list.push(payment);
    } else {
      paymentsByPlan.set(payment.installment_id, [payment]);
    }
  }

  const computedPlans = plans.map((plan) =>
    computeInstallmentStatus(
      plan,
      paymentsByPlan.get(plan.id) ?? [],
      todayIso,
      currentMonthKey
    )
  );

  // Ordenar: activas primero (por próximo vencimiento), luego completadas
  computedPlans.sort((a, b) => {
    if (a.isCompleted !== b.isCompleted) return a.isCompleted ? 1 : -1;
    if (a.daysUntilDue !== null && b.daysUntilDue !== null) {
      if (a.daysUntilDue !== b.daysUntilDue) {
        return a.daysUntilDue - b.daysUntilDue;
      }
    } else if (a.daysUntilDue !== null) {
      return -1;
    } else if (b.daysUntilDue !== null) {
      return 1;
    }
    return b.plan.created_at.localeCompare(a.plan.created_at);
  });

  let activePlansCount = 0;
  let completedPlansCount = 0;
  let monthlyArsSum = 0;
  let monthlyUsdSum = 0;
  let totalPaidInstallments = 0;
  let totalInstallmentsCount = 0;
  let totalRemainingInstallments = 0;
  let totalAmountArs = 0;
  let totalPaidAmountArs = 0;
  let totalRemainingAmountArs = 0;
  let upcomingCount = 0;
  let nextUpcomingDueDays: number | null = null;

  const rate = usdToArsRate && usdToArsRate > 0 ? usdToArsRate : 0;

  for (const item of computedPlans) {
    totalPaidInstallments += item.paidCount;
    totalInstallmentsCount += item.plan.installments_count;
    totalRemainingInstallments += item.remainingCount;

    const toArs = (val: number) =>
      item.plan.currency === "USD" ? val * rate : val;

    totalAmountArs += toArs(item.totalAmount);
    totalPaidAmountArs += toArs(item.paidAmount);
    totalRemainingAmountArs += toArs(item.remainingAmount);

    if (item.isCompleted) {
      completedPlansCount += 1;
      continue;
    }

    activePlansCount += 1;
    const perCuota = Number(item.plan.installment_amount) || 0;
    if (item.plan.currency === "USD") {
      monthlyUsdSum += perCuota;
    } else {
      monthlyArsSum += perCuota;
    }

    if (item.isDueSoon && item.daysUntilDue !== null) {
      upcomingCount += 1;
      if (
        nextUpcomingDueDays === null ||
        item.daysUntilDue < nextUpcomingDueDays
      ) {
        nextUpcomingDueDays = item.daysUntilDue;
      }
    }
  }

  const usdMonthlyInArs = rate > 0 ? monthlyUsdSum * rate : 0;
  const overallProgressPct =
    totalInstallmentsCount > 0
      ? (totalPaidInstallments / totalInstallmentsCount) * 100
      : null;

  return {
    computedPlans,
    summary: {
      activePlansCount,
      completedPlansCount,
      totalPlansCount: computedPlans.length,
      monthlyArsSum: round2(monthlyArsSum),
      monthlyUsdSum: round2(monthlyUsdSum),
      totalMonthlyEstimatedArs: round2(monthlyArsSum + usdMonthlyInArs),
      totalPaidInstallments,
      totalInstallmentsCount,
      totalRemainingInstallments,
      totalAmountArs: round2(totalAmountArs),
      totalPaidAmountArs: round2(totalPaidAmountArs),
      totalRemainingAmountArs: round2(totalRemainingAmountArs),
      overallProgressPct,
      upcomingCount,
      nextUpcomingDueDays,
    },
  };
}

export function formatReminderDaysLabel(days: number): string {
  if (days <= 0) return "El mismo día";
  if (days === 1) return "1 día antes";
  return `${days} días antes`;
}

export function formatDueStatusLabel(daysUntilDue: number): string {
  if (daysUntilDue < -1) return `Vencida hace ${Math.abs(daysUntilDue)} días`;
  if (daysUntilDue === -1) return "Venció ayer";
  if (daysUntilDue === 0) return "Vence hoy";
  if (daysUntilDue === 1) return "Vence mañana";
  return `Vence en ${daysUntilDue} días`;
}
