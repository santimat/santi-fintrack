import { sendNotification, setVapidDetails } from "web-push";
import {
  formatCurrency,
  formatDate,
  formatUsd,
  getCurrentArgentinaMonthKey,
  getTodayArgentinaIsoDate,
} from "@/lib/format";
import {
  computeInstallmentStatus,
  diffIsoDatesInDays,
  mapInstallmentPaymentRow,
  mapInstallmentRow,
  type InstallmentPayment,
} from "@/lib/installments";
import { computeSubscriptionBillingStatus } from "@/lib/subscriptions";
import {
  computeScheduledIncomeState,
  mapScheduledIncomeOccurrenceRow,
  mapScheduledIncomeRow,
  type ScheduledIncomeOccurrence,
} from "@/lib/scheduled-incomes";
import {
  createAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";
import type { Currency } from "@/lib/wallets";

export interface PushSubscriptionRecord {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushNotificationPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  icon?: string;
}

export function getVapidConfig() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? "";
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() ?? "";
  const subject =
    process.env.VAPID_SUBJECT?.trim() || "mailto:notificaciones@fintrack.app";

  return {
    publicKey,
    privateKey,
    subject,
    configured: Boolean(publicKey && privateKey),
  };
}

let vapidConfigured = false;

function ensureVapidConfigured(): boolean {
  const { publicKey, privateKey, subject, configured } = getVapidConfig();
  if (!configured) return false;
  if (!vapidConfigured) {
    setVapidDetails(subject, publicKey, privateKey);
    vapidConfigured = true;
  }
  return true;
}

export async function sendWebPushToSubscriptions(
  subscriptions: PushSubscriptionRecord[],
  payload: PushNotificationPayload
): Promise<{
  sentCount: number;
  failedCount: number;
  expiredSubscriptionIds: string[];
}> {
  if (!ensureVapidConfigured()) {
    return {
      sentCount: 0,
      failedCount: subscriptions.length,
      expiredSubscriptionIds: [],
    };
  }

  let sentCount = 0;
  let failedCount = 0;
  const expiredSubscriptionIds: string[] = [];

  const body = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url ?? "/cuotas",
    tag: payload.tag ?? "fintrack-reminder",
    icon: payload.icon ?? "/icons/icon-192.png",
  });

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          body
        );
        sentCount += 1;
      } catch (err) {
        failedCount += 1;
        const statusCode =
          typeof err === "object" && err !== null && "statusCode" in err
            ? Number((err as { statusCode?: unknown }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          expiredSubscriptionIds.push(sub.id);
        }
      }
    })
  );

  return { sentCount, failedCount, expiredSubscriptionIds };
}

