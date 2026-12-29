import type { Expense } from "@/lib/expenses";
import {
  buildClampedIsoDate,
  diffIsoDatesInDays,
  summarizeInstallments,
  type BudgetInstallment,
  type BudgetInstallmentPayment,
} from "@/lib/installments";

export type BudgetCurrency = "ARS" | "USD";
export type BudgetKind = "savings" | "subscriptions" | "installments";
export type BudgetLimitPeriod = "monthly" | "total";
export type BudgetLimitStatus = "ok" | "warning" | "exceeded";

export function parseBudgetKind(raw: string | null | undefined): BudgetKind {
  if (raw === "subscriptions") return "subscriptions";
  if (raw === "installments") return "installments";
  return "savings";
}

export const BUDGET_ALERT_PCT_OPTIONS = [70, 80, 90] as const;

export type BudgetMovementType =
  | "add_ars"
  | "withdraw_ars"
  | "buy_usd"
  | "withdraw_usd";

export interface Budget {
  id: string;
  name: string;
  color: string;
  kind: BudgetKind;
  monthly_amount: number | null;
  monthly_currency: BudgetCurrency;
  goal_amount: number | null;
  goal_currency: BudgetCurrency;
  spending_limit: number | null;
  spending_limit_period: BudgetLimitPeriod;
  spending_limit_alert_pct: number;
  payment_method: string | null;
  note: string | null;
  created_at: string;
}

export const QUICK_TRIAL_DURATION_DAYS = [7, 14, 30, 60, 90] as const;

export function addDaysToIsoDate(isoDate: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;
  const dt = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days)
  );
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export interface BudgetSubscription {
  id: string;
  budget_id: string;
  name: string;
  amount: number;
  currency: BudgetCurrency;
  billing_day: number | null;
  billing_reminder_enabled: boolean;
  billing_reminder_days_before: number;
  payment_method: string | null;
  active: boolean;
  is_trial: boolean;
  trial_started_at: string | null;
  trial_ends_at: string | null;
  trial_reminder_enabled: boolean;
  trial_reminder_days_before: number;
  note: string | null;
  created_at: string;
}

export type TrialUrgency = "expired" | "urgent" | "upcoming" | "normal";

export interface SubscriptionTrialStatus {
  isActiveTrial: boolean;
  daysUntilEnd: number | null;
  urgency: TrialUrgency | null;
  isWithinAlertWindow: boolean;
}

export function computeSubscriptionTrialStatus(
  sub: BudgetSubscription,
  todayIso: string
): SubscriptionTrialStatus {
  if (!sub.active || !sub.is_trial || !sub.trial_ends_at) {
    return {
      isActiveTrial: false,
      daysUntilEnd: null,
      urgency: null,
      isWithinAlertWindow: false,
    };
  }

  const daysUntilEnd = diffIsoDatesInDays(todayIso, sub.trial_ends_at);
  const alertWindowDays = sub.trial_reminder_enabled
    ? Math.max(sub.trial_reminder_days_before, 0)
    : 3;
  const isWithinAlertWindow = daysUntilEnd <= alertWindowDays;

  let urgency: TrialUrgency = "normal";
  if (daysUntilEnd < 0) {
    urgency = "expired";
  } else if (daysUntilEnd <= 1) {
    urgency = "urgent";
  } else if (daysUntilEnd <= Math.max(alertWindowDays, 3)) {
    urgency = "upcoming";
  }

  return {
    isActiveTrial: true,
    daysUntilEnd,
    urgency,
    isWithinAlertWindow,
  };
}

export interface SubscriptionBillingStatus {
  nextBillingDate: string | null;
  daysUntilBilling: number | null;
  isWithinReminderWindow: boolean;
}

