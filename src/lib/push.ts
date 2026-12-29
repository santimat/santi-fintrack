import { sendNotification, setVapidDetails } from "web-push";
import {
  computeSubscriptionBillingStatus,
  type BudgetCurrency,
} from "@/lib/budgets";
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
  type BudgetInstallment,
  type BudgetInstallmentPayment,
} from "@/lib/installments";
import {
  createAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";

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
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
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
  const currentMonthKey = getCurrentArgentinaMonthKey();

  const { data: planRows, error: plansError } = await supabase
    .from("budget_installments")
    .select(
      "id, user_id, budget_id, name, installments_count, installment_amount, total_amount, currency, due_day, reminder_enabled, reminder_days_before, payment_method, note, created_at"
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
      .from("budget_installment_payments")
      .select("id, installment_id, installment_number, paid_at, expense_id, created_at")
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

  const paymentsByPlan = new Map<string, BudgetInstallmentPayment[]>();
  for (const row of paymentsRes.data ?? []) {
    const mapped: BudgetInstallmentPayment = {
      id: row.id,
      installment_id: row.installment_id,
      installment_number: Number(row.installment_number),
      paid_at: row.paid_at,
      expense_id: row.expense_id ?? null,
      created_at: row.created_at,
    };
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

    const plan: BudgetInstallment = {
      id: row.id,
      budget_id: row.budget_id,
      name: row.name,
      installments_count: Number(row.installments_count),
      installment_amount: Number(row.installment_amount),
      total_amount: Number(row.total_amount),
      currency: (row.currency === "USD" ? "USD" : "ARS") as BudgetCurrency,
      due_day: row.due_day !== null ? Number(row.due_day) : null,
      reminder_enabled: Boolean(row.reminder_enabled),
      reminder_days_before: Number(row.reminder_days_before ?? 3),
      payment_method: row.payment_method ?? null,
      note: row.note ?? null,
      created_at: row.created_at,
    };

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
      status.nextInstallmentNumber === null
    ) {
      continue;
    }

    // Enviar cuando falta <= reminder_days_before y todavía no venció (incluye el mismo día = 0)
    if (
      status.daysUntilDue < 0 ||
      status.daysUntilDue > plan.reminder_days_before
    ) {
      continue;
    }

    const logKey = `${plan.id}:${status.nextDueDate}`;
    if (sentLogKeys.has(logKey)) {
      continue;
    }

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
      plan.payment_method ? ` (${plan.payment_method})` : ""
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

  const { data: trialRows, error: trialsError } = await supabase
    .from("budget_subscriptions")
    .select(
      "id, user_id, budget_id, name, amount, currency, payment_method, trial_ends_at, trial_reminder_days_before"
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

    // Enviar cuando falta <= trial_reminder_days_before y todavía no pasó la fecha (incluye el mismo día = 0)
    if (daysUntilEnd < 0 || daysUntilEnd > daysBefore) {
      continue;
    }

    const logKey = `${row.id}:${row.trial_ends_at}`;
    if (sentLogKeys.has(logKey)) {
      continue;
    }

    const currency: BudgetCurrency = row.currency === "USD" ? "USD" : "ARS";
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

    const body = `Recordá desactivarla antes del ${formatDate(row.trial_ends_at)} para evitar el cobro de ${formattedAmount}${
      row.payment_method ? ` (${row.payment_method})` : ""
    }.`;

    const res = await sendWebPushToSubscriptions(userSubs, {
      title,
      body,
      url: `/reservas/${row.budget_id}`,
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
  const currentMonthKey = getCurrentArgentinaMonthKey();

  const { data: subRows, error: subsError } = await supabase
    .from("budget_subscriptions")
    .select(
      "id, user_id, budget_id, name, amount, currency, billing_day, billing_reminder_enabled, billing_reminder_days_before, payment_method, active, is_trial"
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

  const [paidExpensesRes, pushSubsRes, logsRes] = await Promise.all([
    supabase
      .from("expenses")
      .select("subscription_id, expense_date")
      .in("subscription_id", subIds)
      .gte("expense_date", `${currentMonthKey}-01`),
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
  for (const exp of paidExpensesRes.data ?? []) {
    if (
      exp.subscription_id &&
      exp.expense_date &&
      exp.expense_date.startsWith(currentMonthKey)
    ) {
      paidThisMonthSubIds.add(exp.subscription_id);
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
    if (sentLogKeys.has(logKey)) {
      continue;
    }

    const currency: BudgetCurrency = row.currency === "USD" ? "USD" : "ARS";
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

    const body = `${formattedAmount}${
      row.payment_method ? ` (${row.payment_method})` : ""
    } · cobro el ${formatDate(status.nextBillingDate)}.`;

    const res = await sendWebPushToSubscriptions(userSubs, {
      title,
      body,
      url: `/reservas/${row.budget_id}`,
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