export async function runDueInstallmentReminders(): Promise<{
  checked: number;
  notified: number;
  skipped: boolean;
  reason?: string;
}> {
  if (!isSupabaseAdminConfigured()) {
    return { checked: 0, notified: 0, skipped: true, reason: "SUPABASE_SERVICE_ROLE_KEY no está configurada." };
  }
  if (!ensureVapidConfigured()) {
    return { checked: 0, notified: 0, skipped: true, reason: "Las claves VAPID no están configuradas." };
  }

  const supabase = createAdminClient();
  const todayIso = getTodayArgentinaIsoDate();
  const currentMonthKey = getCurrentArgentinaMonthKey();

  const { data: planRows, error: plansError } = await supabase
    .from("installments")
    .select(
      "id, user_id, name, installments_count, installment_amount, total_amount, currency, due_day, reminder_enabled, reminder_days_before, provider, wallet_id, reserve_id, note, created_at"
    )
    .eq("reminder_enabled", true)
    .not("due_day", "is", null);

  if (plansError || !planRows || planRows.length === 0) {
    return { checked: 0, notified: 0, skipped: false };
  }

  const planIds = planRows.map((p) => p.id);
  const userIds = Array.from(new Set(planRows.map((p) => p.user_id)));

  const [paymentsRes, subsRes, logsRes] = await Promise.all([
    supabase
      .from("installment_payments")
      .select("id, installment_id, installment_number, paid_at, transaction_id, created_at")
      .in("installment_id", planIds),
    supabase
      .from("push_subscriptions")
      .select("id, user_id, endpoint, p256dh, auth")
      .in("user_id", userIds),
    supabase
      .from("installment_reminder_logs")
      .select("installment_id, due_date")
      .in("installment_id", planIds),
  ]);

  const paymentsByPlan = new Map<string, InstallmentPayment[]>();
  for (const row of paymentsRes.data ?? []) {
    const mapped = mapInstallmentPaymentRow(row as Record<string, unknown>);
    const list = paymentsByPlan.get(mapped.installment_id);
    if (list) list.push(mapped);
    else paymentsByPlan.set(mapped.installment_id, [mapped]);
  }

  const subsByUser = new Map<string, PushSubscriptionRecord[]>();
  for (const row of subsRes.data ?? []) {
    const list = subsByUser.get(row.user_id);
    if (list) list.push(row);
    else subsByUser.set(row.user_id, [row]);
  }

  const sentLogKeys = new Set<string>(
    (logsRes.data ?? []).map((l) => `${l.installment_id}:${l.due_date}`)
  );

  let notified = 0;
  const expiredSubIds: string[] = [];

  for (const row of planRows) {
    const userSubs = subsByUser.get(row.user_id) ?? [];
    if (userSubs.length === 0) continue;

    const plan = mapInstallmentRow(row as Record<string, unknown>);
    const status = computeInstallmentStatus(
      plan,
      paymentsByPlan.get(plan.id) ?? [],
      todayIso,
      currentMonthKey
    );

    if (
      status.isCompleted ||
      !status.nextDueDate ||
      status.daysUntilDue === null ||
      status.nextInstallmentNumber === null ||
      status.daysUntilDue < 0 ||
      status.daysUntilDue > plan.reminder_days_before
    ) {
      continue;
    }

    const logKey = `${plan.id}:${status.nextDueDate}`;
    if (sentLogKeys.has(logKey)) continue;

    const formattedAmount =
      plan.currency === "USD"
        ? formatUsd(plan.installment_amount)
        : formatCurrency(plan.installment_amount);

    const title =
      status.daysUntilDue === 0
        ? `Hoy vence una cuota · ${plan.name}`
        : status.daysUntilDue === 1
          ? `Mañana vence una cuota · ${plan.name}`
          : `En ${status.daysUntilDue} días vence · ${plan.name}`;

    const body = `Cuota ${status.nextInstallmentNumber}/${plan.installments_count} · ${formattedAmount}${
      plan.provider ? ` (${plan.provider})` : ""
    }`;

    const res = await sendWebPushToSubscriptions(userSubs, {
      title,
      body,
      url: "/cuotas",
      tag: `installment-${plan.id}-${status.nextDueDate}`,
    });

    if (res.expiredSubscriptionIds.length > 0) {
      expiredSubIds.push(...res.expiredSubscriptionIds);
    }

    if (res.sentCount > 0) {
      notified += 1;
      sentLogKeys.add(logKey);
      await supabase.from("installment_reminder_logs").upsert(
        {
          user_id: row.user_id,
          installment_id: plan.id,
          due_date: status.nextDueDate,
        },
        { onConflict: "installment_id,due_date" }
      );
    }
  }

  if (expiredSubIds.length > 0) {
    await supabase
      .from("push_subscriptions")
      .delete()
      .in("id", Array.from(new Set(expiredSubIds)));
  }

  return { checked: planRows.length, notified, skipped: false };
}