export function computeSubscriptionBillingStatus(
  sub: Pick<
    BudgetSubscription,
    | "active"
    | "is_trial"
    | "billing_day"
    | "billing_reminder_enabled"
    | "billing_reminder_days_before"
  >,
  todayIso: string,
  paidThisMonth: boolean
): SubscriptionBillingStatus {
  if (
    !sub.active ||
    sub.is_trial ||
    !sub.billing_day ||
    sub.billing_day < 1 ||
    sub.billing_day > 31
  ) {
    return {
      nextBillingDate: null,
      daysUntilBilling: null,
      isWithinReminderWindow: false,
    };
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(todayIso);
  if (!match) {
    return {
      nextBillingDate: null,
      daysUntilBilling: null,
      isWithinReminderWindow: false,
    };
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const thisMonthBilling = buildClampedIsoDate(year, month, sub.billing_day);

  const nextBillingDate =
    paidThisMonth || todayIso > thisMonthBilling
      ? buildClampedIsoDate(year, month + 1, sub.billing_day)
      : thisMonthBilling;

  const daysUntilBilling = diffIsoDatesInDays(todayIso, nextBillingDate);
  const windowDays = Math.max(0, Number(sub.billing_reminder_days_before) || 0);
  const isWithinReminderWindow =
    sub.billing_reminder_enabled &&
    daysUntilBilling >= 0 &&
    daysUntilBilling <= windowDays;

  return {
    nextBillingDate,
    daysUntilBilling,
    isWithinReminderWindow,
  };
}

export interface SubscriptionsSummary {
  activeCount: number;
  trialCount: number;
  upcomingTrialAlertsCount: number;
  nextTrialEndsInDays: number | null;
  totalCount: number;
  arsSum: number;
  usdSum: number;
  totalEstimatedArs: number;
}

export function summarizeSubscriptions(
  subscriptions: BudgetSubscription[],
  usdToArsRate: number | null,
  todayIso = ""
): SubscriptionsSummary {
  let activeCount = 0;
  let trialCount = 0;
  let upcomingTrialAlertsCount = 0;
  let nextTrialEndsInDays: number | null = null;
  let arsSum = 0;
  let usdSum = 0;

  for (const sub of subscriptions) {
    if (!sub.active) continue;
    activeCount += 1;

    if (sub.is_trial) {
      trialCount += 1;
      if (todayIso && sub.trial_ends_at) {
        const trial = computeSubscriptionTrialStatus(sub, todayIso);
        if (trial.isWithinAlertWindow && trial.daysUntilEnd !== null) {
          upcomingTrialAlertsCount += 1;
          if (
            nextTrialEndsInDays === null ||
            trial.daysUntilEnd < nextTrialEndsInDays
          ) {
            nextTrialEndsInDays = trial.daysUntilEnd;
          }
        }
      }
      continue;
    }

    const amt = Number(sub.amount) || 0;
    if (sub.currency === "USD") {
      usdSum += amt;
    } else {
      arsSum += amt;
    }
  }

  const usdInArs =
    usdToArsRate && usdToArsRate > 0 ? usdSum * usdToArsRate : 0;

  return {
    activeCount,
    trialCount,
    upcomingTrialAlertsCount,
    nextTrialEndsInDays,
    totalCount: subscriptions.length,
    arsSum: Math.round(arsSum * 100) / 100,
    usdSum: Math.round(usdSum * 100) / 100,
    totalEstimatedArs: Math.round((arsSum + usdInArs) * 100) / 100,
  };
}

export interface BudgetMovement {
  id: string;
  budget_id: string;
  type: BudgetMovementType;
  amount_ars: number;
  amount_usd: number;
  usd_rate: number | null;
  movement_date: string;
  payment_method: string | null;
  source_payment_method: string | null;
  affects_balance: boolean;
  note: string | null;
  created_at: string;
}

export interface BudgetWithBalances extends Budget {
  /** Pesos actualmente reservados en este budget (ya descontando gastos de este budget) */
  allocatedArs: number;
  /** Total de ingresos (ARS) comprometidos en este budget (incluye pesos luego convertidos a USD) */
  committedArs: number;
  /** Total gastado directamente desde este budget */
  spentArs: number;
  /** Total gastado desde este budget durante el mes actual */
  spentThisMonthArs: number;
  /** Monto gastado comparado contra el límite de gasto (mensual o total) */
  limitSpentArs: number;
  /** Porcentaje usado del límite de gasto (puede superar 100) */
  limitProgress: number | null;
  /** Estado de alerta respecto al límite de gasto */
  limitStatus: BudgetLimitStatus | null;
  /** Dólares actualmente comprados/guardados en este budget (acumulado) */
  savedUsd: number;
  /** Aporte neto en ARS realizado durante el mes actual (incluye compra directa de USD con cotización) */
  contributedThisMonthArs: number;
  /** Dólares comprados durante el mes actual */
  contributedThisMonthUsd: number;
  /** Progreso del aporte del mes actual respecto a monthly_amount (0..100+) */
  monthlyProgress: number | null;
  /** Cantidad de suscripciones activas (para budgets de tipo subscriptions) */
  subscriptionsCount: number;
  /** Cantidad de suscripciones activas en período de prueba */
  trialSubscriptionsCount: number;
  /** Cantidad de suscripciones de prueba próximas a vencer o vencidas */
  upcomingTrialAlertsCount: number;
  /** Días hasta el vencimiento de prueba más cercano (puede ser negativo si ya venció) */
  nextTrialEndsInDays: number | null;
  /** Suma mensual estimada en ARS de las suscripciones activas */
  subscriptionsTotalArs: number;
  /** Suma mensual en USD de las suscripciones activas */
  subscriptionsUsdSum: number;
  /** Cantidad de compras en cuotas activas (para budgets de tipo installments) */
  installmentsActivePlansCount: number;
  /** Cantidad total de compras en cuotas */
  installmentsTotalPlansCount: number;
  /** Total de cuotas pagas en todas las compras */
  installmentsPaidCount: number;
  /** Total de cuotas en todas las compras */
  installmentsTotalCount: number;
  /** Total de cuotas restantes por pagar */
  installmentsRemainingCount: number;
  /** Suma mensual estimada en ARS de cuotas activas */
  installmentsMonthlyArs: number;
  /** Suma mensual en USD de cuotas activas */
  installmentsUsdSum: number;
  /** Monto restante total estimado en ARS */
  installmentsRemainingArs: number;
  /** Porcentaje global de cuotas pagas (0..100) */
  installmentsProgressPct: number | null;
  /** Cantidad de compras con vencimiento próximo o vencido */
  installmentsUpcomingCount: number;
  /** Días hasta el vencimiento más cercano (puede ser negativo si está vencida) */
  nextUpcomingDueDays: number | null;
  /** Monto mensual efectivo (calculado por suscripciones/cuotas, o monthly_amount manual) */
  effectiveMonthlyAmount: number | null;
  /** Moneda del monto mensual efectivo */
  effectiveMonthlyCurrency: BudgetCurrency;
  movementsCount: number;
  /** Progreso hacia la meta (0..100) si tiene meta configurada */
  goalProgress: number | null;
}

export function computeBudgetLimitMetrics(
  spendingLimit: number | null,
  alertPct: number,
  spentForPeriod: number
): {
  limitProgress: number | null;
  limitStatus: BudgetLimitStatus | null;
} {
  if (!spendingLimit || spendingLimit <= 0) {
    return { limitProgress: null, limitStatus: null };
  }

  const progress = Math.max(0, (spentForPeriod / spendingLimit) * 100);
  const clampedAlert = Math.min(99, Math.max(50, alertPct || 80));

  let status: BudgetLimitStatus = "ok";
  if (spentForPeriod >= spendingLimit) {
    status = "exceeded";
  } else if (progress >= clampedAlert) {
    status = "warning";
  }

  return { limitProgress: progress, limitStatus: status };
}

export interface BudgetMonthGroup {
  key: string;
  label: string;
  items: BudgetMovement[];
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

export function computeSingleBudgetBalances(
  budget: Budget,
  movements: BudgetMovement[],
  spentArs = 0,
  spentThisMonthArs = 0,
  currentMonthKey = "",
  subscriptions: BudgetSubscription[] = [],
  usdToArsRate: number | null = null,
  installments: BudgetInstallment[] = [],
  installmentPayments: BudgetInstallmentPayment[] = [],
  todayIso = ""
): BudgetWithBalances {
  let allocatedArs = 0;
  let committedArs = 0;
  let savedUsd = 0;
  let contributedThisMonthArs = 0;
  let contributedThisMonthUsd = 0;

  for (const mov of movements) {
    const ars = Number(mov.amount_ars) || 0;
    const usd = Number(mov.amount_usd) || 0;
    const rate = mov.usd_rate ? Number(mov.usd_rate) : 0;
    const isCurrentMonth =
      Boolean(currentMonthKey) && mov.movement_date.startsWith(currentMonthKey);

    switch (mov.type) {
      case "add_ars":
        allocatedArs += ars;
        committedArs += ars;
        if (isCurrentMonth) contributedThisMonthArs += ars;
        break;
      case "withdraw_ars":
        allocatedArs -= ars;
        committedArs -= ars;
        if (isCurrentMonth) contributedThisMonthArs -= ars;
        break;
      case "buy_usd":
        savedUsd += usd;
        if (ars > 0) {
          allocatedArs -= ars;
        }
        if (isCurrentMonth) {
          contributedThisMonthUsd += usd;
          if (ars === 0 && rate > 0 && usd > 0) {
            contributedThisMonthArs += Math.round(usd * rate * 100) / 100;
          }
        }
        break;
      case "withdraw_usd":
        savedUsd -= usd;
        if (isCurrentMonth) contributedThisMonthUsd -= usd;
        break;
    }
  }

  allocatedArs -= spentArs;
  contributedThisMonthArs = Math.max(0, contributedThisMonthArs);
  contributedThisMonthUsd = Math.max(0, contributedThisMonthUsd);

  const subSummary = summarizeSubscriptions(
    subscriptions,
    usdToArsRate,
    todayIso
  );
  const { summary: instSummary } = summarizeInstallments(
    installments,
    installmentPayments,
    usdToArsRate,
    todayIso,
    currentMonthKey
  );

  let effectiveMonthlyAmount: number | null = budget.monthly_amount;
  let effectiveMonthlyCurrency: BudgetCurrency = budget.monthly_currency;

  if (budget.kind === "subscriptions") {
    if (subSummary.totalEstimatedArs > 0) {
      effectiveMonthlyAmount = subSummary.totalEstimatedArs;
      effectiveMonthlyCurrency = "ARS";
    } else if (subSummary.usdSum > 0) {
      effectiveMonthlyAmount = subSummary.usdSum;
      effectiveMonthlyCurrency = "USD";
    } else {
      effectiveMonthlyAmount = null;
      effectiveMonthlyCurrency = "ARS";
    }
  } else if (budget.kind === "installments") {
    if (instSummary.totalMonthlyEstimatedArs > 0) {
      effectiveMonthlyAmount = instSummary.totalMonthlyEstimatedArs;
      effectiveMonthlyCurrency = "ARS";
    } else if (instSummary.monthlyUsdSum > 0) {
      effectiveMonthlyAmount = instSummary.monthlyUsdSum;
      effectiveMonthlyCurrency = "USD";
    } else {
      effectiveMonthlyAmount = null;
      effectiveMonthlyCurrency = "ARS";
    }
  }

  let goalProgress: number | null = null;
  if (budget.goal_amount && budget.goal_amount > 0) {
    const current =
      budget.goal_currency === "USD" ? savedUsd : allocatedArs;
    goalProgress = Math.max(
      0,
      Math.min(100, (current / budget.goal_amount) * 100)
    );
  }

  let monthlyProgress: number | null = null;
  if (effectiveMonthlyAmount && effectiveMonthlyAmount > 0) {
    const currentMonthly =
      effectiveMonthlyCurrency === "USD"
        ? contributedThisMonthUsd
        : contributedThisMonthArs;
    monthlyProgress = Math.max(
      0,
      (currentMonthly / effectiveMonthlyAmount) * 100
    );
  }

  const limitSpentArs =
    budget.spending_limit_period === "total" ? spentArs : spentThisMonthArs;
  const { limitProgress, limitStatus } = computeBudgetLimitMetrics(
    budget.spending_limit,
    budget.spending_limit_alert_pct,
    limitSpentArs
  );

  return {
    ...budget,
    allocatedArs,
    committedArs,
    spentArs,
    spentThisMonthArs,
    limitSpentArs,
    limitProgress,
    limitStatus,
    savedUsd,
    contributedThisMonthArs,
    contributedThisMonthUsd,
    monthlyProgress,
    subscriptionsCount: subSummary.activeCount,
    trialSubscriptionsCount: subSummary.trialCount,
    upcomingTrialAlertsCount: subSummary.upcomingTrialAlertsCount,
    nextTrialEndsInDays: subSummary.nextTrialEndsInDays,
    subscriptionsTotalArs: subSummary.totalEstimatedArs,
    subscriptionsUsdSum: subSummary.usdSum,
    installmentsActivePlansCount: instSummary.activePlansCount,
    installmentsTotalPlansCount: instSummary.totalPlansCount,
    installmentsPaidCount: instSummary.totalPaidInstallments,
    installmentsTotalCount: instSummary.totalInstallmentsCount,
    installmentsRemainingCount: instSummary.totalRemainingInstallments,
    installmentsMonthlyArs: instSummary.totalMonthlyEstimatedArs,
    installmentsUsdSum: instSummary.monthlyUsdSum,
    installmentsRemainingArs: instSummary.totalRemainingAmountArs,
    installmentsProgressPct: instSummary.overallProgressPct,
    installmentsUpcomingCount: instSummary.upcomingCount,
    nextUpcomingDueDays: instSummary.nextUpcomingDueDays,
    effectiveMonthlyAmount,
    effectiveMonthlyCurrency,
    movementsCount: movements.length,
    goalProgress,
  };
}

export function computeAllBudgetsBalances(
  budgets: Budget[],
  movements: BudgetMovement[],
  spentByBudgetId?: Record<string, number>,
  spentThisMonthByBudgetId?: Record<string, number>,
  currentMonthKey = "",
  subscriptions: BudgetSubscription[] = [],
  usdToArsRate: number | null = null,
  installments: BudgetInstallment[] = [],
  installmentPayments: BudgetInstallmentPayment[] = [],
  todayIso = ""
): {
  budgetsWithBalances: BudgetWithBalances[];
  totalAllocatedArs: number;
  totalCommittedArs: number;
  totalSavedUsd: number;
  totalMonthlyArs: number;
  totalMonthlyUsd: number;
} {
  const byBudget = new Map<string, BudgetMovement[]>();
  for (const mov of movements) {
    const list = byBudget.get(mov.budget_id);
    if (list) {
      list.push(mov);
    } else {
      byBudget.set(mov.budget_id, [mov]);
    }
  }

  const subsByBudget = new Map<string, BudgetSubscription[]>();
  for (const sub of subscriptions) {
    const list = subsByBudget.get(sub.budget_id);
    if (list) {
      list.push(sub);
    } else {
      subsByBudget.set(sub.budget_id, [sub]);
    }
  }

  const instsByBudget = new Map<string, BudgetInstallment[]>();
  for (const inst of installments) {
    if (!inst.budget_id) continue;
    const list = instsByBudget.get(inst.budget_id);
    if (list) {
      list.push(inst);
    } else {
      instsByBudget.set(inst.budget_id, [inst]);
    }
  }

  const paymentsByInst = new Map<string, BudgetInstallmentPayment[]>();
  for (const pay of installmentPayments) {
    const list = paymentsByInst.get(pay.installment_id);
    if (list) {
      list.push(pay);
    } else {
      paymentsByInst.set(pay.installment_id, [pay]);
    }
  }

  let totalAllocatedArs = 0;
  let totalCommittedArs = 0;
  let totalSavedUsd = 0;
  let totalMonthlyArs = 0;
  let totalMonthlyUsd = 0;

  const budgetsWithBalances = budgets.map((budget) => {
    const spent = spentByBudgetId?.[budget.id] ?? 0;
    const spentMonth = spentThisMonthByBudgetId?.[budget.id] ?? 0;
    const budgetInsts = instsByBudget.get(budget.id) ?? [];
    const budgetPayments: BudgetInstallmentPayment[] = [];
    for (const inst of budgetInsts) {
      const list = paymentsByInst.get(inst.id);
      if (list) budgetPayments.push(...list);
    }
    const result = computeSingleBudgetBalances(
      budget,
      byBudget.get(budget.id) ?? [],
      spent,
      spentMonth,
      currentMonthKey,
      subsByBudget.get(budget.id) ?? [],
      usdToArsRate,
      budgetInsts,
      budgetPayments,
      todayIso
    );
    totalAllocatedArs += result.allocatedArs;
    totalCommittedArs += result.committedArs;
    totalSavedUsd += result.savedUsd;
    if (result.effectiveMonthlyAmount && result.effectiveMonthlyAmount > 0) {
      if (result.effectiveMonthlyCurrency === "USD") {
        totalMonthlyUsd += result.effectiveMonthlyAmount;
      } else {
        totalMonthlyArs += result.effectiveMonthlyAmount;
      }
    }
    return result;
  });

  return {
    budgetsWithBalances,
    totalAllocatedArs,
    totalCommittedArs,
    totalSavedUsd,
    totalMonthlyArs,
    totalMonthlyUsd,
  };
}

export interface UsdRatePoint {
  id: string;
  date: string;
  rate: number;
  usd: number;
}

export interface UsdRateStats {
  points: UsdRatePoint[];
  weightedAverage: number;
  minRate: number;
  maxRate: number;
  totalUsdWithRate: number;
}

export function computeUsdRateStats(
  movements: BudgetMovement[]
): UsdRateStats | null {
  const rated = movements
    .filter(
      (m) =>
        m.type === "buy_usd" &&
        m.usd_rate !== null &&
        Number(m.usd_rate) > 0 &&
        Number(m.amount_usd) > 0
    )
    .sort((a, b) => {
      if (a.movement_date !== b.movement_date) {
        return a.movement_date.localeCompare(b.movement_date);
      }
      return a.created_at.localeCompare(b.created_at);
    });

  if (rated.length === 0) return null;

  let weightedSum = 0;
  let totalUsd = 0;
  let minRate = Infinity;
  let maxRate = -Infinity;

  const points: UsdRatePoint[] = rated.map((m) => {
    const rate = Number(m.usd_rate);
    const usd = Number(m.amount_usd);
    weightedSum += rate * usd;
    totalUsd += usd;
    if (rate < minRate) minRate = rate;
    if (rate > maxRate) maxRate = rate;

    return {
      id: m.id,
      date: m.movement_date,
      rate,
      usd,
    };
  });

  return {
    points,
    weightedAverage: totalUsd > 0 ? weightedSum / totalUsd : 0,
    minRate,
    maxRate,
    totalUsdWithRate: totalUsd,
  };
}

export type BudgetHistoryItem =
  | {
      kind: "movement";
      id: string;
      date: string;
      created_at: string;
      movement: BudgetMovement;
    }
  | {
      kind: "expense";
      id: string;
      date: string;
      created_at: string;
      expense: Expense;
    };

export interface BudgetHistoryMonthGroup {
  key: string;
  label: string;
  items: BudgetHistoryItem[];
}

export function groupBudgetHistoryByMonth(
  movements: BudgetMovement[],
  expenses: Expense[]
): BudgetHistoryMonthGroup[] {
  const combined: BudgetHistoryItem[] = [
    ...movements.map((movement) => ({
      kind: "movement" as const,
      id: movement.id,
      date: movement.movement_date,
      created_at: movement.created_at,
      movement,
    })),
    ...expenses.map((expense) => ({
      kind: "expense" as const,
      id: expense.id,
      date: expense.expense_date,
      created_at: expense.created_at,
      expense,
    })),
  ];

  combined.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.created_at.localeCompare(a.created_at);
  });

  const map = new Map<string, BudgetHistoryMonthGroup>();

  for (const item of combined) {
    const [yearStr, monthStr] = item.date.split("-");
    const year = Number(yearStr);
    const month = Number(monthStr);
    const key = year && month ? `${yearStr}-${monthStr}` : "sin-fecha";
    const label =
      year && month >= 1 && month <= 12
        ? `${MONTH_NAMES[month - 1]} ${year}`
        : "Sin fecha";

    const existing = map.get(key);
    if (existing) {
      existing.items.push(item);
    } else {
      map.set(key, {
        key,
        label,
        items: [item],
      });
    }
  }

  return Array.from(map.values());
}

export function groupBudgetMovementsByMonth(
  movements: BudgetMovement[]
): BudgetMonthGroup[] {
  const map = new Map<string, BudgetMonthGroup>();

  for (const mov of movements) {
    const [yearStr, monthStr] = mov.movement_date.split("-");
    const year = Number(yearStr);
    const month = Number(monthStr);
    const key = year && month ? `${yearStr}-${monthStr}` : "sin-fecha";
    const label =
      year && month >= 1 && month <= 12
        ? `${MONTH_NAMES[month - 1]} ${year}`
        : "Sin fecha";

    const existing = map.get(key);
    if (existing) {
      existing.items.push(mov);
    } else {
      map.set(key, {
        key,
        label,
        items: [mov],
      });
    }
  }

  return Array.from(map.values());
}
