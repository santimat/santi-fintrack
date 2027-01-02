import type { Currency } from "@/lib/wallets";

export const QUICK_REMINDER_DAYS_OPTIONS = [0, 1, 2, 3, 5, 7] as const;
export const QUICK_INSTALLMENT_OPTIONS = [2, 3, 6, 9, 12, 18, 24] as const;

export interface InstallmentSettings {
  monthly_limit: number | null;
  alert_pct: number;
}

export interface Installment {
  id: string;
  name: string;
  installments_count: number;
  installment_amount: number;
  total_amount: number;
  currency: Currency;
  due_day: number | null;
  reminder_enabled: boolean;
  reminder_days_before: number;
  provider: string | null;
  wallet_id: string | null;
  reserve_id: string | null;
  note: string | null;
  created_at: string;
}

export interface InstallmentPayment {
  id: string;
  installment_id: string;
  installment_number: number;
  paid_at: string;
  transaction_id: string | null;
  created_at: string;
}

export interface InstallmentComputed {
  plan: Installment;
  payments: InstallmentPayment[];
  paymentsByNumber: Record<number, InstallmentPayment>;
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
  remainingArsSum: number;
  remainingUsdSum: number;
  overallProgressPct: number | null;
  upcomingCount: number;
  nextUpcomingDueDays: number | null;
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

function toArgentinaIsoDate(isoOrTimestamp: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrTimestamp)) {
    return isoOrTimestamp;
  }
  const date = new Date(isoOrTimestamp);
  if (Number.isNaN(date.getTime())) {
    return isoOrTimestamp.slice(0, 10);
  }
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year")?.value ?? "";
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  const day = parts.find((p) => p.type === "day")?.value ?? "";
  return year && month && day
    ? `${year}-${month}-${day}`
    : isoOrTimestamp.slice(0, 10);
}

export function getInitialPaidDate(
  todayIso: string,
  dueDay: number | null,
  monthsBack = 0
): string {
  const today = parseIsoDateParts(todayIso);
  if (!today) return todayIso;

  const back = Math.max(0, Math.floor(monthsBack));

  if (!dueDay) {
    return buildClampedIsoDate(today.year, today.month - 1 - back, today.day);
  }

  const thisMonthDue = buildClampedIsoDate(today.year, today.month, dueDay);
  if (todayIso <= thisMonthDue) {
    return buildClampedIsoDate(today.year, today.month - 1 - back, dueDay);
  }
  return buildClampedIsoDate(today.year, today.month - back, dueDay);
}

export function computeNextDueDate(params: {
  dueDay: number | null;
  isCompleted: boolean;
  todayIso: string;
  createdAtIso: string;
  hasHistoricalPayments: boolean;
  currentOrFuturePaymentsCount: number;
}): string | null {
  const {
    dueDay,
    isCompleted,
    todayIso,
    createdAtIso,
    hasHistoricalPayments,
    currentOrFuturePaymentsCount,
  } = params;
  if (isCompleted || !dueDay || dueDay < 1 || dueDay > 31) {
    return null;
  }

  const today = parseIsoDateParts(todayIso);
  if (!today) return null;

  const thisMonthDue = buildClampedIsoDate(today.year, today.month, dueDay);
  const createdDate = toArgentinaIsoDate(createdAtIso);
  const currentMonthKey = `${today.year}-${String(today.month).padStart(2, "0")}`;
  const createdInCurrentMonth = createdDate.startsWith(currentMonthKey);

  const startsNextMonth =
    !hasHistoricalPayments &&
    createdInCurrentMonth &&
    createdDate >= thisMonthDue;
  const baseMonthOffset = startsNextMonth ? 1 : 0;

  return buildClampedIsoDate(
    today.year,
    today.month + baseMonthOffset + currentOrFuturePaymentsCount,
    dueDay
  );
}