export async function runDueSubscriptionTrialReminders(): Promise<{
  checked: number;
  notified: number;
  skipped: boolean;
  reason?: string;
}> {
  if (!isSupabaseAdminConfigured()) {
    return { checked: 0, notified: 0, skipped: true, reason: "SUPABASE_SERVICE_ROLE_KEY no está configurada." };
  }
  if (!ensureVapidConfigured()) {
    return { checked: 0, notified: 0, skipped: true, reason: "Las claves VAPID no están configuradas." };
  }

  const supabase = createAdminClient();
  const todayIso = getTodayArgentinaIsoDate();

  const { data: trialRows, error: trialsError } = await supabase
    .from("subscriptions")
    .select(
      "id, user_id, name, amount, currency, trial_ends_at, trial_reminder_days_before"
    )
    .eq("active", true)
    .eq("is_trial", true)
    .eq("trial_reminder_enabled", true)
    .not("trial_ends_at", "is", null);

  if (trialsError || !trialRows || trialRows.length === 0) {
    return { checked: 0, notified: 0, skipped: false };
  }

  const subIds = trialRows.map((row) => row.id);
  const userIds = Array.from(new Set(trialRows.map((row) => row.user_id)));

  const [pushSubsRes, logsRes] = await Promise.all([
    supabase
      .from("push_subscriptions")
      .select("id, user_id, endpoint, p256dh, auth")
      .in("user_id", userIds),
    supabase
      .from("subscription_trial_reminder_logs")
      .select("subscription_id, trial_ends_at")
      .in("subscription_id", subIds),
  ]);

  const subsByUser = new Map<string, PushSubscriptionRecord[]>();
  for (const row of pushSubsRes.data ?? []) {
    const list = subsByUser.get(row.user_id);
    if (list) list.push(row);
    else subsByUser.set(row.user_id, [row]);
  }

  const sentLogKeys = new Set<string>(
    (logsRes.data ?? []).map((l) => `${l.subscription_id}:${l.trial_ends_at}`)
  );

  let notified = 0;
  const expiredSubIds: string[] = [];

  for (const row of trialRows) {
    const userSubs = subsByUser.get(row.user_id) ?? [];
    if (userSubs.length === 0 || !row.trial_ends_at) continue;

    const daysUntilEnd = diffIsoDatesInDays(todayIso, row.trial_ends_at);
    const daysBefore = Number(row.trial_reminder_days_before ?? 3);

    if (daysUntilEnd < 0 || daysUntilEnd > daysBefore) continue;

    const logKey = `${row.id}:${row.trial_ends_at}`;
    if (sentLogKeys.has(logKey)) continue;

    const currency: Currency = row.currency === "USD" ? "USD" : "ARS";
    const formattedAmount =
      currency === "USD"
        ? formatUsd(Number(row.amount))
        : formatCurrency(Number(row.amount));

    const title =
      daysUntilEnd === 0
        ? `¡Hoy termina la prueba de ${row.name}!`
        : daysUntilEnd === 1
          ? `Mañana termina la prueba de ${row.name}`
          : `En ${daysUntilEnd} días termina la prueba de ${row.name}`;

    const body = `Recordá desactivarla antes del ${formatDate(row.trial_ends_at)} para evitar el cobro de ${formattedAmount}.`;

    const res = await sendWebPushToSubscriptions(userSubs, {
      title,
      body,
      url: "/suscripciones",
      tag: `trial-${row.id}-${row.trial_ends_at}`,
    });

    if (res.expiredSubscriptionIds.length > 0) {
      expiredSubIds.push(...res.expiredSubscriptionIds);
    }

    if (res.sentCount > 0) {
      notified += 1;
      sentLogKeys.add(logKey);
      await supabase.from("subscription_trial_reminder_logs").upsert(
        {
          user_id: row.user_id,
          subscription_id: row.id,
          trial_ends_at: row.trial_ends_at,
        },
        { onConflict: "subscription_id,trial_ends_at" }
      );
    }
  }

  if (expiredSubIds.length > 0) {
    await supabase
      .from("push_subscriptions")
      .delete()
      .in("id", Array.from(new Set(expiredSubIds)));
  }

  return { checked: trialRows.length, notified, skipped: false };
}

