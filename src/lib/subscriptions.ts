import { buildClampedIsoDate, diffIsoDatesInDays } from "@/lib/installments";
import type { Currency } from "@/lib/wallets";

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

export interface Subscription {
  id: string;
  name: string;
  amount: number;
  currency: Currency;
  billing_day: number | null;
  billing_reminder_enabled: boolean;
  billing_reminder_days_before: number;
  wallet_id: string | null;
  reserve_id: string | null;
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
  sub: Subscription,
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
    Subscription,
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
  subscriptions: Subscription[],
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

export function mapSubscriptionRow(row: Record<string, unknown>): Subscription {
  return {
    id: String(row.id),
    name: String(row.name),
    amount: Number(row.amount) || 0,
    currency: (row.currency === "USD" ? "USD" : "ARS") as Currency,
    billing_day:
      row.billing_day !== null && row.billing_day !== undefined
        ? Number(row.billing_day)
        : null,
    billing_reminder_enabled: Boolean(row.billing_reminder_enabled),
    billing_reminder_days_before:
      row.billing_reminder_days_before !== null &&
      row.billing_reminder_days_before !== undefined
        ? Number(row.billing_reminder_days_before)
        : 3,
    wallet_id: row.wallet_id ? String(row.wallet_id) : null,
    reserve_id: row.reserve_id ? String(row.reserve_id) : null,
    active: Boolean(row.active),
    is_trial: Boolean(row.is_trial),
    trial_started_at: row.trial_started_at ? String(row.trial_started_at) : null,
    trial_ends_at: row.trial_ends_at ? String(row.trial_ends_at) : null,
    trial_reminder_enabled: Boolean(row.trial_reminder_enabled),
    trial_reminder_days_before:
      row.trial_reminder_days_before !== null &&
      row.trial_reminder_days_before !== undefined
        ? Number(row.trial_reminder_days_before)
        : 3,
    note: row.note ? String(row.note) : null,
    created_at: String(row.created_at),
  };
}