export function computeInstallmentStatus(
  plan: Installment,
  planPayments: InstallmentPayment[],
  todayIso: string,
  currentMonthKey: string
): InstallmentComputed {
  const totalCount = Math.max(1, Math.floor(Number(plan.installments_count) || 1));
  const perInstallment = Number(plan.installment_amount) || 0;
  const totalAmount = round2(totalCount * perInstallment);

  const paymentsByNumber: Record<number, InstallmentPayment> = {};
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

  const createdDateArg = toArgentinaIsoDate(plan.created_at);
  const hasHistoricalPayments = planPayments.some(
    (p) => p.paid_at < createdDateArg && !p.transaction_id
  );

  const currentOrFuturePayments = currentMonthKey
    ? planPayments.filter((p) => p.paid_at.slice(0, 7) >= currentMonthKey)
    : [];

  const historicalInCurrentMonth = currentOrFuturePayments.filter(
    (p) => p.paid_at < createdDateArg && !p.transaction_id
  ).length;
  const regularInCurrentOrFuture =
    currentOrFuturePayments.length - historicalInCurrentMonth;
  const currentOrFuturePaymentsCount =
    regularInCurrentOrFuture + (historicalInCurrentMonth > 0 ? 1 : 0);

  const paidThisMonth = currentOrFuturePayments.length > 0;

  const nextDueDate = computeNextDueDate({
    dueDay: plan.due_day,
    isCompleted,
    todayIso,
    createdAtIso: plan.created_at,
    hasHistoricalPayments,
    currentOrFuturePaymentsCount,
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
  plans: Installment[],
  payments: InstallmentPayment[],
  usdToArsRate: number | null,
  todayIso: string,
  currentMonthKey: string
): {
  computedPlans: InstallmentComputed[];
  summary: InstallmentsSummary;
} {
  const paymentsByPlan = new Map<string, InstallmentPayment[]>();
  for (const payment of payments) {
    const list = paymentsByPlan.get(payment.installment_id);
    if (list) list.push(payment);
    else paymentsByPlan.set(payment.installment_id, [payment]);
  }

  const computedPlans = plans.map((plan) =>
    computeInstallmentStatus(
      plan,
      paymentsByPlan.get(plan.id) ?? [],
      todayIso,
      currentMonthKey
    )
  );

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
  let remainingArsSum = 0;
  let remainingUsdSum = 0;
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

    if (item.plan.currency === "USD") {
      remainingUsdSum += item.remainingAmount;
    } else {
      remainingArsSum += item.remainingAmount;
    }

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
      remainingArsSum: round2(remainingArsSum),
      remainingUsdSum: round2(remainingUsdSum),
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

const SHORT_MONTHS_ES = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
] as const;

const FULL_MONTHS_ES = [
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

export function formatShortDateEs(isoDate: string): string {
  const parts = parseIsoDateParts(isoDate);
  if (!parts) return isoDate;
  const monthLabel = SHORT_MONTHS_ES[parts.month - 1] ?? "";
  return `${parts.day} ${monthLabel}`;
}

export function formatMonthYearEs(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})/.exec(monthKey);
  if (!match) return monthKey;
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const monthLabel = FULL_MONTHS_ES[monthIdx] ?? "";
  return monthLabel ? `${monthLabel} ${year}` : monthKey;
}

export function mapInstallmentRow(row: Record<string, unknown>): Installment {
  return {
    id: String(row.id),
    name: String(row.name),
    installments_count: Number(row.installments_count) || 1,
    installment_amount: Number(row.installment_amount) || 0,
    total_amount: Number(row.total_amount) || 0,
    currency: (row.currency === "USD" ? "USD" : "ARS") as Currency,
    due_day:
      row.due_day !== null && row.due_day !== undefined
        ? Number(row.due_day)
        : null,
    reminder_enabled: Boolean(row.reminder_enabled),
    reminder_days_before:
      row.reminder_days_before !== null &&
      row.reminder_days_before !== undefined
        ? Number(row.reminder_days_before)
        : 3,
    provider: row.provider ? String(row.provider) : null,
    wallet_id: row.wallet_id ? String(row.wallet_id) : null,
    reserve_id: row.reserve_id ? String(row.reserve_id) : null,
    note: row.note ? String(row.note) : null,
    created_at: String(row.created_at),
  };
}

export function mapInstallmentPaymentRow(
  row: Record<string, unknown>
): InstallmentPayment {
  return {
    id: String(row.id),
    installment_id: String(row.installment_id),
    installment_number: Number(row.installment_number) || 1,
    paid_at: String(row.paid_at),
    transaction_id: row.transaction_id ? String(row.transaction_id) : null,
    created_at: String(row.created_at),
  };
}