export async function runDueSubscriptionBillingReminders(): Promise<{
  checked: number;
  notified: number;
  skipped: boolean;
  reason?: string;
}> {
  if (!isSupabaseAdminConfigured()) {
    return { checked: 0, notified: 0, skipped: true, reason: "SUPABASE_SERVICE_ROLE_KEY no está configurada." };
  }
  if (!ensureVapidConfigured()) {
    return { checked: 0, notified: 0, skipped: true, reason: "Las claves VAPID no están configuradas." };
  }

  const supabase = createAdminClient();
  const todayIso = getTodayArgentinaIsoDate();
  const currentMonthKey = getCurrentArgentinaMonthKey();

  const { data: subRows, error: subsError } = await supabase
    .from("subscriptions")
    .select(
      "id, user_id, name, amount, currency, billing_day, billing_reminder_enabled, billing_reminder_days_before, active, is_trial"
    )
    .eq("active", true)
    .eq("is_trial", false)
    .eq("billing_reminder_enabled", true)
    .not("billing_day", "is", null);

  if (subsError || !subRows || subRows.length === 0) {
    return { checked: 0, notified: 0, skipped: false };
  }

  const subIds = subRows.map((row) => row.id);
  const userIds = Array.from(new Set(subRows.map((row) => row.user_id)));

  const [paidTxsRes, pushSubsRes, logsRes] = await Promise.all([
    supabase
      .from("transactions")
      .select("subscription_id, transaction_date")
      .eq("type", "expense")
      .in("subscription_id", subIds)
      .gte("transaction_date", `${currentMonthKey}-01`),
    supabase
      .from("push_subscriptions")
      .select("id, user_id, endpoint, p256dh, auth")
      .in("user_id", userIds),
    supabase
      .from("subscription_billing_reminder_logs")
      .select("subscription_id, billing_date")
      .in("subscription_id", subIds),
  ]);

  const paidThisMonthSubIds = new Set<string>();
  for (const tx of paidTxsRes.data ?? []) {
    if (
      tx.subscription_id &&
      tx.transaction_date &&
      tx.transaction_date.startsWith(currentMonthKey)
    ) {
      paidThisMonthSubIds.add(tx.subscription_id);
    }
  }

  const subsByUser = new Map<string, PushSubscriptionRecord[]>();
  for (const row of pushSubsRes.data ?? []) {
    const list = subsByUser.get(row.user_id);
    if (list) list.push(row);
    else subsByUser.set(row.user_id, [row]);
  }

  const sentLogKeys = new Set<string>(
    (logsRes.data ?? []).map((l) => `${l.subscription_id}:${l.billing_date}`)
  );

  let notified = 0;
  const expiredSubIds: string[] = [];

  for (const row of subRows) {
    const userSubs = subsByUser.get(row.user_id) ?? [];
    if (userSubs.length === 0 || !row.billing_day) continue;

    const status = computeSubscriptionBillingStatus(
      {
        active: Boolean(row.active),
        is_trial: Boolean(row.is_trial),
        billing_day: Number(row.billing_day),
        billing_reminder_enabled: Boolean(row.billing_reminder_enabled),
        billing_reminder_days_before: Number(
          row.billing_reminder_days_before ?? 3
        ),
      },
      todayIso,
      paidThisMonthSubIds.has(row.id)
    );

    if (
      !status.isWithinReminderWindow ||
      !status.nextBillingDate ||
      status.daysUntilBilling === null
    ) {
      continue;
    }

    const logKey = `${row.id}:${status.nextBillingDate}`;
    if (sentLogKeys.has(logKey)) continue;

    const currency: Currency = row.currency === "USD" ? "USD" : "ARS";
    const formattedAmount =
      currency === "USD"
        ? formatUsd(Number(row.amount))
        : formatCurrency(Number(row.amount));

    const title =
      status.daysUntilBilling === 0
        ? `Hoy se cobra · ${row.name}`
        : status.daysUntilBilling === 1
          ? `Mañana se cobra · ${row.name}`
          : `En ${status.daysUntilBilling} días se cobra · ${row.name}`;

    const body = `${formattedAmount} · cobro el ${formatDate(status.nextBillingDate)}.`;

    const res = await sendWebPushToSubscriptions(userSubs, {
      title,
      body,
      url: "/suscripciones",
      tag: `sub-billing-${row.id}-${status.nextBillingDate}`,
    });

    if (res.expiredSubscriptionIds.length > 0) {
      expiredSubIds.push(...res.expiredSubscriptionIds);
    }

    if (res.sentCount > 0) {
      notified += 1;
      sentLogKeys.add(logKey);
      await supabase.from("subscription_billing_reminder_logs").upsert(
        {
          user_id: row.user_id,
          subscription_id: row.id,
          billing_date: status.nextBillingDate,
        },
        { onConflict: "subscription_id,billing_date" }
      );
    }
  }

  if (expiredSubIds.length > 0) {
    await supabase
      .from("push_subscriptions")
      .delete()
      .in("id", Array.from(new Set(expiredSubIds)));
  }

  return { checked: subRows.length, notified, skipped: false };
}

export async function runDueScheduledIncomeReminders(): Promise<{
  checked: number;
  notified: number;
  skipped: boolean;
  reason?: string;
}> {
  if (!isSupabaseAdminConfigured()) {
    return {
      checked: 0,
      notified: 0,
      skipped: true,
      reason: "SUPABASE_SERVICE_ROLE_KEY no está configurada.",
    };
  }
  if (!ensureVapidConfigured()) {
    return {
      checked: 0,
      notified: 0,
      skipped: true,
      reason: "Las claves VAPID no están configuradas.",
    };
  }

  const supabase = createAdminClient();
  const todayIso = getTodayArgentinaIsoDate();

  const { data: incomeRows, error: incomesError } = await supabase
    .from("scheduled_incomes")
    .select(
      "id, user_id, name, category, amount, currency, wallet_id, reserve_id, start_date, frequency_unit, frequency_interval, total_occurrences, active, reminder_enabled, note, created_at, updated_at"
    )
    .eq("active", true)
    .eq("reminder_enabled", true);

  if (incomesError || !incomeRows || incomeRows.length === 0) {
    return { checked: 0, notified: 0, skipped: false };
  }

  const incomeIds = incomeRows.map((r) => r.id);
  const userIds = Array.from(new Set(incomeRows.map((r) => r.user_id)));

  const [occsRes, subsRes, logsRes] = await Promise.all([
    supabase
      .from("scheduled_income_occurrences")
      .select(
        "id, scheduled_income_id, occurrence_index, expected_date, status, transaction_id, resolved_at, created_at"
      )
      .in("scheduled_income_id", incomeIds),
    supabase
      .from("push_subscriptions")
      .select("id, user_id, endpoint, p256dh, auth")
      .in("user_id", userIds),
    supabase
      .from("scheduled_income_reminder_logs")
      .select("scheduled_income_id, expected_date")
      .in("scheduled_income_id", incomeIds)
      .eq("expected_date", todayIso),
  ]);

  const occsByIncome = new Map<string, ScheduledIncomeOccurrence[]>();
  for (const row of occsRes.data ?? []) {
    const occ = mapScheduledIncomeOccurrenceRow(row as Record<string, unknown>);
    const list = occsByIncome.get(occ.scheduled_income_id) ?? [];
    list.push(occ);
    occsByIncome.set(occ.scheduled_income_id, list);
  }

  const subsByUser = new Map<string, PushSubscriptionRecord[]>();
  for (const row of subsRes.data ?? []) {
    const list = subsByUser.get(row.user_id) ?? [];
    list.push(row as PushSubscriptionRecord);
    subsByUser.set(row.user_id, list);
  }

  const sentLogKeys = new Set(
    (logsRes.data ?? []).map(
      (l) => `${l.scheduled_income_id}:${String(l.expected_date).slice(0, 10)}`
    )
  );

  let notified = 0;
  const expiredSubIds: string[] = [];

  for (const row of incomeRows) {
    const userSubs = subsByUser.get(row.user_id) ?? [];
    if (userSubs.length === 0) continue;

    const income = mapScheduledIncomeRow(row as Record<string, unknown>);
    const state = computeScheduledIncomeState(
      income,
      occsByIncome.get(income.id) ?? [],
      todayIso
    );

    const dueToday = state.pending.find((p) => p.expectedDate === todayIso);
    if (!dueToday) continue;

    const logKey = `${income.id}:${dueToday.expectedDate}`;
    if (sentLogKeys.has(logKey)) continue;

    const formattedAmount =
      income.currency === "USD"
        ? formatUsd(income.amount)
        : formatCurrency(income.amount);

    const res = await sendWebPushToSubscriptions(userSubs, {
      title: `Cobro estimado hoy · ${income.name}`,
      body: `Monto estimado ${formattedAmount} (${dueToday.periodLabel}). Entrá a confirmar cuando ingrese el dinero.`,
      url: "/ingresos-programados",
      tag: `scheduled-income-${income.id}-${dueToday.expectedDate}`,
    });

    if (res.expiredSubscriptionIds.length > 0) {
      expiredSubIds.push(...res.expiredSubscriptionIds);
    }

    if (res.sentCount > 0) {
      notified += 1;
      sentLogKeys.add(logKey);
      await supabase.from("scheduled_income_reminder_logs").upsert(
        {
          user_id: row.user_id,
          scheduled_income_id: income.id,
          expected_date: dueToday.expectedDate,
        },
        { onConflict: "scheduled_income_id,expected_date" }
      );
    }
  }

  if (expiredSubIds.length > 0) {
    await supabase
      .from("push_subscriptions")
      .delete()
      .in("id", Array.from(new Set(expiredSubIds)));
  }

  return { checked: incomeRows.length, notified, skipped: false };
}

const FEEDBACK_PROMPT_MIN_DAYS = 5;
const FEEDBACK_PROMPT_MIN_TRANSACTIONS = 5;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export async function sendFeedbackPromptNotifications(): Promise<{
  checked: number;
  notified: number;
  skipped: boolean;
  reason?: string;
}> {
  if (!isSupabaseAdminConfigured()) {
    return {
      checked: 0,
      notified: 0,
      skipped: true,
      reason: "SUPABASE_SERVICE_ROLE_KEY no está configurada.",
    };
  }
  if (!ensureVapidConfigured()) {
    return {
      checked: 0,
      notified: 0,
      skipped: true,
      reason: "Las claves VAPID no están configuradas.",
    };
  }

  const supabase = createAdminClient();
  const cutoffMs = Date.now() - FEEDBACK_PROMPT_MIN_DAYS * MS_PER_DAY;

  const { data: subRows, error: subsError } = await supabase
    .from("push_subscriptions")
    .select("id, user_id, endpoint, p256dh, auth, created_at");

  if (subsError || !subRows || subRows.length === 0) {
    return { checked: 0, notified: 0, skipped: false };
  }

  const subsByUser = new Map<string, PushSubscriptionRecord[]>();
  const earliestSubMsByUser = new Map<string, number>();

  for (const row of subRows) {
    const list = subsByUser.get(row.user_id);
    const record: PushSubscriptionRecord = {
      id: row.id,
      user_id: row.user_id,
      endpoint: row.endpoint,
      p256dh: row.p256dh,
      auth: row.auth,
    };
    if (list) list.push(record);
    else subsByUser.set(row.user_id, [record]);

    if (row.created_at) {
      const ts = Date.parse(String(row.created_at));
      if (!Number.isNaN(ts)) {
        const prev = earliestSubMsByUser.get(row.user_id);
        if (prev === undefined || ts < prev) {
          earliestSubMsByUser.set(row.user_id, ts);
        }
      }
    }
  }

  const userIds = Array.from(subsByUser.keys());

  const [deliveredRes, feedbackRes] = await Promise.all([
    supabase
      .from("feedback_prompt_deliveries")
      .select("user_id")
      .in("user_id", userIds),
    supabase.from("user_feedback").select("user_id").in("user_id", userIds),
  ]);

  const excludedUserIds = new Set<string>();
  for (const row of deliveredRes.data ?? []) {
    if (row.user_id) excludedUserIds.add(row.user_id);
  }
  for (const row of feedbackRes.data ?? []) {
    if (row.user_id) excludedUserIds.add(row.user_id);
  }

  const candidateUserIds = userIds.filter((id) => !excludedUserIds.has(id));
  if (candidateUserIds.length === 0) {
    return { checked: 0, notified: 0, skipped: false };
  }

  const txStats = await Promise.all(
    candidateUserIds.map(async (userId) => {
      const { data, count, error } = await supabase
        .from("transactions")
        .select("created_at", { count: "exact" })
        .eq("user_id", userId)
        .order("created_at", { ascending: true })
        .limit(1);

      if (error) {
        return { userId, count: 0, earliestTxMs: undefined };
      }

      const firstCreatedAt = data?.[0]?.created_at;
      const parsed = firstCreatedAt ? Date.parse(String(firstCreatedAt)) : NaN;
      return {
        userId,
        count: count ?? 0,
        earliestTxMs: Number.isNaN(parsed) ? undefined : parsed,
      };
    })
  );

  let notified = 0;
  const expiredSubIds: string[] = [];

  for (const { userId, count, earliestTxMs } of txStats) {
    if (count < FEEDBACK_PROMPT_MIN_TRANSACTIONS) continue;

    const earliestSubMs = earliestSubMsByUser.get(userId);
    let earliestUsageMs: number | undefined;
    if (earliestSubMs !== undefined && earliestTxMs !== undefined) {
      earliestUsageMs = Math.min(earliestSubMs, earliestTxMs);
    } else {
      earliestUsageMs = earliestSubMs ?? earliestTxMs;
    }

    if (earliestUsageMs === undefined || earliestUsageMs > cutoffMs) {
      continue;
    }

    const userSubs = subsByUser.get(userId) ?? [];
    if (userSubs.length === 0) continue;

    const res = await sendWebPushToSubscriptions(userSubs, {
      title: "¿Cómo venís usando FinTrack?",
      body: "Contanos qué te sirve o qué mejorarías — te lleva 10 segundos.",
      url: "/?feedback=1",
      tag: "feedback-prompt",
    });

    if (res.expiredSubscriptionIds.length > 0) {
      expiredSubIds.push(...res.expiredSubscriptionIds);
    }

    if (res.sentCount > 0) {
      notified += 1;
      await supabase
        .from("feedback_prompt_deliveries")
        .upsert(
          { user_id: userId },
          { onConflict: "user_id", ignoreDuplicates: true }
        );
    }
  }

  if (expiredSubIds.length > 0) {
    await supabase
      .from("push_subscriptions")
      .delete()
      .in("id", Array.from(new Set(expiredSubIds)));
  }

  return { checked: candidateUserIds.length, notified, skipped: false };
}
